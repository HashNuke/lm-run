import type { ModelMessage, LanguageModel } from "ai";
import { SessionFactory } from "../session";
import { logger } from "../logger";
import { setup } from "../setup";
import { executeTurn } from "../turn";
import type { SessionConfig } from "../types";
import {
  initializeTranscript,
} from "../transcript";
import { getModelForMode } from "../model-utils";
import { displayTranscriptPaths } from "./utils";
import { createInitMessages } from './utils';

async function runOnce(config: SessionConfig): Promise<void> {
  const { outputHandler } = SessionFactory.createSession(config.sessionType);
  try {
    const model = await setup(config, outputHandler);
    const transcriptPaths = await initializeTranscript(config);

    displayTranscriptPaths(outputHandler, transcriptPaths)

    const messages = createInitMessages(config);

    if (!config.initialPrompt) {
      return;
    }

    messages.push({
      role: "user",
      content: config.initialPrompt,
    });

    const workModel = getModelForMode(config.models, 'work');
    const inputPayload = {
      model: workModel.model,
      provider: workModel.provider,
      messages: messages,
    };

    logger.info("Executing run command", inputPayload);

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
      const lastMessage = responseMessages[responseMessages.length - 1];
      if (lastMessage?.role === "assistant") {
        outputHandler.publishOutput(lastMessage.content);
      }
    }
  } finally {
    outputHandler.close();
  }
}

export { runOnce };
