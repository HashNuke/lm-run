import type { CoreMessage } from "ai";
import { SessionFactory } from "./session";
import { logger } from "./logger";
import { setup } from "./setup";
import { executeTurn } from "./turn";
import type { SessionConfig } from "./types";
import { 
  initializeTranscriptSession, 
  recordTranscriptInput, 
  recordTranscriptOutput, 
  recordTranscriptError 
} from "./transcript";
import { handleSlashCommand } from "./slash-commands";
import { displayChatIntro } from "./utils";
import { getModelForMode } from "./model-utils";

/**
 * Run a session with the appropriate handlers based on session type
 */
export async function runSession(config: SessionConfig): Promise<void> {
  const { inputHandler, outputHandler } = SessionFactory.createSession(config.sessionType);
  
  try {
    const model = await setup(config, outputHandler);
    
    // Initialize transcript session
    await initializeTranscriptSession(config);
    const messages: CoreMessage[] = [
      {
        role: "system",
        content: config.systemPrompt || "You are a helpful AI assistant that can use tools to help with various tasks. Be concise and helpful."
      }
    ];

    // Handle initial prompt for 'run' mode
    if (config.sessionType === 'run' && config.initialPrompt) {
      messages.push({ 
        role: "user", 
        content: config.initialPrompt
      });

      const workModel = getModelForMode(config.models, 'work');
      const inputPayload = {
        model: workModel.model,
        provider: workModel.provider,
        messages: messages
      };
      
      logger.info('Executing run command', inputPayload);
      
      if (config.sessionType !== 'stream') {
        outputHandler.publishOutput("\nINPUT: " + JSON.stringify(inputPayload, null, 2));
        outputHandler.publishOutput("");
      }
      
      // Execute single turn
      const responseMessages = await executeTurn(model, messages, config, outputHandler);
      
      // Output the final response
      if (responseMessages && responseMessages.length > 0) {
        const lastMessage = responseMessages[responseMessages.length - 1];
        if (lastMessage.role === 'assistant') {
          outputHandler.publishOutput(lastMessage.content);
        }
      }
      
      outputHandler.close();
      inputHandler.close();
      return;
    }

    // For chat and stream modes, use the loop
    if (config.sessionType === 'chat') {
      const workModel = getModelForMode(config.models, 'work');
      logger.info('Starting interactive chat', { provider: workModel.provider, model: workModel.model });
      displayChatIntro(config, outputHandler);
    }

    while (true) {
      const input = await inputHandler.readInput();
      
      if (input === null) {
        if (config.sessionType === 'chat') {
          outputHandler.publishOutput("Goodbye!");
        }
        logger.info('Session ended by user');
        break;
      }

      // Handle slash commands only for chat mode (not stream)
      if (config.sessionType === 'chat') {
        const commandResult = handleSlashCommand(input);
        
        if (commandResult.handled) {
          if (commandResult.response) {
            outputHandler.publishOutput(commandResult.response);
          }
          
          if (commandResult.shouldExit) {
            break;
          }
          
          // Don't add to transcript or messages, continue to next input
          continue;
        }
      }

      // Record user input in transcript
      await recordTranscriptInput(config, input);
      
      messages.push({ 
        role: "user", 
        content: input
      });

      try {
        const workModel = getModelForMode(config.models, 'work');
        const inputPayload = {
          model: workModel.model,
          provider: workModel.provider,
          messages: messages
        };
        
        logger.info('Processing user input', { inputLength: input.length });
        
        if (config.sessionType === 'stream') {
          // For stream mode, output the input as JSON too
          outputHandler.publishOutput({
            type: 'input',
            content: input,
            timestamp: new Date().toISOString()
          });
        } else {
          outputHandler.publishOutput("\nINPUT: " + JSON.stringify(inputPayload, null, 2));
          outputHandler.publishOutput("");
        }
        
        // Execute turn
        const responseMessages = await executeTurn(model, messages, config, outputHandler);
        
        // Add response to conversation and output
        if (responseMessages && responseMessages.length > 0) {
          messages.push(...responseMessages);
          
          const lastMessage = responseMessages[responseMessages.length - 1];
          if (lastMessage.role === 'assistant') {
            // Record assistant output in transcript
            await recordTranscriptOutput(config, lastMessage.content);
            outputHandler.publishOutput(lastMessage.content);
          }
        }
        
      } catch (error: any) {
        if (config.sessionType === 'stream') {
          outputHandler.publishOutput({
            type: 'error',
            error: error.message,
            timestamp: new Date().toISOString()
          });
        } else {
          outputHandler.publishOutput(`\nError generating response: ${error.message}\n`);
        }
        
        logger.error('Error generating response', { error: error.message });
        
        // Record error in transcript
        await recordTranscriptError(config, error);
        
        messages.pop(); // Remove the failed message
      }
    }

  } finally {
    outputHandler.close();
    inputHandler.close();
  }
}
