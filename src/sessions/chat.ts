import type { ModelMessage } from "ai";
import { SessionFactory } from "../session";
import { logger, logSessionMessage } from "../logger";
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
  getSessionId,
} from "../transcript";
import { handleSlashCommand } from "../slash-commands";
import { createInitMessages } from './utils';
import { theme } from '../theme';
import { describeModelsConfig } from '../model-utils';

async function startChat(config: SessionConfig): Promise<void> {
  const transcriptPaths = await initializeTranscript(config);
  const sessionId = transcriptPaths.sessionId;

  const { inputHandler, outputHandlers } = SessionFactory.createSession(
    config.sessionType, sessionId
  );

  try {
    const setupResult = await setup(config);
    const model = setupResult.model;

    const context = {
      sessionId,
      sessionType: config.sessionType,
      transcriptPaths,
      models: describeModelsConfig(config.models),
      mcpStatus: setupResult.setupInfo.mcpStatus,
      toolConfig: setupResult.setupInfo.toolConfig,
    };

    // Initialize all handlers
    await Promise.all(
      outputHandlers.map(handler => handler.intro(context))
    );

    const messages = createInitMessages(config);

    logger.info("Starting interactive chat", {
      mode: 'work'
    });

    let turnCount = 0;

    while (true) {
      let input: string | null;
      if (turnCount === 0 && config.initialPrompt) {
        input = config.initialPrompt;
      } else {
        input = await inputHandler.readInput();
      }

      if (input === null) {
        // Call showGoodbye on UI handlers only (not LogHandler)
        for (const handler of outputHandlers) {
          if ('showGoodbye' in handler && typeof handler.showGoodbye === 'function') {
            handler.showGoodbye();
          }
        }
        logger.info("Session ended by user");
        break;
      }

      const commandResult = handleSlashCommand(input);
      if (commandResult.handled) {
        if (commandResult.response) {
          await Promise.all(
            outputHandlers.map(handler => handler.handleOutput(commandResult.response))
          );
        }
        if (commandResult.shouldExit) {
          logger.info("Session ended by exit command");
          break;
        }
        continue;
      }

      await recordTranscriptInput(config, input);
      // Add user message to conversation
      const userMessage = { role: "user", content: input } as ModelMessage;
      messages.push(userMessage);

      // Log the user message
      logSessionMessage(sessionId, 'user', userMessage);

      // Pause input during AI processing
      if ('pauseInput' in inputHandler) {
        (inputHandler as any).pauseInput();
      }

      let maxTurns = 20;
      let turnWasAborted = false;

      while (turnCount < maxTurns) {
        turnCount++;
        logger.info(`Turn ${turnCount}`, { messageCount: messages.length });

        // Create abort controller for this turn
        const abortController = new AbortController();
        let escapeDetectionEnabled = false;

        try {
          // Start turn on all handlers
          await Promise.all(
            outputHandlers.map(handler => handler.handleTurnStart())
          );

          // Enable ESC key detection AFTER turn start
          if ('enableEscapeDetection' in inputHandler) {
            (inputHandler as any).enableEscapeDetection(() => {
              // Handle interruption on UI handlers
              for (const handler of outputHandlers) {
                if ('stopSpinner' in handler && typeof handler.stopSpinner === 'function') {
                  handler.stopSpinner();
                }
                if ('handleInterruption' in handler && typeof handler.handleInterruption === 'function') {
                  handler.handleInterruption();
                } else {
                  // Fallback for handlers that don't have handleInterruption method
                  handler.handleOutput('User interrupted');
                }
              }
              abortController.abort('User pressed ESC');
            });
            escapeDetectionEnabled = true;
            logger.info('ESC key detection enabled for turn', { turn: turnCount });
          }

          const turnResult = executeTurn(config, messages, abortController.signal);

          // Let all output handlers process the turn result
          await Promise.all(
            outputHandlers.map(async (handler) => {
              if (handler.handleStreamResult) {
                await handler.handleStreamResult(turnResult);
              }
            })
          );

          const [response, finishReason, finalText] = await Promise.all([
            turnResult.response,
            turnResult.finishReason,
            turnResult.text,
          ]);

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
          // Check if it was aborted by user
          if (abortController.signal.aborted) {
            logger.info("Turn aborted by user", { turn: turnCount });
            turnWasAborted = true;
            // Don't show error, just break from inner loop
            break;
          } else {
            await Promise.all(
              outputHandlers.map(handler => handler.handleError(error))
            );
            logger.error("Error generating response", { error: error.message, turn: turnCount });
            await recordTranscriptError(config, error);
            messages.pop(); // Remove user message on error
            break;
          }
        } finally {
          // Disable ESC detection after turn completes
          if (escapeDetectionEnabled && 'disableEscapeDetection' in inputHandler) {
            (inputHandler as any).disableEscapeDetection();
          }
        }
      }

      // Show turn info if we hit max turns
      if (turnCount >= maxTurns) {
        const warningMsg = `⚠️ Reached maximum turns (${maxTurns}), ending conversation`;
        await Promise.all(
          outputHandlers.map(handler => handler.handleOutput(warningMsg))
        );
        logger.warn(`Reached maximum turns (${maxTurns}), ending conversation`);
      }

      // Resume input after AI processing completes
      if ('resumeInput' in inputHandler) {
        (inputHandler as any).resumeInput();
      }

      // If turn was aborted by ESC, handle abort cleanup
      if (turnWasAborted) {
        await Promise.all(
          outputHandlers.map(handler => {
            if ('handleAbortTurn' in handler && typeof handler.handleAbortTurn === 'function') {
              handler.handleAbortTurn();
            }
          })
        );
        turnWasAborted = false; // Reset for next iteration
      }
    }
  } finally {
    inputHandler.close();
    outputHandlers.forEach(handler => handler.close());
  }
}

export { startChat };
