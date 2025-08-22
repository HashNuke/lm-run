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
import { getModelForMode } from "../model-utils";
import { createInitMessages } from './utils';


async function startStream(config: SessionConfig): Promise<void> {
  const { inputHandler, outputHandler } = SessionFactory.createSession(
    config.sessionType
  );
  try {
    const model = await setup(config, outputHandler);
    await initializeTranscript(config);

    const messages = createInitMessages(config);

    while (true) {
      const input = await inputHandler.readInput();

      if (input === null) {
        logger.info("Session ended by user");
        break;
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

        outputHandler.publishOutput({
          type: "input",
          content: input,
          timestamp: new Date().toISOString(),
        });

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
        outputHandler.publishOutput({
          type: "error",
          error: errorMessage,
          timestamp: new Date().toISOString(),
        });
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

export { startStream };
