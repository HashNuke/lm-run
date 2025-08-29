import type { IoHandler, SessionContext } from "../types";
import type { ModelMessage, TextStreamPart, ToolCallPart, ToolSet, ToolResultPart, StreamTextResult } from "ai";
import * as readline from "readline/promises";
import { getAnsiColor, theme } from '../theme';
import { terminal as term } from 'terminal-kit';
import { applyColor } from '../theme';
import { formatToolInitial, formatToolResult } from './user-output/index.js';
import { renderSpinnerFrame } from '../spinner';
import React from 'react';
import { render, type Instance } from 'ink';
import { Message } from './user-io/components/Message.js';
import { MessageStore } from './user-io/message-store.js';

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

  private currentStreamingLine: number | null = null;
  private spinnerInterval: NodeJS.Timeout | null = null;
  private spinnerStartTime: number = 0;

  // Tool call state management
  private activeToolCalls: ToolCallPart[] = [];
  private toolCallResults: Map<string, ToolResultPart> = new Map();
  private toolCallsStarted: boolean = false;

  // Session context for formatter functions
  private sessionContext: SessionContext | null = null;

  // Streaming state (minimal addition to existing functionality)
  private isStreamingText: boolean = false;
  private streamingToolCalls: Map<string, ToolCallPart> = new Map();

  // React rendering
  private messageStore: MessageStore | null = null;
  private inkInstance: Instance | null = null;

  constructor() {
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

    // Clean up React rendering
    if (this.inkInstance) {
      this.inkInstance.unmount();
      this.inkInstance = null;
    }
    this.messageStore = null;
  }

  showGoodbye(): void {
    this.handleOutput("Goodbye!");
  }

  stopSpinner(): void {
    if (this.spinnerInterval) {
      clearInterval(this.spinnerInterval);
      this.spinnerInterval = null;
    }
    // Hide spinner in message store if using React
    if (this.messageStore) {
      this.messageStore.hideSpinner();
    }
    // Reset terminal color to prevent color bleed into subsequent output
    term.defaultColor();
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
    this.stopSpinner();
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

    // Stop spinner if still running
    this.stopSpinner();

    // Reset terminal state to prevent issues in next session
    this.resetTerminalState();
  }

  private startSpinner(): void {
    // React handles spinner animation now
    // This method is kept for compatibility but does nothing when using React
    if (this.messageStore) {
      return;
    }

    // Fallback for non-React cases
    this.spinnerStartTime = Date.now();
    const interval = 120;

    const render = () => {
      // Calculate cursor position: move to start of line and forward to spinner position
      // The spinner is at the beginning of the line before "Assistant:"
      term.column(1); // Move to start of line

      // Render spinner frame using terminal-kit (inline implementation)
      const elapsed = Date.now() - this.spinnerStartTime;
      const frame = Math.floor(elapsed / interval) % 8;

      if (frame === 0 || frame === 6 || frame === 7) {
        term("∙∙∙");
      } else if (frame === 1 || frame === 5) {
        applyColor.spinnerColor1("●");
        term("∙∙");
      } else if (frame === 2 || frame === 4) {
        term("∙");
        applyColor.spinnerColor2("●");
        term("∙");
      } else if (frame === 3) {
        term("∙∙");
        applyColor.spinnerColor3("●");
      }

      // Move cursor forward past spinner and space to Assistant label position
      term(' ');
      applyColor.assistantLabel('Assistant:');
      term(' ');
    };
    this.spinnerInterval = setInterval(render, interval);
  }

  handleOutput(message: any | ModelMessage[]): void {
    // Handle array of ModelMessages
    if (Array.isArray(message)) {
      this.displayMessageArray(message);
      return;
    }

    // Handle single ModelMessage
    if (this.isModelMessage(message)) {
      this.displaySingleMessage(message);
      return;
    }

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

  private isModelMessage(message: any): boolean {
    return message && typeof message === 'object' && 'role' in message;
  }

  private displayMessageArray(messages: ModelMessage[]): void {
    for (const message of messages) {
      this.displaySingleMessage(message);
    }
  }

  private displaySingleMessage(message: ModelMessage): void {
    if (message.role === 'assistant') {
      this.displayAssistantMessage(message);
    } else if (message.role === 'tool') {
      this.displayToolMessage(message);
    } else {
      // Fallback for other message types
      console.log(`[${message.role}] ${JSON.stringify(message, null, 2)}`);
    }
  }

  private displayAssistantMessage(message: ModelMessage): void {
    // If we have a message store (streaming), add content to it
    if (this.messageStore) {
      // Stop spinner
      this.messageStore.hideSpinner();

      if (typeof message.content === 'string') {
        if (message.content.trim()) {
          // Add as a text part
          const textId = 'text-' + Date.now();
          this.messageStore.addTextPart(textId);
          this.messageStore.updateTextPart(textId, message.content);
          this.messageStore.completeTextPart(textId);
        }
      } else if (Array.isArray(message.content)) {
        const textParts = message.content.filter(part => part.type === 'text');
        const toolCalls = message.content.filter(part => part.type === 'tool-call');

        // Add text parts
        textParts.forEach((textPart, index) => {
          if (textPart.text && textPart.text.trim()) {
            const textId = 'text-' + Date.now() + '-' + index;
            this.messageStore!.addTextPart(textId);
            this.messageStore!.updateTextPart(textId, textPart.text);
            this.messageStore!.completeTextPart(textId);
          }
        });

        // Add tool calls
        toolCalls.forEach(toolCall => {
          this.messageStore!.addToolCall(toolCall as ToolCallPart);
        });
      }

      return;
    }

    // Fallback for non-streaming cases
    // Stop spinner if it's still running (fallback case when no streaming)
    this.stopSpinner();

    // Skip assistant header since it's shown at turn start
    // Display assistant text content
    if (typeof message.content === 'string') {
      if (message.content.trim()) {
        console.log(message.content);
      }
      console.log('');
    } else if (Array.isArray(message.content)) {
      const textParts = message.content.filter(part => part.type === 'text');
      const toolCalls = message.content.filter(part => part.type === 'tool-call');

      // Display text content
      let hasText = false;
      for (const textPart of textParts) {
        if (textPart.text && textPart.text.trim()) {
          console.log(textPart.text);
          hasText = true;
        }
      }

      // Display tool calls with new formatting
      if (toolCalls.length > 0) {
        if (hasText) {
          console.log('');
        }
        this.displayToolCalls(toolCalls as ToolCallPart[]);
      }

      console.log('');
    } else {
      // Handle empty or other content types
      console.log('');
    }
  }

  private displayToolMessage(message: any): void {
    if (Array.isArray(message.content)) {
      const results = message.content as ToolResultPart[];
      if (results.length > 0) {
        // Update tool call results and re-render
        results.forEach(result => {
          this.updateToolCallResult(result);
        });
      }
    }
  }


  // Show initial tool calls with spinners
  public displayToolCalls(toolCalls: ToolCallPart[]): void {
    // If we have a message store (streaming), use it
    if (this.messageStore) {
      toolCalls.forEach(toolCall => {
        this.messageStore!.addToolCall(toolCall);
      });
      return;
    }

    // Fallback for non-streaming cases
    if (this.streamingToolCalls.size > 0) {
      return; // Streaming system is already handling tool display
    }

    this.activeToolCalls = toolCalls;
    this.toolCallResults.clear();
    this.toolCallsStarted = true;

    // Render all tool calls with spinners
    this.renderToolCallsBlock();
  }

  // Update when tool result comes in
  private updateToolCallResult(toolResult: ToolResultPart): void {
    // If we have a message store (streaming), use it
    if (this.messageStore) {
      this.messageStore.updateToolResult(toolResult.toolCallId, toolResult);
      return;
    }

    // If this tool is being handled by streaming, delegate to streaming handler
    if (this.streamingToolCalls.has(toolResult.toolCallId)) {
      this.handleToolResultStream(toolResult);
      return;
    }

    this.toolCallResults.set(toolResult.toolCallId, toolResult);

    // Re-render entire block
    if (this.toolCallsStarted) {
      // Move cursor up to start of tool calls block
      const linesToMoveUp = this.activeToolCalls.length + 1; // +1 for the newline after the block
      term.up(linesToMoveUp);
      // Clear everything from cursor down
      term.eraseDisplayBelow();
      // Re-render with updated results
      this.renderToolCallsBlock();

      // Check if all tools are complete
      if (this.toolCallResults.size === this.activeToolCalls.length) {
        this.toolCallsStarted = false;
        console.log(''); // Add extra line after all tools complete
      }
    }
  }

  private renderToolCallsBlock(): void {
    // For each tool call, show spinner or result
    for (let i = 0; i < this.activeToolCalls.length; i++) {
      const toolCall = this.activeToolCalls[i];
      const result = this.toolCallResults.get(toolCall.toolCallId);

      if (i > 0) {
        // Move to next line for subsequent tools
        term('\n');
      }

      if (result) {
        // Show completed tool with multi-line result
        term(formatToolResult(this.sessionContext!, toolCall, result));
      } else {
        // Show spinner with input preview
        term(formatToolInitial(this.sessionContext!, toolCall));
      }
    }

    // Add final newline after all tools
    if (this.activeToolCalls.length > 0) {
      term('\n');
    }
  }

  /**
   * Handle a complete turn result from streamText
   */
  async handleStreamResult(turnResult: StreamTextResult<ToolSet, never>): Promise<void> {
    for await (const part of turnResult.fullStream) {
      this.handleStreamPart(part);
    }
  }

  /**
   * Handle streaming parts for real-time display
   * Works with existing UserIoHandler rendering
   */
  handleStreamPart(part: TextStreamPart<ToolSet>): void {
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
    this.messageStore.updateToolResult(part.toolCallId, part as ToolResultPart);
  }

  private resetStreamingState(): void {
    this.isStreamingText = false;
    this.streamingToolCalls.clear();
    if (this.messageStore) {
      this.messageStore.reset();
    }
  }

  private resetTerminalState(): void {
    // Reset cursor state - clear any saved cursor position
    // This prevents issues when terminal has a saved cursor from previous session
    term.defaultColor();

    // Force cursor to a known position to clear any saved state
    // This ensures we don't have stale cursor positions from previous sessions
    term.column(1);
  }

  // Removed renderUnifiedBlock as React handles rendering now
}
