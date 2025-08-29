import type { ModelMessage } from "ai";
import { executeTurn } from "./turn";
import { checkNextSpeaker } from '../next-speaker';
import { callHandlers } from './utils';
import { logger } from "../logger";
import type { SessionContext, IoHandler } from "../types";

export async function runAiTurns(
  context: SessionContext,
  handlers: IoHandler[],
  messages: ModelMessage[]
): Promise<boolean> {

  const MAX_TURNS = 20;
  let turnCount = 0;

  while (turnCount < MAX_TURNS) {
    turnCount++;
    logger.info(`Turn ${turnCount}`, { messageCount: messages.length });

    const abortController = new AbortController();

    try {
      // Start the turn (handlers get abort controller)
      await callHandlers(context, handlers, 'handleTurnStart', abortController);

      // Execute AI generation
      const turnResult = executeTurn(context, messages, abortController.signal);

      // Stream the response
      await callHandlers(context, handlers, 'handleStreamResult', turnResult);

      // Wait for completion
      const [response, finishReason, finalText] = await Promise.all([
        turnResult.response,
        turnResult.finishReason,
        turnResult.text,
      ]);

      // Check for valid response
      if (!response || !response.messages) {
        logger.warn("No response or messages received, ending conversation");
        return false;
      }

      if (response.messages.length === 0) {
        logger.warn("No progress made, ending conversation");
        return false;
      }

      // Add AI response to conversation
      messages.push(...response.messages);

      // Check if AI finished with text (not a tool call)
      if (finalText && finishReason !== 'tool-calls') {
        logger.info(`Conversation completed in ${turnCount} turns; Did not end with toolcall`);
        return true; // Turn complete, continue conversation
      }

      // Check who should speak next
      const nextSpeakerResult = await checkNextSpeaker(context, messages);

      if (nextSpeakerResult == null) {
        logger.info(`Conversation completed in ${turnCount} turns; No next speaker;`);
        return true; // Conversation complete
      }

      if (nextSpeakerResult.nextSpeaker === 'model') {
        messages.push({ role: 'user', content: 'Please continue.' });
        logger.info('Model should continue speaking');
        // Continue to next iteration
      } else {
        logger.info('User should speak');
        return true; // User's turn
      }

    } catch (error: any) {
      if (abortController.signal.aborted) {
        logger.info("Turn aborted by user", { turn: turnCount });
        // Continue conversation after interrupt
        return true;
      }

      // Real error occurred
      await callHandlers(context, handlers, 'handleError', error);
      logger.error("Error generating response", { error: error.message, turn: turnCount });

      // Remove failed user message
      messages.pop();
      return true; // Continue despite error

    } finally {
      // Clean up turn state
      await callHandlers(context, handlers, 'handleTurnEnd');
    }
  }

  // Hit max turns
  const warningMsg = `⚠️ Reached maximum turns (${MAX_TURNS}), ending conversation`;
  await callHandlers(context, handlers, 'handleOutput', warningMsg);
  logger.warn(`Reached maximum turns (${MAX_TURNS}), ending conversation`);

  return true;
}