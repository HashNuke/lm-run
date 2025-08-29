import type { ModelMessage, LanguageModel } from "ai";
import { SessionFactory } from "../session";
import { logger, logSessionMessage } from "../logger";
import { setup } from "../setup";
import { executeTurn } from "../turn";
import type { SessionConfig, SessionContext } from "../types";
import { createInitMessages } from './utils';
import { describeModelsConfig } from '../model-utils';

async function runOnce(config: SessionConfig): Promise<void> {
  // Set up model and tools - this returns the full SessionContext
  const context = await setup(config);

  const { ioHandlers } = SessionFactory.createSession(context.sessionType, context.id);

  try {

    // Initialize all handlers
    await Promise.all(
      ioHandlers.map(handler => handler.intro && handler.intro(context))
    );

    const messages = createInitMessages(context.config);

    if (!context.config.initialPrompt) {
      return;
    }

    const userMessage = {
      role: "user",
      content: context.config.initialPrompt,
    } as ModelMessage;
    messages.push(userMessage);

    // Log the user message
    logSessionMessage(context.id, 'user', userMessage);

    logger.info("Executing run command", {
      messages: messages,
      mode: 'work'
    });

    const abortController = new AbortController();
    const turnResult = executeTurn(context, messages, abortController.signal);

    // Let all ioHandlers process the turn result
    await Promise.all(
      ioHandlers.map(async (handler) => {
        if (handler.handleStreamResult) {
          await handler.handleStreamResult(turnResult);
        }
      })
    );
  } finally {
    ioHandlers.forEach(handler => handler.close && handler.close());
  }
}

export { runOnce };
