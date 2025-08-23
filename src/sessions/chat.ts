import type { ModelMessage } from "ai";
import { SessionFactory } from "../session";
import { logger } from "../logger";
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
import { getModelForMode } from "../model-utils";
import { createInitMessages } from './utils';
import { createOutputHelpers } from '../helpers/output';

async function startChat(config: SessionConfig): Promise<void> {
  const { inputHandler, outputHandler } = SessionFactory.createSession(
    config.sessionType
  );
  const output = createOutputHelpers(outputHandler);

  try {
    const model = await setup(config, outputHandler);
    const transcriptPaths = await initializeTranscript(config);

    output.showTranscriptPaths(transcriptPaths.htmlPath, transcriptPaths.jsonlPath);

    const messages = createInitMessages(config);

    const workModel = getModelForMode(config.models, 'work');
    logger.info("Starting interactive chat", {
      provider: workModel.provider,
      model: workModel.model,
    });
    displayChatIntro(config, outputHandler);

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
          outputHandler.publishOutput(commandResult.response);
        }
        if (commandResult.shouldExit) {
          break;
        }
        continue;
      }

      await recordTranscriptInput(config, input);
      // Add user message to conversation
      messages.push({ role: "user", content: input });

      let maxTurns = 20;
      let turnCount = 0;

      while (turnCount < maxTurns) {
        turnCount++;
        logger.info(`Turn ${turnCount}`, { messageCount: messages.length });

        try {
          output.showProcessing(config.sessionType);

          const turnResult = await executeTurn(config, messages);

          // If no progress made, end conversation
          if (turnResult.response.messages.length === 0) {
            logger.warn("No progress made, ending conversation");
            break;
          }

          messages.push(...turnResult.response.messages)

          // return {
          //   shouldContinue: nextSpeaker?.next_speaker === 'model',
          //   reasoning: nextSpeaker?.reasoning
          // };

          // If finished cleanly, we're done
          if (turnResult.text && turnResult.finishReason !== 'tool-calls') {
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
  }
}

export { startChat };
