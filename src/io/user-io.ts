import type { IoHandler, SessionContext } from "../types";
import type { ModelMessage, ToolCallPart, ToolSet, ToolResultPart, StreamTextResult } from "ai";
import * as readline from "readline/promises";
import { getAnsiColor, theme } from '../theme';
import { terminal as term } from 'terminal-kit';
import { applyColor } from '../theme';
import { formatToolInitial, formatToolResult } from './user-output/index.js';
import { renderSpinnerFrame } from '../spinner';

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
    this.handleOutput(`\nError generating response: ${errorMessage}\n`);
  }

  handleInterruption(): void {
    // Clear the current line and show the static dots with themed interruption message
    process.stdout.write('\r\x1b[K'); // Clear current line
    process.stdout.write('🤖 '); // Robot emoji
    applyColor.assistantLabel('Assistant:'); // Colored label
    process.stdout.write(' ∙∙∙\n'); // Static dots
    applyColor.userInterrupted('User interrupted');
    process.stdout.write('\n');
    // Add explicit newline to help terminal state after aborted turn
    process.stdout.write('\n');
  }

  handleTurnStart(abortController?: AbortController): void {
    // Store abort controller for ESC handling
    if (abortController) {
      this.abortController = abortController;
    }
    
    process.stdout.write('\n');
    // Write spinner first (3 dots)
    process.stdout.write('∙∙∙');
    process.stdout.write(' ');
    applyColor.assistantLabel('Assistant:');
    process.stdout.write(' ');
    // Start spinner animation after initial display
    this.startSpinner();
    
    // Enable ESC detection automatically
    this.enableEscapeDetection();
  }
  
  handleTurnEnd(): void {
    // Clean up ESC detection and abort controller
    this.disableEscapeDetection();
    this.abortController = null;
  }

  showGoodbye(): void {
    this.handleOutput("Goodbye!");
  }

  stopSpinner(): void {
    if (this.spinnerInterval) {
      clearInterval(this.spinnerInterval);
      this.spinnerInterval = null;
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
  }

  private startSpinner(): void {
    this.spinnerStartTime = Date.now();
    const interval = 120;

    const render = () => {
      // Calculate cursor position: move to start of line and forward to spinner position
      // The spinner is at the beginning of the line before "Assistant:"
      process.stdout.write('\r'); // Move to start of line

      // Use the stateless renderSpinnerFrame function
      renderSpinnerFrame(this.spinnerStartTime, interval);

      // Move cursor forward past spinner and space to Assistant label position
      process.stdout.write(' ');
      applyColor.assistantLabel('Assistant:');
      process.stdout.write(' ');
    };
    this.spinnerInterval = setInterval(render, interval);
  }

  private async streamOutput(textStream: AsyncIterable<string>): Promise<void> {
    if (!textStream) return;
    let isFirstChunk = true;

    try {
      for await (const chunk of textStream) {
        // On first chunk, replace spinner with robot emoji
        if (isFirstChunk) {
          this.stopSpinner();
          // Clear current line and rewrite with robot emoji
          process.stdout.write('\r\x1b[K'); // Clear current line
          process.stdout.write('🤖 '); // Write robot emoji (no newline)
          applyColor.assistantLabel('Assistant:'); // Write colored label
          process.stdout.write(' '); // Space after label
          isFirstChunk = false;
        }

        process.stdout.write(chunk);
      }

      // Add newline after streaming is complete
      console.log('');
      this.currentStreamingLine = null;

      // Ensure spinner is always stopped after streaming
      this.stopSpinner();

    } catch (error) {
      console.error('Error during streaming:', error);
      this.stopSpinner(); // Ensure spinner is stopped on error
    }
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
    this.activeToolCalls = toolCalls;
    this.toolCallResults.clear();
    this.toolCallsStarted = true;

    // Render all tool calls with spinners
    this.renderToolCallsBlock();
  }

  // Update when tool result comes in
  private updateToolCallResult(toolResult: ToolResultPart): void {
    this.toolCallResults.set(toolResult.toolCallId, toolResult);

    // Re-render entire block
    if (this.toolCallsStarted) {
      // Move cursor up to start of tool calls block
      const linesToMoveUp = this.activeToolCalls.length + 1; // +1 for the newline after the block
      process.stdout.write(`\x1b[${linesToMoveUp}A`);
      // Clear everything from cursor down
      process.stdout.write('\x1b[0J');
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
        console.log('');
      }

      if (result) {
        // Show completed tool with multi-line result
        process.stdout.write(formatToolResult(this.sessionContext!, toolCall, result));
      } else {
        // Show spinner with input preview
        process.stdout.write(formatToolInitial(this.sessionContext!, toolCall));
      }
    }

    // Add final newline after all tools
    if (this.activeToolCalls.length > 0) {
      console.log('');
    }
  }

  /**
   * Handle a complete turn result from streamText
   */
  async handleStreamResult(turnResult: StreamTextResult<ToolSet, never>): Promise<void> {
    // Handle streaming FIRST if we support it
    let streamingUsed = false;
    let finalText = '';
    if (this.streamOutput && turnResult.textStream) {
      await this.streamOutput(turnResult.textStream);
      streamingUsed = true;
      // Get final text after streaming is complete
      finalText = await turnResult.text;
    } else {
      // No streaming support, get final text directly
      finalText = await turnResult.text;
      if (finalText && finalText.trim()) {
        await this.handleOutput({ role: 'assistant', content: finalText });
      }
    }

    const [toolCalls, toolResults] = await Promise.all([
      turnResult.toolCalls,
      turnResult.toolResults,
    ]);

    // Display tool calls if any
    if (toolCalls && toolCalls.length > 0 && 'displayToolCalls' in this) {
      // Convert StreamTextResult toolCalls to ToolCallPart format
      const toolCallParts = toolCalls.map(call => ({
        type: 'tool-call' as const,
        toolCallId: call.toolCallId,
        toolName: call.toolName,
        args: call.input
      }));
      this.displayToolCalls(toolCallParts);
    }

    // Display tool results if any
    if (toolResults && toolResults.length > 0) {
      // Convert StreamTextResult toolResults to ToolResultPart format
      const toolResultParts = toolResults.map(result => ({
        type: 'tool-result' as const,
        toolCallId: result.toolCallId,
        toolName: result.toolName,
        output: {
          type: 'text' as const,
          value: JSON.stringify(result.output)
        }
      }));

      // Create tool messages for publishOutput
      const toolMessages = toolResultParts.map(result => ({
        role: 'tool' as const,
        content: [result]
      }));
      await this.handleOutput(toolMessages);
    }
  }
}
