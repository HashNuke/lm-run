import type { StreamTextResult, ToolSet, ModelMessage } from "ai";
import { logger, logSessionMessage } from "../logger";
import type { IoHandler } from "../types";

/**
 * LogHandler - Handles logging of AI interactions
 * Processes stream results and logs tool use, tool results, and final messages
 */
export class LogHandler implements IoHandler {
  private sessionId: string;

  constructor(sessionId: string) {
    this.sessionId = sessionId;
  }

  async handleUserMessage(message: ModelMessage) {
    logSessionMessage(this.sessionId, message);
  }

  /**
   * Process a complete turn result for logging
   */
  async handleStreamResult(turnResult: StreamTextResult<ToolSet, never>): Promise<void> {
    const steps = await Promise.resolve(turnResult.steps)

    for (const step of steps) {
      const { response, usage } = step;

      for (const message of response.messages) {
        logSessionMessage(this.sessionId, message);
      }
    }

    // TODO add
    // logUsageStats(totalUsage)
  }
}
