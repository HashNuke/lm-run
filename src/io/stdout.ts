import type { OutputHandler } from "../types";

/**
 * StdOutHandler - Simple stdout output
 * Used for 'run' session type
 */
export class StdOutHandler implements OutputHandler {
  publishOutput(message: any): void {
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

  close(): void {
    // Nothing to close
  }
}
