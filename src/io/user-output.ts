import type { OutputHandler } from "../types";
import type { ModelMessage } from "ai";
import { terminal as term } from 'terminal-kit';
import { applyColor } from '../theme';

/**
 * UserOutputHandler - Formatted output for interactive user
 * Used for 'chat' session type
 */
export class UserOutputHandler implements OutputHandler {
  private currentStreamingLine: number | null = null;
  private spinnerInterval: NodeJS.Timeout | null = null;
  private currentFrame = 0;

  showTurnStart(): void {
    process.stdout.write('\n🤖 ');
    applyColor.assistantLabel('Assistant:');
    process.stdout.write(' ');
    this.startSpinner();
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

  public stopSpinner(): void {
    if (this.spinnerInterval) {
      clearInterval(this.spinnerInterval);
      this.spinnerInterval = null;
    }
    // Reset terminal color to prevent color bleed into subsequent output
    term.defaultColor();
  }

  async streamOutput(textStream: AsyncIterable<string>): Promise<void> {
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

  publishOutput(message: any | ModelMessage[]): void {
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

      // Display tool calls
      if (toolCalls.length > 0) {
        if (hasText) {
          console.log('');
        }
        console.log(`🔧 Tool Calls:`);
        toolCalls.forEach((toolCall, index) => {
          const args = this.formatToolArgs(toolCall.input || toolCall.args);
          console.log(`  ${index + 1}. ${toolCall.toolName}(args: ${args})`);
        });
      }

      console.log('');
    } else {
      // Handle empty or other content types
      console.log('');
    }
  }

  private displayToolMessage(message: any): void {
    if (Array.isArray(message.content)) {
      const results = message.content;
      if (results.length > 0) {
        console.log(`✅ Tool Results:`);
        results.forEach((result, index) => {
          const summary = this.formatToolResult(result);
          console.log(`  ${index + 1}. ${result.toolName || 'unknown'} → ${summary}`);
        });
        console.log('');
      }
    }
  }

  private formatToolArgs(args: any): string {
    try {
      return JSON.stringify(args);
    } catch {
      return String(args);
    }
  }

  private formatToolResult(result: any): string {
    let resultText = '';

    // Handle AI SDK ToolResultPart structure with output property
    if (result.output) {
      const output = result.output;

      if (output.type === 'text') {
        resultText = output.value || '';
      } else if (output.type === 'json') {
        resultText = JSON.stringify(output.value, null, 2);
      } else if (output.type === 'error-text') {
        resultText = `ERROR: ${output.value}`;
      } else if (output.type === 'error-json') {
        resultText = `ERROR: ${JSON.stringify(output.value)}`;
      } else if (output.type === 'content') {
        // Handle content array
        const contentParts = output.value || [];
        resultText = contentParts
          .filter(part => part.type === 'text')
          .map(part => part.text)
          .join(' ');
      } else {
        resultText = JSON.stringify(output);
      }
    } else if (result.result) {
      // Fallback for other structures
      if (typeof result.result === 'string') {
        resultText = result.result;
      } else {
        resultText = JSON.stringify(result.result);
      }
    } else if (result.content) {
      resultText = String(result.content);
    } else {
      resultText = JSON.stringify(result);
    }

    // Truncate long results
    if (resultText.length > 100) {
      return resultText.substring(0, 100) + '...';
    }

    return resultText;
  }

  close(): void {
    // Stop spinner if still running
    this.stopSpinner();
  }
}
