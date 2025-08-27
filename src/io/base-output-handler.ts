import type { OutputHandler, SessionContext } from "../types";
import type { StreamTextResult, ToolSet } from "ai";

/**
 * BaseOutputHandler - Default no-op implementations for all OutputHandler methods
 * Extend this class and override only the methods you need
 */
export abstract class BaseOutputHandler implements OutputHandler {
  intro(_context: SessionContext): void | Promise<void> {
    // Default no-op
  }

  handleOutput(_message: any): void | Promise<void> {
    // Default no-op
  }

  handleTurnStart(): void | Promise<void> {
    // Default no-op
  }

  async handleStreamResult(_turnResult: StreamTextResult<ToolSet, never>): Promise<void> {
    // Default no-op
  }

  handleError(_error: any): void | Promise<void> {
    // Default no-op
  }

  handleAbortTurn(): void | Promise<void> {
    // Default no-op
  }

  close(): void {
    // Default no-op
  }
}