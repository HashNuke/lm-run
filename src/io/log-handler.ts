import type { StreamTextResult, ToolSet } from "ai";
import { logger, logSessionMessage } from "../logger";
import { BaseOutputHandler } from "./base-output-handler";

/**
 * LogHandler - Handles logging of AI interactions
 * Processes stream results and logs tool calls, results, and final messages
 */
export class LogHandler extends BaseOutputHandler {
  constructor(private sessionId: string) {
    super();
  }

  /**
   * Process a complete turn result for logging
   */
  override async handleStreamResult(turnResult: StreamTextResult<ToolSet, never>): Promise<void> {
    // Process fullStream for logging
    for await (const part of turnResult.fullStream) {
      switch (part.type) {
        case 'tool-call':
          logSessionMessage(this.sessionId, 'assistant', {
            content: [{
              type: 'tool_use',
              id: part.toolCallId,
              name: part.toolName,
              input: part.input
            }]
          });
          break;

        case 'tool-result':
          logSessionMessage(this.sessionId, 'user', {
            content: [{
              tool_use_id: part.toolCallId,
              type: 'tool_result',
              content: JSON.stringify(part.output)
            }]
          }, {
            toolUseResult: part.output
          });
          break;

        case 'tool-error':
          //todo
          break;
        case 'text':
          //todo
          break;
        case 'finish':
          if (part.totalUsage) {
            // Log usage stats with the final message if available
            const response = await turnResult.response;
            if (response.messages && response.messages.length > 0) {
              const assistantMessage = response.messages.find(m => m.role === 'assistant');
              if (assistantMessage) {
                logSessionMessage(this.sessionId, 'assistant', assistantMessage, {
                  usageStats: part.totalUsage,
                });
              }
            }
          }
          break;
      }
    }
  }
}
