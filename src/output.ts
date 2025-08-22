import type { OutputHandler } from "./types";

/**
 * UserOutputHandler - Formatted output for interactive user
 * Used for 'chat' session type
 */
export class UserOutputHandler implements OutputHandler {
  publishOutput(message: any): void {
    // For user mode, we format the message nicely
    if (typeof message === 'string') {
      console.log(`\n${message}`);
    } else if (message.text) {
      console.log(`\n${message.text}`);
    } else if (message.content) {
      console.log(`\n${message.content}`);
    } else {
      // Fallback for other message types
      console.log(`\n${JSON.stringify(message, null, 2)}`);
    }
  }

  close(): void {
    // Nothing to close for console output
  }
}

/**
 * StreamOutputHandler - JSON stream output to stdout
 * Used for 'stream' session type
 */
export class StreamOutputHandler implements OutputHandler {
  publishOutput(message: any): void {
    // Output as single-line JSON for streaming
    const output = {
      type: 'response',
      timestamp: new Date().toISOString(),
      message: typeof message === 'string' ? message : message,
    };
    
    // Write JSON line to stdout
    process.stdout.write(JSON.stringify(output) + '\n');
  }

  close(): void {
    // Send end-of-stream marker
    const endMarker = {
      type: 'end',
      timestamp: new Date().toISOString(),
    };
    process.stdout.write(JSON.stringify(endMarker) + '\n');
  }
}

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