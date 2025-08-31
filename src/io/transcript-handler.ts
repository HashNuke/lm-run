import type { StreamTextResult, ToolSet, ModelMessage } from "ai";
import { logger, logToTranscript } from "../logger";
import type { IoHandler } from "../types";

/**
 * LogHandler - Handles logging of AI interactions
 * Processes stream results and logs tool use, tool results, and final messages
 */
export class TranscriptHandler implements IoHandler {
  private sessionId: string;

  constructor(sessionId: string) {
    this.sessionId = sessionId;
  }

  async handleUserMessage(message: ModelMessage) {
    logToTranscript(this.sessionId, [message]);
  }

  /**
   * Process a complete turn result for logging
   */
  async handleStreamResult(turnResult: StreamTextResult<ToolSet, never>): Promise<void> {
    const response = await Promise.resolve(turnResult.response)

    logToTranscript(this.sessionId, response.messages);
  }
}
