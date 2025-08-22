import type { ModelMessage } from "ai";
import { SessionFactory } from "../session";
import { logger } from "../logger";
import { setup } from "../setup";
import { executeTurn } from "../turn";
import type { SessionConfig } from "../types";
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

async function startChat(config: SessionConfig): Promise<void> {
  const { inputHandler, outputHandler } = SessionFactory.createSession(
    config.sessionType
  );
  try {
    const model = await setup(config, outputHandler);
    const transcriptPaths = await initializeTranscript(config);

    outputHandler.publishOutput(`Transcript (HTML): ${transcriptPaths.htmlPath}`);
    outputHandler.publishOutput(`Transcript (JSONL): ${transcriptPaths.jsonlPath}`);
    outputHandler.publishOutput('');

    const messages = createInitMessages(config)

    const workModel = getModelForMode(config.models, 'work');
    logger.info("Starting interactive chat", {
      provider: workModel.provider,
      model: workModel.model,
    });
    displayChatIntro(config, outputHandler);

    while (true) {
      const input = await inputHandler.readInput();

      if (input === null) {
        outputHandler.publishOutput("Goodbye!");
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
      messages.push({ role: "user", content: input });

      try {
        const workModel = getModelForMode(config.models, 'work');
        const inputPayload = {
          model: workModel.model,
          provider: workModel.provider,
          messages: messages,
        };

        logger.info("Processing user input", { inputLength: input.length });

        outputHandler.publishOutput(
          "\nINPUT: " + JSON.stringify(inputPayload, null, 2)
        );
        outputHandler.publishOutput("");

        const responseMessages = await executeTurn(
          model,
          messages,
          config,
          outputHandler
        );

        if (responseMessages && responseMessages.length > 0) {
          messages.push(...responseMessages);
          const lastMessage = responseMessages[responseMessages.length - 1];
          if (lastMessage?.role === "assistant") {
            await recordTranscriptOutput(config, lastMessage.content);
            outputHandler.publishOutput(lastMessage.content);
          }
        }
      } catch (error: any) {
        const errorMessage = error.message || "An unknown error occurred";
        outputHandler.publishOutput(
          `\nError generating response: ${errorMessage}\n`
        );
        logger.error("Error generating response", { error: errorMessage });
        await recordTranscriptError(config, error);
        messages.pop();
      }
    }
  } finally {
    outputHandler.close();
    inputHandler.close();
  }
}

export { startChat };
