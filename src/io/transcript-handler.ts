import type { StreamTextResult, ToolSet } from "ai";
import { logger, logSessionMessage } from "../logger";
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

  /**
   * Process a complete turn result for logging
   */
  async handleStreamResult(turnResult: StreamTextResult<ToolSet, never>): Promise<void> {
    const steps = await Promise.resolve(turnResult.steps)

    for (const step of steps) {
      const { response, usage } = step;

      for (const message of response.messages) {
        logSessionMessage(this.sessionId, message, 'transcript');
      }
    }

    // TODO add
    // logUsageStats(totalUsage)

    // Order for logging
    // * response messages (which will include tool results)
    // * log tool results
  }
}
