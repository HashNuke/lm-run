import type { SessionContext } from "../types";
import type { ModelMessage, ToolCallPart, ToolResultPart, StreamTextResult } from "ai";
import { terminal as term } from 'terminal-kit';
import { applyColor } from '../theme';
import { formatToolInitial, formatToolResult } from './user-output/index.js';
import { BaseOutputHandler } from './base-output-handler';

/**
 * UserOutputHandler - Formatted output for interactive user
 * Used for 'chat' session type
 */
export class UserOutputHandler extends BaseOutputHandler {
  private currentStreamingLine: number | null = null;
  private spinnerInterval: NodeJS.Timeout | null = null;
  private currentFrame = 0;

  // Tool call state management
  private activeToolCalls: ToolCallPart[] = [];
  private toolCallResults: Map<string, ToolResultPart> = new Map();
  private toolCallsStarted: boolean = false;

  intro(context: SessionContext): void {
    if (context.models) {
      this.handleOutput(`👋 Interactive chat mode with ${context.models}.`);
    }
    this.handleOutput("🚪 Type 'exit', '/exit', or Ctrl+C to quit.");
    this.handleOutput("🛟 Utility commands: /help\n");
    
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

  handleTurnStart(): void {
    process.stdout.write('\n🤖 ');
    applyColor.assistantLabel('Assistant:');
    process.stdout.write(' ');
    this.startSpinner();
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

  private startSpinner(): void {
    const interval = 120;

    const render = () => {
      // Move cursor back 3 positions to overwrite the spinner
      process.stdout.write('\b\b\b'); // Move back 3 characters

      if (this.currentFrame === 0 || this.currentFrame === 6 || this.currentFrame === 7) {
        process.stdout.write("∙∙∙");
      } else if (this.currentFrame === 1 || this.currentFrame === 5) {
        applyColor.spinnerColor1("●");
        process.stdout.write("∙∙");
      } else if (this.currentFrame === 2 || this.currentFrame === 4) {
        process.stdout.write("∙");
        applyColor.spinnerColor2("●");
        process.stdout.write("∙");
      } else if (this.currentFrame === 3) {
        process.stdout.write("∙∙");
        applyColor.spinnerColor3("●");
      }

      this.currentFrame = (this.currentFrame + 1) % 8;
    };

    // Start with initial spinner
    process.stdout.write("∙∙∙");
    this.spinnerInterval = setInterval(render, interval);
  }


  private async streamOutput(textStream: AsyncIterable<string>): Promise<void> {
    if (!textStream) return;

    let isFirstChunk = true;

    try {
      for await (const chunk of textStream) {
        // Stop spinner on first chunk and clear the line
        if (isFirstChunk) {
          this.stopSpinner();
          process.stdout.write('\r\x1b[K'); // Clear current line
          process.stdout.write('\n🤖 '); // Write robot emoji with newline
          applyColor.assistantLabel('Assistant:'); // Write colored label
          process.stdout.write(' '); // Space after label
          isFirstChunk = false;
        }

        // Just write the new chunk content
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

  private displayAssistantMessage(message: any): void {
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
        process.stdout.write(formatToolResult(toolCall, result));
      } else {
        // Show spinner with input preview
        process.stdout.write(formatToolInitial(toolCall));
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

  close(): void {
    // Stop spinner if still running
    this.stopSpinner();
  }
}
