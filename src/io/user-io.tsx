import type { IoHandler, SessionContext } from "../types";
import type { TextStreamPart, ToolCallPart, ToolSet, ToolResultPart, StreamTextResult } from "ai";
import * as readline from "readline/promises";
import { getAnsiColor, theme } from '../theme';
import { terminal as term } from 'terminal-kit';
import { applyColor } from '../theme';
import React from 'react';
import { render, Static, type Instance } from 'ink';
import { Message } from './user-io/components/Message.js';
import { MessageStore } from './user-io/message-store.js';
import { StaticMessage } from './user-io/components/StaticMessage.js';

/**
 * UserOutputHandler - Formatted output for interactive user
 * Used for 'chat' session type
 */
export class UserIoHandler implements IoHandler {
  // input
  private rl: readline.Interface;
  private isPaused: boolean = false;
  private escKeyListener?: (data: Buffer) => void;
  private originalRawMode: boolean = false;
  private abortController: AbortController | null = null;
  private disableInput: boolean = false;

  // Tool call state management
  // Session context for formatter functions
  private sessionContext: SessionContext | null = null;

  // Streaming state (minimal addition to existing functionality)
  private streamingToolCalls: Map<string, ToolCallPart> = new Map();

  // React rendering
  private messageStore: MessageStore | null = null;
  private inkInstance: Instance | null = null;

  constructor(options?: { disableInput?: boolean }) {
    this.disableInput = options?.disableInput ?? false;
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    // Handle SIGINT at the readline level to exit gracefully
    this.rl.on('SIGINT', () => {
      console.log('\nGoodbye!');
      process.exit(0);
    });

    // Ensure clean terminal state on initialization
    this.resetTerminalState();
  }

  intro(context: SessionContext): void {
    // Store session context for formatter functions
    this.sessionContext = context;

    // Skip intro for stream mode (it handles its own output)
    if (context.sessionType === 'stream') {
      return;
    }

    // Model information
    if (context.models) {
      this.handleOutput(`🤖 Models: ${context.models}`);
    }

    // MCP status
    if (context.mcpStatus) {
      if (context.mcpStatus.connected.length > 0) {
        this.handleOutput(`✅ Connected to MCP servers: ${context.mcpStatus.connected.join(', ')}`);
      }
      if (context.mcpStatus.failed.length > 0) {
        this.handleOutput(`⚠️ Failed to connect to MCP servers: ${context.mcpStatus.failed.join(', ')}`);
      }
      if (context.mcpStatus.initializationError) {
        this.handleOutput(`⚠️ MCP initialization failed: ${context.mcpStatus.initializationError}`);
      }
    }

    // Tool configuration
    if (context.toolConfig) {
      const { total, allowed, yoloMode, allowedTools, validation } = context.toolConfig;

      // Tool validation warnings/errors
      if (validation) {
        if (validation.invalid.length > 0) {
          this.handleOutput(`⚠️ Invalid tools: ${validation.invalid.join(', ')}`);
          for (const error of validation.errors) {
            this.handleOutput(`   - ${error}`);
          }
        }
        if (validation.warnings.length > 0) {
          for (const warning of validation.warnings) {
            this.handleOutput(`ℹ️ ${warning}`);
          }
        }
      }

      // Tool status
      const toolMessage = `🛠️ Tools available: ${total} - ${yoloMode ? 'all allowed' : `${allowed} allowed`}`;
      this.handleOutput(toolMessage);

      if (yoloMode) {
        this.handleOutput("🚀 YOLO mode enabled - all tools are allowed!");
      } else if (allowed > 0) {
        this.handleOutput(`✅ Tools enabled: ${allowedTools?.join(', ') || 'none'}`);
        this.handleOutput("✅ Function calling is enabled for the model.\n");
      } else {
        this.handleOutput("⚠️ No tools are currently allowed\n");
      }
    }

    // Session-specific intro messages
    if (context.sessionType === 'chat') {
      this.handleOutput(`👋 Interactive chat mode.`);
      this.handleOutput("🚪 Type 'exit', '/exit', or Ctrl+C to quit.");
      this.handleOutput("🛟 Utility commands: /help\n");
    }

    // Show transcript paths if available
    if (context.transcriptPaths) {
      this.handleOutput(`Transcript (HTML): ${context.transcriptPaths.htmlPath}`);
      this.handleOutput(`Transcript (JSONL): ${context.transcriptPaths.jsonlPath}`);
      this.handleOutput('');
    }
  }

  handleError(error: any): void {
    const errorMessage = error.message || "An unknown error occurred";
    console.log(`\nError generating response: ${errorMessage}\n`, error.stack);
  }

  handleInterruption(): void {
    // Clear the current line and show the static dots with themed interruption message
    term.eraseLine();
    term('🤖 '); // Robot emoji
    applyColor.assistantLabel('Assistant:'); // Colored label
    term(' ∙∙∙\n'); // Static dots
    applyColor.userInterrupted('User interrupted');
    term('\n');
    // Add explicit newline to help terminal state after aborted turn
    term('\n');
  }

  handleTurnStart(abortController?: AbortController): void {
    // Store abort controller for ESC handling
    if (abortController) {
      this.abortController = abortController;
    }

    // Reset streaming state for new turn
    this.resetStreamingState();

    // Create new message store and render React component
    this.messageStore = new MessageStore();
    this.inkInstance = render(
      <Message
        store={this.messageStore}
        context={this.sessionContext!}
      />
    );

    // Enable ESC detection automatically
    this.enableEscapeDetection();
  }

  handleTurnEnd(): void {
    // Clean up ESC detection and abort controller
    this.disableEscapeDetection();
    this.abortController = null;

    // Clean up React rendering (static rendering is now handled in handleStreamResult)
    if (this.inkInstance) {
      this.inkInstance.unmount();
      this.inkInstance = null;
    }
    this.messageStore = null;
  }

  showGoodbye(): void {
    this.handleOutput("Goodbye!");
  }

  pauseInput(): void {
    if (!this.isPaused) {
      this.isPaused = true;
    }
  }

  resumeInput(): void {
    if (this.isPaused) {
      this.rl.resume();
      this.isPaused = false;
    }
  }

  private enableEscapeDetection(): void {
    // Clean up any existing listener first
    this.disableEscapeDetection();

    this.escKeyListener = (data: Buffer) => {
      // Check if ESC key was pressed (keycode 27)
      if (data.length === 1 && data[0] === 27) {
        this.onEscapePressed();
      }
    };

    // Store original raw mode state
    this.originalRawMode = process.stdin.isRaw || false;

    // Enable raw mode to capture individual keystrokes
    if (process.stdin.setRawMode) {
      process.stdin.setRawMode(true);
    }

    process.stdin.on('data', this.escKeyListener);
  }

  private onEscapePressed(): void {
    // Handle our own UI state
    this.handleInterruption();

    // Signal abort to the turn execution
    if (this.abortController) {
      this.abortController.abort('User pressed ESC');
    }
  }

  private disableEscapeDetection(): void {
    if (this.escKeyListener) {
      process.stdin.off('data', this.escKeyListener);
      this.escKeyListener = undefined;

      // Restore original raw mode state
      if (process.stdin.setRawMode) {
        process.stdin.setRawMode(this.originalRawMode);
      }
    }
  }

  async readInput(): Promise<string | null> {
    if (this.disableInput) {
      return null; // No user input in run-once mode
    }

    try {
      // Create colored prompt using theme colors
      const promptColor = getAnsiColor(theme.promptSymbol);
      const resetColor = '\x1b[0m';
      const input = await this.rl.question(`\n${promptColor}>> ${resetColor}`);

      if (input.toLowerCase() === "exit" || input === "/exit") {
        return null;
      }

      if (!input.trim()) {
        return this.readInput(); // Skip empty inputs and ask again
      }

      return input.trim();
    } catch (error) {
      // Handle Ctrl+C
      return null;
    }
  }

  close(): void {
    // inputs
    this.disableEscapeDetection();
    this.rl.close();

    // Reset terminal state to prevent issues in next session
    this.resetTerminalState();
  }

  handleOutput(message: any): void {
    // Existing string/object handling (unchanged)
    if (typeof message === 'string') {
      console.log(`${message}`);
    } else if (message.text) {
      console.log(`${message.text}`);
    } else if (message.content) {
      console.log(`${message.content}`);
    } else {
      // Fallback for other message types
      console.log(`${JSON.stringify(message, null, 2)}`);
    }
  }

  /**
   * Handle a complete turn result from streamText
   */
  async handleStreamResult(turnResult: StreamTextResult<ToolSet, never>): Promise<void> {
    for await (const part of turnResult.fullStream) {
      this.handleStreamPart(part);
    }

    // After streaming is complete, use the messageStore data (which has all the real data)
    if (this.messageStore) {
      const [toolCalls, toolResults] = await Promise.all([
        turnResult.toolCalls,
        turnResult.toolResults
      ]);

      for (const toolResult of toolResults) {
        this.messageStore.updateToolResult(toolResult.toolCallId, {
          type: toolResult.type,
          toolCallId: toolResult.toolCallId,
          toolName: toolResult.toolName,
          output: toolResult.output
        });
      }

      const currentState = this.messageStore.getState();
      this.renderAsStatic(currentState);
    }
  }

  /**
   * Handle streaming parts for real-time display
   * Works with existing UserIoHandler rendering
   */
  private handleStreamPart(part: TextStreamPart<ToolSet>): void {
    switch (part.type) {
      case 'reasoning-start':
        this.handleReasoningStart(part);
        break;
      case 'reasoning-delta':
        this.handleReasoningDelta(part);
        break;
      case 'reasoning-end':
        this.handleReasoningEnd(part);
        break;
      case 'text-start':
        this.handleTextStart(part);
        break;
      case 'text-delta':
        this.handleTextDelta(part);
        break;
      case 'text-end':
        this.handleTextEnd(part);
        break;
      case 'tool-call':
        this.handleToolCallStream(part);
        break;
      case 'tool-result':
        this.handleToolResultStream(part);
        break;
      case 'finish-step':
        // Save cursor before we print the first tool call, as user requested
        break;
      case 'finish':
        // Stream is complete
        if (this.messageStore) {
          this.messageStore.setStreaming(false);
        }
        break;
    }
  }

  private handleReasoningStart(part: TextStreamPart<ToolSet>): void {
    if (!this.messageStore) return;
    const partId = (part as any).id;
    this.messageStore.addReasoningPart(partId);
  }

  private handleReasoningDelta(part: TextStreamPart<ToolSet>): void {
    if (!this.messageStore) return;
    const partId = (part as any).id;
    const text = (part as any).text;
    this.messageStore.updateReasoningPart(partId, text);
  }

  private handleReasoningEnd(part: TextStreamPart<ToolSet>): void {
    if (!this.messageStore) return;
    this.messageStore.completeReasoning();
  }

  private handleTextStart(part: TextStreamPart<ToolSet>): void {
    if (!this.messageStore) return;
    const partId = (part as any).id;
    this.messageStore.addTextPart(partId);
  }

  private handleTextDelta(part: TextStreamPart<ToolSet>): void {
    if (!this.messageStore) return;
    const partId = (part as any).id;
    const text = (part as any).text;
    this.messageStore.updateTextPart(partId, text);
  }

  private handleTextEnd(part: TextStreamPart<ToolSet>): void {
    if (!this.messageStore) return;
    const partId = (part as any).id;
    this.messageStore.completeTextPart(partId);
  }

  private handleToolCallStream(part: ToolCallPart): void {
    if (!this.messageStore) return;
    this.messageStore.addToolCall(part);
  }

  private handleToolResultStream(part: TextStreamPart<ToolSet>): void {
    if (!this.messageStore) return;
    const toolCallId = (part as any).toolCallId
    this.messageStore.updateToolResult(toolCallId, part as ToolResultPart);
  }

  private resetStreamingState(): void {
    this.streamingToolCalls.clear();
    if (this.messageStore) {
      this.messageStore.reset();
    }
  }


  private renderAsStatic(messageState: any): void {
    const staticInstance = render(
      <StaticMessage messageState={messageState} />
    );
    staticInstance.unmount();
  }

  private resetTerminalState(): void {
    // Reset cursor state - clear any saved cursor position
    // This prevents issues when terminal has a saved cursor from previous session
    term.defaultColor();

    // Force cursor to a known position to clear any saved state
    // This ensures we don't have stale cursor positions from previous sessions
    term.column(1);
  }
}
