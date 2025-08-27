import type { SessionContext } from "../types";
import type { StreamTextResult, ToolSet } from "ai";
import { BaseOutputHandler } from "./base-output-handler";

/**
 * StreamOutputHandler - JSON stream output to stdout
 * Used for 'stream' session type
 */
export class StreamOutputHandler extends BaseOutputHandler {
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
    // Send end-of-stream marker
    const endMarker = {
      type: 'end',
      timestamp: new Date().toISOString(),
    };
    process.stdout.write(JSON.stringify(endMarker) + '\n');
  }
}
