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
import { createOutputHelpers } from '../io/helpers';
import { getAnsiColor, theme, applyColor } from '../theme';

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

      // Pause input during AI processing
      if ('pauseInput' in inputHandler) {
        (inputHandler as any).pauseInput();
      }

      let maxTurns = 20;

      while (turnCount < maxTurns) {
        turnCount++;
        logger.info(`Turn ${turnCount}`, { messageCount: messages.length });

        // Create abort controller for this turn
        const abortController = new AbortController();
        let escapeDetectionEnabled = false;

        try {
          output.showProcessing(config.sessionType);
          
          // Show turn start indicator for chat sessions
          if (config.sessionType === 'chat' && 'showTurnStart' in outputHandler) {
            (outputHandler as any).showTurnStart();
          }

          // Enable ESC key detection AFTER spinner is shown
          if ('enableEscapeDetection' in inputHandler) {
            (inputHandler as any).enableEscapeDetection(() => {
              // Stop the spinner and show static dots
              if ('stopSpinner' in outputHandler) {
                (outputHandler as any).stopSpinner();
                // Clear the current line and show the static dots with themed interruption message
                process.stdout.write('\r\x1b[K'); // Clear current line
                process.stdout.write('🤖 '); // Robot emoji
                applyColor.assistantLabel('Assistant:'); // Colored label
                process.stdout.write(' ∙∙∙\n'); // Static dots
                const interruptedColor = getAnsiColor(theme.userInterrupted);
                const resetColor = '\x1b[0m';
                process.stdout.write(`${interruptedColor}User interrupted${resetColor}\n`);
              }
              abortController.abort('User pressed ESC');
            });
            escapeDetectionEnabled = true;
            logger.info('ESC key detection enabled for turn', { turn: turnCount });
          }

          const turnResult = executeTurn(config, messages, abortController.signal);

          // Handle streaming FIRST if outputHandler supports it
          let streamingUsed = false;
          let finalText = '';
          if (outputHandler.streamOutput && turnResult.textStream) {
            await outputHandler.streamOutput(turnResult.textStream);
            streamingUsed = true;
            // Get final text after streaming is complete
            finalText = await turnResult.text;
          } else {
            // No streaming support, get final text directly
            finalText = await turnResult.text;
            if (finalText && finalText.trim()) {
              await outputHandler.publishOutput({ role: 'assistant', content: finalText });
            }
          }

          const [toolCalls, toolResults, response, finishReason] = await Promise.all([
            turnResult.toolCalls,
            turnResult.toolResults,
            turnResult.response,
            turnResult.finishReason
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

          // Display tool results and any non-assistant messages
          // Skip assistant messages if streaming was used to avoid duplicates
          const messagesToDisplay = streamingUsed 
            ? response.messages.filter(msg => msg.role !== 'assistant')
            : response.messages.filter(msg => msg.role === 'tool');
            
          if (messagesToDisplay.length > 0) {
            await outputHandler.publishOutput(messagesToDisplay);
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
          // Check if it was aborted by user
          if (abortController.signal.aborted) {
            logger.info("Turn aborted by user", { turn: turnCount });
            // Don't show error, just break from inner loop
            break;
          } else {
            output.showError(error);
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

      output.showTurnInfo(turnCount, maxTurns);
      if (turnCount >= maxTurns) {
        logger.warn(`Reached maximum turns (${maxTurns}), ending conversation`);
      }

      // Resume input after AI processing completes
      if ('resumeInput' in inputHandler) {
        (inputHandler as any).resumeInput();
      }
    }
  } finally {
    output.close();
    inputHandler.close();
  }
}

export { startChat };
