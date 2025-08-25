import type { OutputHandler } from "../types";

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
