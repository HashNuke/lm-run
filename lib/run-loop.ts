import { generateText, streamText, type ModelMessage, type CoreMessage } from "ai";
import { ProviderFactory, type ProviderConfig } from "./providers";
import { validateModel } from "./models";
import { initializeTools, toolRegistry, executeTool, setToolPermissions, getToolSchemas } from "./tools/index.js";
import { SessionFactory, type SessionHandlers } from "./session";
import type { SessionType } from "./handlers/types";
import { TranscriptManager, type StepData, type SessionConfig, getSessionType } from "./transcript";
import { logger } from "./logger";

export type { SessionType } from "./handlers/types";

// Re-export SessionConfig for external use
export type { SessionConfig } from "./transcript";

// Global transcript manager instance
let transcriptManager: TranscriptManager | null = null;

async function setup(config: SessionConfig, outputHandler: any) {
  // Initialize tools
  initializeTools();
  
  // Set tool permissions
  setToolPermissions({
    yolo: config.yolo,
    allow: config.allowedTools,
    deny: config.denyedTools,
  });
  
  // Log tool information (always log to file, only show to user in appropriate modes)
  const toolStats = toolRegistry.getStats();
  logger.info('Tool setup completed', {
    total: toolStats.total,
    allowed: toolStats.allowed,
    yolo: config.yolo,
    allowedTools: config.allowedTools
  });
  
  if (config.sessionType !== 'stream') {
    const toolMessage = `Tools available: ${toolStats.total} (${config.yolo ? 'all allowed' : `${toolStats.allowed} allowed`})`;
    outputHandler.publishOutput(toolMessage);
    
    if (config.yolo) {
      outputHandler.publishOutput("🚀 YOLO mode enabled - all tools are allowed!");
      outputHandler.publishOutput("✅ Function calling is enabled for the model.\n");
    } else if (toolStats.allowed > 0) {
      outputHandler.publishOutput(`✅ Tools enabled: ${config.allowedTools?.join(', ') || 'none'}`);
      outputHandler.publishOutput("✅ Function calling is enabled for the model.\n");
    } else {
      outputHandler.publishOutput("⚠️  No tools are currently allowed\n");
    }
  }
  
  // Validate model against models.dev API
  await validateModel(config.provider, config.model);
  
  // Create the provider
  let model;
  try {
    model = await ProviderFactory.createProvider(config);
    logger.info('Provider initialized successfully', { provider: config.provider, model: config.model });
  } catch (error: any) {
    logger.error('Failed to initialize provider', { error: error.message });
    throw error; // Let the caller handle the error appropriately
  }

  return model;
}

async function initializeTranscriptIfNeeded(config: SessionConfig): Promise<void> {
  if (!transcriptManager) {
    transcriptManager = new TranscriptManager();
    await transcriptManager.initializeSession(config);
  }
}

async function executeTurn(model: any, messages: ModelMessage[], config: SessionConfig, outputHandler: any): Promise<ModelMessage[]> {
  const hasAllowedTools = toolRegistry.isYoloMode() || toolRegistry.getStats().allowed > 0;
    
  const generateConfig: any = {
    model,
    messages,
    maxToolRoundtrips: 5, // Allow multiple tool rounds automatically
  };

  if (hasAllowedTools) {
    generateConfig.tools = toolRegistry.getAISDKToolSchemas();
  }
  
  logger.info('Starting turn execution', { 
    hasTools: hasAllowedTools, 
    messageCount: messages.length,
    provider: config.provider,
    model: config.model 
  });
  
  if (config.sessionType !== 'stream') {
    outputHandler.publishOutput("🎃 Processing...");
  }
    
  // Use streamText with onStepFinish to capture transcript data
  const streamConfig = {
    ...generateConfig,
    onStepFinish: async (stepResult: any) => {
      if (transcriptManager) {
        const stepData: StepData = {
          stepType: stepResult.stepType,
          finishReason: stepResult.finishReason,
          usage: stepResult.usage,
          text: stepResult.text,
          reasoning: stepResult.reasoning,
          sources: stepResult.sources,
          files: stepResult.files,
          toolCalls: stepResult.toolCalls,
          toolResults: stepResult.toolResults
        };
        
        await transcriptManager.recordStep(stepData);
      }
    }
  };

  // Use streamText with onStepFinish to capture step data, then collect full result
  const stream = await streamText(streamConfig);
  
  // Collect the full result from the stream
  const result = await stream;
  
  // Display tool calls and results from the step content
  if (result.steps && Array.isArray(result.steps) && result.steps.length > 0) {
    for (const step of result.steps) {
      if (step.content) {
        for (const content of step.content) {
          if (content.type === 'tool-call') {
            logger.info('Tool call executed', {
              toolName: content.toolName,
              input: content.input
            });
            
            if (config.sessionType !== 'stream') {
              outputHandler.publishOutput(`\n🔧 Tool Call: ${content.toolName}`);
              outputHandler.publishOutput('📥 Input: ' + JSON.stringify(content.input, null, 2));
            }
          } else if (content.type === 'tool-result') {
            const output = typeof content.output === 'string' 
              ? content.output.substring(0, 200) + (content.output.length > 200 ? '...' : '')
              : JSON.stringify(content.output, null, 2);
              
            logger.info('Tool result received', {
              toolCallId: content.toolCallId,
              outputLength: typeof content.output === 'string' ? content.output.length : 0
            });
            
            if (config.sessionType !== 'stream') {
              outputHandler.publishOutput('📤 Output: ' + output);
              outputHandler.publishOutput('✅ Tool completed\n');
            }
          }
        }
      }
    }
  }
  
  // If we have tool results but no final text, the model stopped prematurely
  // Let's continue the conversation to get the final response
  let finalText = result.text;
  if (!finalText && result.finishReason === 'tool-calls' && result.steps && Array.isArray(result.steps) && result.steps.length > 0) {
    logger.info('Model stopped after tool calls, continuing conversation');
    
    if (config.sessionType !== 'stream') {
      outputHandler.publishOutput("🔄 Model stopped after tool calls, continuing conversation...");
    }
    
    // Extract the tool output to use in our prompt
    let toolOutput = '';
    const lastStep = result.steps[result.steps.length - 1];
    if (lastStep.content) {
      const toolResults = lastStep.content.filter(c => c.type === 'tool-result');
      if (toolResults.length > 0) {
        toolOutput = typeof toolResults[0].output === 'string' 
          ? toolResults[0].output 
          : JSON.stringify(toolResults[0].output);
      }
    }
    
    // Create a simple follow-up conversation with the tool results as context
    const followUpMessages: ModelMessage[] = [
      ...messages,
      {
        role: 'assistant',
        content: `I ran the list_directory tool and got this result:\n\n${toolOutput}\n\nLet me analyze this and answer your question.`
      },
      {
        role: 'user',
        content: "Based on the directory listing you just obtained, please answer my original question."
      }
    ];
    
    // Make a follow-up call without tools to get the final response
    const followUpResult = await generateText({
      model,
      messages: followUpMessages,
      maxToolRoundtrips: 0 // No more tools, just final response
    });
    
    finalText = followUpResult.text;
    logger.info('Continued conversation after tool call', { finalTextLength: finalText?.length || 0 });
    
    if (config.sessionType !== 'stream') {
      outputHandler.publishOutput(`🔄 Continued conversation after tool call`);
      outputHandler.publishOutput(`📝 Final response: ${finalText}`);
    }
  }
  
  // Log final output info  
  const toolCallCount = result.steps && Array.isArray(result.steps) 
    ? result.steps.reduce((acc, step) => acc + (step.content?.filter(c => c.type === 'tool-call').length || 0), 0) 
    : 0;
    
  const outputInfo = {
    model: config.model,
    provider: config.provider,
    message: finalText,
    finishReason: result.finishReason,
    usage: result.usage,
    toolCalls: toolCallCount
  };
  
  logger.info('Turn execution completed', outputInfo);
  
  if (config.sessionType !== 'stream') {
    outputHandler.publishOutput("\nOUTPUT: " + JSON.stringify(outputInfo, null, 2));
    outputHandler.publishOutput("");
  }
  
  // Convert result to ModelMessage format for conversation history
  const responseMessages: ModelMessage[] = [];
  
  // Add assistant message with tool calls and final response from step content
  if (result.steps && Array.isArray(result.steps) && result.steps.length > 0) {
    for (const step of result.steps) {
      if (step.content) {
        const toolCalls = step.content.filter(c => c.type === 'tool-call');
        const toolResults = step.content.filter(c => c.type === 'tool-result');
        
        if (toolCalls.length > 0) {
          responseMessages.push({
            role: 'assistant',
            content: toolCalls.map(tc => ({
              type: 'tool-call',
              toolCallId: tc.toolCallId,
              toolName: tc.toolName,
              args: tc.input
            }))
          });
        }
        
        if (toolResults.length > 0) {
          for (const toolResult of toolResults) {
            responseMessages.push({
              role: 'tool',
              content: [{ type: 'tool-result', toolCallId: toolResult.toolCallId, result: toolResult.output }]
            });
          }
        }
      }
    }
  }
  
  // Add final assistant response
  if (finalText) {
    responseMessages.push({
      role: 'assistant',
      content: finalText
    });
  }
  
  return responseMessages;
}

/**
 * Run a session with the appropriate handlers based on session type
 */
export async function runSession(config: SessionConfig): Promise<void> {
  const { inputHandler, outputHandler } = SessionFactory.createSession(config.sessionType);
  
  try {
    const model = await setup(config, outputHandler);
    
    // Initialize transcript manager
    await initializeTranscriptIfNeeded(config);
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

      const inputPayload = {
        model: config.model,
        provider: config.provider,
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
      logger.info('Starting interactive chat', { provider: config.provider, model: config.model });
      outputHandler.publishOutput(`Interactive chat mode with ${config.provider}/${config.model}.`);
      outputHandler.publishOutput("Type 'exit', '/exit', or Ctrl+C to quit.\n");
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

      // Record user input in transcript
      if (transcriptManager) {
        await transcriptManager.recordInput(input);
      }
      
      messages.push({ 
        role: "user", 
        content: input
      });

      try {
        const inputPayload = {
          model: config.model,
          provider: config.provider,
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
            if (transcriptManager) {
              await transcriptManager.recordOutput(lastMessage.content);
            }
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
        if (transcriptManager) {
          await transcriptManager.recordError(error);
        }
        
        messages.pop(); // Remove the failed message
      }
    }

  } finally {
    outputHandler.close();
    inputHandler.close();
  }
}

