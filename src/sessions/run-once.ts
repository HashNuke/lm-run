import type { ModelMessage, LanguageModel } from "ai";
import { SessionFactory } from "../session";
import { logger, logSessionMessage } from "../logger";
import { setup } from "../setup";
import { executeTurn } from "../turn";
import type { SessionConfig } from "../types";
import {
  initializeTranscript,
} from "../transcript";
import { displayTranscriptPaths } from "./utils";
import { createInitMessages } from './utils';

async function runOnce(config: SessionConfig): Promise<void> {
  const transcriptPaths = await initializeTranscript(config);
  const sessionId = transcriptPaths.sessionId;

  const { outputHandlers } = SessionFactory.createSession(config.sessionType, sessionId);
  const primaryOutputHandler = outputHandlers[0];

  try {
    const model = await setup(config, primaryOutputHandler);

    displayTranscriptPaths(primaryOutputHandler, transcriptPaths)

    const messages = createInitMessages(config);

    if (!config.initialPrompt) {
      return;
    }

    const userMessage = {
      role: "user",
      content: config.initialPrompt,
    } as ModelMessage;
    messages.push(userMessage);

    // Log the user message
    logSessionMessage(sessionId, 'user', userMessage);

    logger.info("Executing run command", {
      messages: messages,
      mode: 'work'
    });

    primaryOutputHandler.publishOutput("");

    const abortController = new AbortController();
    const turnResult = executeTurn(config, messages, abortController.signal);

    // Let all output handlers process the turn result
    await Promise.all(
      outputHandlers.map(async (handler) => {
        if (handler.handleStreamResult) {
          await handler.handleStreamResult(turnResult);
        }
      })
    );

    const response = await turnResult.response;

    if (response.messages && response.messages.length > 0) {
      const lastMessage = response.messages[response.messages.length - 1];
      if (lastMessage?.role === "assistant") {
        primaryOutputHandler.publishOutput(lastMessage.content);
      }
    }
  } finally {
    outputHandlers.forEach(handler => handler.close());
  }
}

export { runOnce };
