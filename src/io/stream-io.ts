import type { SessionContext, IoHandler } from "../types";
import type { StreamTextResult, ToolSet } from "ai";

/**
 * StreamOutputHandler - JSON stream output to stdout
 * Used for 'stream' session type
 */
export class StreamIoHandler implements IoHandler {

  private buffer: string = "";
  private closed: boolean = false;

  constructor() {
    process.stdin.setEncoding('utf8');
  }

  async readInput(): Promise<string | null> {
    if (this.closed) return null;

    return new Promise((resolve) => {
      const onData = (chunk: string) => {
        this.buffer += chunk;

        // Try to parse complete JSON objects from buffer
        const lines = this.buffer.split('\n');

        for (let i = 0; i < lines.length - 1; i++) {
          const line = lines[i]?.trim();
          if (line) {
            try {
              const parsed = JSON.parse(line);
              // Remove processed line from buffer
              this.buffer = lines.slice(i + 1).join('\n');

              // Clean up listeners
              process.stdin.removeListener('data', onData);
              process.stdin.removeListener('end', onEnd);

              // Return the prompt from JSON
              resolve(parsed.prompt || parsed.message || parsed.content || null);
              return;
            } catch (e) {
              // Not valid JSON yet, continue buffering
            }
          }
        }
      };

      const onEnd = () => {
        this.closed = true;
        process.stdin.removeListener('data', onData);
        resolve(null);
      };

      process.stdin.on('data', onData);
      process.stdin.once('end', onEnd);
    });
  }

  intro(context: SessionContext): void {
    const output = {
      type: 'intro',
      timestamp: new Date().toISOString(),
      sessionId: context.sessionId,
      sessionType: context.sessionType,
    };
    process.stdout.write(JSON.stringify(output) + '\n');
  }

  handleOutput(message: any): void {
    // Output as single-line JSON for streaming
    const output = {
      type: 'response',
      timestamp: new Date().toISOString(),
      message: typeof message === 'string' ? message : message,
    };

    // Write JSON line to stdout
    process.stdout.write(JSON.stringify(output) + '\n');
  }

  handleTurnStart(): void {
    const output = {
      type: 'turn-start',
      timestamp: new Date().toISOString(),
    };
    process.stdout.write(JSON.stringify(output) + '\n');
  }

  async handleStreamResult(turnResult: StreamTextResult<ToolSet, never>): Promise<void> {
    // Stream the text in real-time for stream mode
    if (turnResult.textStream) {
      for await (const chunk of turnResult.textStream) {
        const output = {
          type: 'text-chunk',
          timestamp: new Date().toISOString(),
          chunk: chunk,
        };
        process.stdout.write(JSON.stringify(output) + '\n');
      }
    }

    // Also output final result
    const finalText = await turnResult.text;
    if (finalText && finalText.trim()) {
      this.handleOutput(finalText);
    }
  }

  handleError(error: any): void {
    const output = {
      type: 'error',
      timestamp: new Date().toISOString(),
      error: error.message || "An unknown error occurred",
    };
    process.stdout.write(JSON.stringify(output) + '\n');
  }

  close(): void {
    this.closed = true;

    // Send end-of-stream marker
    const endMarker = {
      type: 'end',
      timestamp: new Date().toISOString(),
    };
    process.stdout.write(JSON.stringify(endMarker) + '\n');
  }
}
