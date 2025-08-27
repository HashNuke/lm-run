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
import { displayChatIntro } from "../utils";
import { createInitMessages } from './utils';
import { createOutputHelpers } from '../io/helpers';


async function startStream(config: SessionConfig): Promise<void> {
  const transcriptPaths = await initializeTranscript(config);
  const sessionId = transcriptPaths.sessionId;

  const { inputHandler, outputHandlers } = SessionFactory.createSession(
    config.sessionType, sessionId
  );
  const primaryOutputHandler = outputHandlers[0];
  const output = createOutputHelpers(primaryOutputHandler);

  try {
    const model = await setup(config, primaryOutputHandler);

    output.showTranscriptPaths(transcriptPaths.htmlPath, transcriptPaths.jsonlPath);

    const messages = createInitMessages(config);

    logger.info("Starting interactive stream", {
      mode: 'work'
    });
    displayChatIntro(config, primaryOutputHandler);

    while (true) {
      const input = await inputHandler.readInput();

      if (input === null) {
        output.showGoodbye();
        logger.info("Session ended by user");
        break;
      }

      const commandResult = handleSlashCommand(input);
      if (commandResult.handled) {
        if (commandResult.response) {
          primaryOutputHandler.publishOutput(commandResult.response);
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
          output.showProcessing(config.sessionType);

          const turnResult = executeTurn(config, messages);

          // Let all output handlers process the turn result
          await Promise.all(
            outputHandlers.map(async (handler) => {
              if (handler.handleStreamResult) {
                await handler.handleStreamResult(turnResult);
              }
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
          output.showError(error);
          logger.error("Error generating response", { error: error.message, turn: turnCount });
          await recordTranscriptError(config, error);
          messages.pop(); // Remove user message on error
          break;
        }
      }

      output.showTurnInfo(turnCount, maxTurns);
      if (turnCount >= maxTurns) {
        logger.warn(`Reached maximum turns (${maxTurns}), ending conversation`);
      }
    }
  } finally {
    output.close();
    inputHandler.close();
    outputHandlers.forEach(handler => handler.close());
  }
}

export { startStream };
