import type { ModelMessage, LanguageModel } from "ai";
import { SessionFactory } from "../session";
import { logger, logSessionMessage } from "../logger";
import { setup } from "../setup";
import { executeTurn } from "../turn";
import type { SessionConfig } from "../types";
import {
  initializeTranscript,
} from "../transcript";
import { createInitMessages } from './utils';

async function runOnce(config: SessionConfig): Promise<void> {
  const transcriptPaths = await initializeTranscript(config);
  const sessionId = transcriptPaths.sessionId;

  const { outputHandlers } = SessionFactory.createSession(config.sessionType, sessionId);

  try {
    const model = await setup(config, outputHandlers[0]); // Use first handler for setup

    const context = {
      sessionId,
      sessionType: config.sessionType,
      transcriptPaths,
    };

    // Initialize all handlers
    await Promise.all(
      outputHandlers.map(handler => handler.intro(context))
    );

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

    const abortController = new AbortController();
    const turnResult = executeTurn(config, messages, abortController.signal);

    // Let all output handlers process the turn result
    await Promise.all(
      outputHandlers.map(async (handler) => {
        await handler.handleStreamResult(turnResult);
      })
    );
  } finally {
    outputHandlers.forEach(handler => handler.close());
  }
}

export { runOnce };
