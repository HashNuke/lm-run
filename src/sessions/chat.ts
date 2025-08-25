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

    logger.info("Starting interactive chat", {
      mode: 'work'
    });
    displayChatIntro(config, outputHandler);

    let turnCount = 0;

    while (true) {
      let input: string | null;
      if (turnCount === 0 && config.initialPrompt) {
        input = config.initialPrompt;
      } else {
        input = await inputHandler.readInput();
      }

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
          logger.info("Session ended by exit command");
          return;
        }
        continue;
      }

      await recordTranscriptInput(config, input);
      // Add user message to conversation
      messages.push({ role: "user", content: input });

      let maxTurns = 20;

      while (turnCount < maxTurns) {
        turnCount++;
        logger.info(`Turn ${turnCount}`, { messageCount: messages.length });

        try {
          output.showProcessing(config.sessionType);

          const turnResult = executeTurn(config, messages);

          // Handle streaming if outputHandler supports it
          if (outputHandler.streamOutput && turnResult.textStream) {
            await outputHandler.streamOutput(turnResult.textStream);
          }

          const [toolCalls, toolResults, response, finishReason, finalText] = await Promise.all([
            turnResult.toolCalls,
            turnResult.toolResults,
            turnResult.response,
            turnResult.finishReason,
            turnResult.text
          ]);

          // Publish the final assistant text for permanent display
          if (finalText && finalText.trim()) {
            await outputHandler.publishOutput({ role: 'assistant', content: finalText });
          }

          // Check if response and messages exist
          if (!response || !response.messages) {
            logger.warn("No response or messages received, ending conversation");
            break;
          }

          // If no progress made, end conversation
          if (response.messages.length === 0) {
            logger.warn("No progress made, ending conversation");
            break;
          }

          messages.push(...response.messages)

          // Display tool results and any non-assistant messages
          const toolMessages = response.messages.filter(msg => msg.role === 'tool');
          if (toolMessages.length > 0) {
            await outputHandler.publishOutput(toolMessages);
          }

          // return {
          //   shouldContinue: nextSpeaker?.next_speaker === 'model',
          //   reasoning: nextSpeaker?.reasoning
          // };

          // If finished cleanly, we're done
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
  }
}

export { startChat };
