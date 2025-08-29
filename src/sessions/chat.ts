import type { ModelMessage } from "ai";
import { UserIoHandler } from "../io/user-io";
import { LogHandler } from "../io/log-handler";
import { TranscriptHandler } from "../io/transcript-handler";
import { logger, logSessionMessage } from "../logger";
import { setup } from "../setup";
import { runAiTurns } from "./ai-turns";
import type { SessionConfig, SessionContext, IoHandler } from "../types";
import { handleSlashCommand } from "../slash-commands";
import { createInitMessages, callHandlers } from './utils';

async function startChat(config: SessionConfig): Promise<void> {
  // Set up model and tools - this returns the full SessionContext
  const context = await setup(config);

  // Create our handlers for this chat session
  const handlers: IoHandler[] = [
    new UserIoHandler(),
    new LogHandler(context.id),
    new TranscriptHandler(context.id)
  ];

  try {
    // Show introduction to user
    await callHandlers(context, handlers, 'intro', context);

    // Initialize conversation with system messages
    const messages = createInitMessages(context.config);

    logger.info("Starting interactive chat", { mode: 'chat' });

    // Start the conversation loop
    await runConversationLoop(context, handlers, messages);

  } finally {
    // Clean up when done
    await callHandlers(context, handlers, 'close');
  }
}

async function runConversationLoop(
  context: SessionContext,
  handlers: IoHandler[],
  messages: ModelMessage[]
): Promise<void> {

  let conversationCount = 0;

  while (true) {
    // Get user input (use initial prompt on first turn if provided)
    let userInput: string | null;
    if (conversationCount === 0 && context.config.initialPrompt) {
      userInput = context.config.initialPrompt;
    } else {
      const results = await callHandlers(context, handlers, 'readInput');
      userInput = results.find(r => r !== undefined && r !== null) as string | null;
    }

    if (!userInput) {
      await callHandlers(context, handlers, 'showGoodbye');
      logger.info("Session ended by user");
      break;
    }

    // Handle slash commands.
    // These are not added to transcript.
    // These are for now, just run locally.
    const commandResult = handleSlashCommand(userInput);
    if (commandResult.handled) {
      if (commandResult.response) {
        await callHandlers(context, handlers, 'handleOutput', commandResult.response);
      }
      if (commandResult.shouldExit) {
        await callHandlers(context, handlers, 'showGoodbye');
        logger.info("Session ended by exit command");
        break;
      }
      continue;
    }

    // Add user message to conversation
    const userMessage: ModelMessage = { role: "user", content: userInput };
    messages.push(userMessage);

    // Log the user message
    logSessionMessage(context.id, userMessage);

    // Get AI response (may take multiple turns)
    await callHandlers(context, handlers, 'pauseInput');

    try {
      const continueConversation = await runAiTurns(
        context,
        handlers,
        messages
      );

      if (!continueConversation) {
        break;
      }
    } finally {
      await callHandlers(context, handlers, 'resumeInput');
    }

    conversationCount++;
  }
}


export { startChat };
