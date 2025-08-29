import type { ModelMessage } from "ai";
import { UserIoHandler } from "../io/user-io";
import { LogHandler } from "../io/log-handler";
import { TranscriptHandler } from "../io/transcript-handler";
import { logger, logSessionMessage } from "../logger";
import { setup } from "../setup";
import { runAiTurns } from "./ai-turns";
import type { SessionConfig, SessionContext, IoHandler } from "../types";
import { createInitMessages, callHandlers } from './utils';

async function runOnce(config: SessionConfig): Promise<void> {
  // Set up model and tools - this returns the full SessionContext
  const context = await setup(config);

  // Create handlers for run-once mode (no user input)
  const handlers: IoHandler[] = [
    new UserIoHandler({ disableInput: true }),
    new LogHandler(context.id),
    new TranscriptHandler(context.id)
  ];

  try {
    // Show introduction to user
    await callHandlers(context, handlers, 'intro', context);

    // Initialize conversation with system messages
    const messages = createInitMessages(context.config);

    if (!context.config.initialPrompt) {
      return;
    }

    // Add user message to conversation
    const userMessage: ModelMessage = { role: "user", content: context.config.initialPrompt };
    messages.push(userMessage);

    // Log the user message
    logSessionMessage(context.id, userMessage);

    logger.info("Executing run command", { mode: 'run' });

    // Execute AI turns (will handle all the formatting and tool execution)
    await runAiTurns(context, handlers, messages);

  } finally {
    // Clean up when done
    await callHandlers(context, handlers, 'close');
  }
}

export { runOnce };
