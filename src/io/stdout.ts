import type { StreamTextResult, ToolSet } from "ai";
import type { IoHandler, SessionContext } from "../types";

/**
 * StdOutHandler - Simple stdout output
 * Used for 'run' session type
 */
export class StdOutHandler implements IoHandler {
  intro(context: SessionContext): void {
    // Run mode typically doesn't show intro
  }
  
  handleOutput(message: any): void {
    // For run mode, just output the text cleanly
    if (typeof message === 'string') {
      console.log(message);
    } else if (message.text) {
      console.log(message.text);
    } else if (message.content) {
      console.log(message.content);
    } else {
      // For complex objects, pretty print
      console.log(JSON.stringify(message, null, 2));
    }
  }

  async handleStreamResult(turnResult: StreamTextResult<ToolSet, never>): Promise<void> {
    // For run mode, just output the final result
    const finalText = await turnResult.text;
    if (finalText && finalText.trim()) {
      this.handleOutput(finalText);
    }
  }

  handleError(error: any): void {
    const errorMessage = error.message || "An unknown error occurred";
    console.error(`Error: ${errorMessage}`);
  }
  
  close(): void {
    // Nothing to clean up for stdout
  }
}