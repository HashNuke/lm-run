import type { OutputHandler } from "../types";
import type { ModelMessage } from "ai";

/**
 * UserOutputHandler - Formatted output for interactive user
 * Used for 'chat' session type
 */
export class UserOutputHandler implements OutputHandler {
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
    // Always display assistant header
    console.log(`🤖 Assistant:`);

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
    // Nothing to close for console output
  }
}
