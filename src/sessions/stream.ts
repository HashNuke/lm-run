import type { ModelMessage } from "ai";
import { SessionFactory } from "../session";
import { logger, logSessionMessage } from "../logger";
import { setup } from "../setup";
import { executeTurn } from "../turn";
import { checkNextSpeaker } from '../next-speaker'
import type { SessionConfig } from "../types";
import { toolRegistry } from "../tools/index.js";
import {
  initializeTranscript,
  recordTranscriptInput,
  recordTranscriptOutput,
  recordTranscriptError,
} from "../transcript";
import { handleSlashCommand } from "../slash-commands";
import { createInitMessages } from './utils';
import { describeModelsConfig } from '../model-utils';


async function startStream(config: SessionConfig): Promise<void> {
  const transcriptPaths = await initializeTranscript(config);
  const sessionId = transcriptPaths.sessionId;

  const { inputHandler, outputHandlers } = SessionFactory.createSession(
    config.sessionType, sessionId
  );

  try {
    const setupResult = await setup(config);
    const model = setupResult.model;

    const context = {
      sessionId,
      sessionType: config.sessionType,
      transcriptPaths,
      models: describeModelsConfig(config.models),
      mcpStatus: setupResult.setupInfo.mcpStatus,
      toolConfig: setupResult.setupInfo.toolConfig,
    };

    // Initialize all handlers
    await Promise.all(
      outputHandlers.map(handler => handler.intro(context))
    );

    const messages = createInitMessages(config);

    logger.info("Starting interactive stream", {
      mode: 'work'
    });

    while (true) {
      const input = await inputHandler.readInput();

      if (input === null) {
        // Call showGoodbye on UI handlers only (not LogHandler)
        for (const handler of outputHandlers) {
          if ('showGoodbye' in handler && typeof handler.showGoodbye === 'function') {
            handler.showGoodbye();
          }
        }
        logger.info("Session ended by user");
        break;
      }

      const commandResult = handleSlashCommand(input);
      if (commandResult.handled) {
        if (commandResult.response) {
          await Promise.all(
            outputHandlers.map(handler => handler.handleOutput(commandResult.response))
          );
        }
        if (commandResult.shouldExit) {
          break;
        }
        continue;
      }

      await recordTranscriptInput(config, input);
      // Add user message to conversation
      const userMessage = { role: "user", content: input } as ModelMessage;
      messages.push(userMessage);

      // Log the user message
      logSessionMessage(sessionId, 'user', userMessage);

      let maxTurns = 20;
      let turnCount = 0;

      while (turnCount < maxTurns) {
        turnCount++;
        logger.info(`Turn ${turnCount}`, { messageCount: messages.length });

        try {
          // Start turn on all handlers
          await Promise.all(
            outputHandlers.map(handler => handler.handleTurnStart())
          );

          const turnResult = executeTurn(config, messages);

          // Let all output handlers process the turn result
          await Promise.all(
            outputHandlers.map(async (handler) => {
              await handler.handleStreamResult(turnResult);
            })
          );

          const response = await turnResult.response;

          // If no progress made, end conversation
          if (response.messages.length === 0) {
            logger.warn("No progress made, ending conversation");
            break;
          }

          messages.push(...response.messages)

          // If finished cleanly, we're done
          const [finalText, finishReason] = await Promise.all([
            turnResult.text,
            turnResult.finishReason,
          ]);

          if (finalText && finishReason !== 'tool-calls') {
            logger.info(`Conversation completed in ${turnCount} turns; Did not end with toolcall`);
            break;
          }

          const nextSpeakerResult = await checkNextSpeaker(config, messages);

          if (nextSpeakerResult == null) {
            logger.info(`Conversation completed in ${turnCount} turns; No next speaker;`);
            break;
          }

          if (nextSpeakerResult.nextSpeaker == 'model') {
            messages.push({ role: 'user', content: 'Please continue.' });
            logger.info('Model should continue speaking');
          } else {
            logger.info('User should speak');
            break;
          }

        } catch (error: any) {
          await Promise.all(
            outputHandlers.map(handler => handler.handleError(error))
          );
          logger.error("Error generating response", { error: error.message, turn: turnCount });
          await recordTranscriptError(config, error);
          messages.pop(); // Remove user message on error
          break;
        }
      }

      // Show turn info if we hit max turns
      if (turnCount >= maxTurns) {
        const warningMsg = `⚠️ Reached maximum turns (${maxTurns}), ending conversation`;
        await Promise.all(
          outputHandlers.map(handler => handler.handleOutput(warningMsg))
        );
        logger.warn(`Reached maximum turns (${maxTurns}), ending conversation`);
      }
    }
  } finally {
    inputHandler.close();
    outputHandlers.forEach(handler => handler.close());
  }
}

export { startStream };
