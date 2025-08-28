import type { ModelMessage } from "ai";
import { UserIoHandler } from "../io/user-io";
import { LogHandler } from "../io/log-handler";
import { TranscriptHandler } from "../io/transcript-handler";
import { logger, logSessionMessage } from "../logger";
import { setup } from "../setup";
import { executeTurn } from "../turn";
import { checkNextSpeaker } from '../next-speaker'
import type { SessionConfig, SessionContext, IoHandler } from "../types";

import {
  initializeTranscript,
  recordTranscriptInput,
  recordTranscriptError,
} from "../transcript";
import { handleSlashCommand } from "../slash-commands";
import { createInitMessages, callHandlers } from './utils';
import { describeModelsConfig } from '../model-utils';

async function startChat(config: SessionConfig): Promise<void> {
  // Set up model and tools - this returns the full SessionContext
  const context = await setup(config);

  // Create our handlers for this chat session
  const handlers: IoHandler[] = [
    new UserIoHandler(),
    new LogHandler(context.id),
    new TranscriptHandler(context.id)
  ];

  try {
    // Show introduction to user
    await callHandlers(context, handlers, 'intro', context);

    // Initialize conversation with system messages
    const messages = createInitMessages(context.config);

    logger.info("Starting interactive chat", { mode: 'chat' });

    // Start the conversation loop
    await runConversationLoop(context, handlers, messages);

  } finally {
    // Clean up when done
    await callHandlers(context, handlers, 'close');
  }
}

async function runConversationLoop(
  context: SessionContext,
  handlers: IoHandler[],
  messages: ModelMessage[]
): Promise<void> {

  let conversationCount = 0;

  while (true) {
    // Get user input (use initial prompt on first turn if provided)
    let userInput: string | null;
    if (conversationCount === 0 && context.config.initialPrompt) {
      userInput = context.config.initialPrompt;
    } else {
      const results = await callHandlers(context, handlers, 'readInput');
      userInput = results.find(r => r !== undefined && r !== null) as string | null;
    }

    if (!userInput) {
      await callHandlers(context, handlers, 'showGoodbye');
      logger.info("Session ended by user");
      break;
    }

    // Handle slash commands.
    // These are not added to transcript.
    // These are for now, just run locally.
    const commandResult = handleSlashCommand(userInput);
    if (commandResult.handled) {
      if (commandResult.response) {
        await callHandlers(context, handlers, 'handleOutput', commandResult.response);
      }
      if (commandResult.shouldExit) {
        await callHandlers(context, handlers, 'showGoodbye');
        logger.info("Session ended by exit command");
        break;
      }
      continue;
    }

    // Add user message to conversation
    const userMessage: ModelMessage = { role: "user", content: userInput };
    messages.push(userMessage);
    await recordTranscriptInput(context, userInput);

    // Log the user message
    logSessionMessage(context.id, userMessage);

    // Get AI response (may take multiple turns)
    await callHandlers(context, handlers, 'pauseInput');

    try {
      const continueConversation = await runAiTurns(
        context,
        handlers,
        messages
      );

      if (!continueConversation) {
        break;
      }
    } finally {
      await callHandlers(context, handlers, 'resumeInput');
    }

    conversationCount++;
  }
}

async function runAiTurns(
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
      await recordTranscriptError(context, error);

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

export { startChat };
