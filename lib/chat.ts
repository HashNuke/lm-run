import { generateText, streamText, type ModelMessage, type CoreMessage } from "ai";
import { ProviderFactory, type ProviderConfig } from "./providers";
import { validateModel } from "./models";
import { initializeTools, toolRegistry, executeTool, setToolPermissions, getToolSchemas } from "./tools/index.js";
import { SessionFactory, type SessionHandlers } from "./session";
import type { SessionType } from "./handlers/types";

export type { SessionType } from "./handlers/types";

export interface ChatConfig extends ProviderConfig {
  yolo?: boolean;
  allowTools?: string[];
  denyTools?: string[];
  systemPrompt?: string;
}

async function setup(config: ChatConfig, quiet: boolean = false) {
  // Initialize tools
  initializeTools();
  
  // Set tool permissions
  setToolPermissions({
    yolo: config.yolo,
    allow: config.allowTools,
    deny: config.denyTools,
  });
  
  if (!quiet) {
    const toolStats = toolRegistry.getStats();
    console.log(`Tools available: ${toolStats.total} (${config.yolo ? 'all allowed' : `${toolStats.allowed} allowed`})`);
    
    if (config.yolo) {
      console.log("🚀 YOLO mode enabled - all tools are allowed!");
      console.log("✅ Function calling is enabled for the model.\n");
    } else if (toolStats.allowed > 0) {
      console.log(`✅ Tools enabled: ${config.allowTools?.join(', ') || 'none'}`);
      console.log("✅ Function calling is enabled for the model.\n");
    } else {
      console.log("⚠️  No tools are currently allowed\n");
    }
  }
  
  // Validate model against models.dev API
  await validateModel(config.provider, config.model);
  
  // Create the provider
  let model;
  try {
    model = await ProviderFactory.createProvider(config);
  } catch (error: any) {
    console.error(`Failed to initialize provider: ${error.message}`);
    process.exit(1);
  }

  return model;
}

async function executeTurn(model: any, messages: ModelMessage[], config: ChatConfig, quiet: boolean = false): Promise<ModelMessage[]> {
  const hasAllowedTools = toolRegistry.isYoloMode() || toolRegistry.getStats().allowed > 0;
    
  const generateConfig: any = {
    model,
    messages,
    maxToolRoundtrips: 5, // Allow multiple tool rounds automatically
  };

  if (hasAllowedTools) {
    generateConfig.tools = toolRegistry.getAISDKToolSchemas();
  }
  
  if (!quiet) {
    console.log("🎃 Processing...");
  }
    
  const result = await generateText(generateConfig);
  
  // Display tool calls and results from the step content
  if (result.steps && result.steps.length > 0) {
    for (const step of result.steps) {
      if (step.content) {
        for (const content of step.content) {
          if (content.type === 'tool-call') {
            if (!quiet) {
              console.log(`\n🔧 Tool Call: ${content.toolName}`);
              console.log('📥 Input:', JSON.stringify(content.input, null, 2));
            }
          } else if (content.type === 'tool-result') {
            if (!quiet) {
              const output = typeof content.output === 'string' 
                ? content.output.substring(0, 200) + (content.output.length > 200 ? '...' : '')
                : JSON.stringify(content.output, null, 2);
              console.log('📤 Output:', output);
              console.log('✅ Tool completed\n');
            }
          }
        }
      }
    }
  }
  
  // If we have tool results but no final text, the model stopped prematurely
  // Let's continue the conversation to get the final response
  let finalText = result.text;
  if (!finalText && result.finishReason === 'tool-calls' && result.steps && result.steps.length > 0) {
    if (!quiet) {
      console.log("🔄 Model stopped after tool calls, continuing conversation...");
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
    if (!quiet) {
      console.log(`🔄 Continued conversation after tool call`);
      console.log(`📝 Final response: ${finalText}`);
    }
  }
  
  // Log final output info
  const outputInfo = {
    model: config.model,
    provider: config.provider,
    message: finalText,
    finishReason: result.finishReason,
    usage: result.usage,
    toolCalls: result.steps ? result.steps.reduce((acc, step) => acc + (step.content?.filter(c => c.type === 'tool-call').length || 0), 0) : 0
  };
  if (!quiet) {
    console.log("\nOUTPUT:", JSON.stringify(outputInfo, null, 2));
    console.log();
  }
  
  // Convert result to ModelMessage format for conversation history
  const responseMessages: ModelMessage[] = [];
  
  // Add assistant message with tool calls and final response from step content
  if (result.steps && result.steps.length > 0) {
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
export async function runSession(
  sessionType: SessionType,
  config: ChatConfig,
  initialPrompt?: string
): Promise<void> {
  const { inputHandler, outputHandler } = SessionFactory.createSession(sessionType);
  const quiet = sessionType === 'stream'; // Quiet mode for stream
  
  try {
    const model = await setup(config, quiet);
    const messages: CoreMessage[] = [
      {
        role: "system",
        content: config.systemPrompt || "You are a helpful AI assistant that can use tools to help with various tasks. Be concise and helpful."
      }
    ];

    // Handle initial prompt for 'run' mode
    if (sessionType === 'run' && initialPrompt) {
      messages.push({ 
        role: "user", 
        content: initialPrompt
      });

      const inputPayload = {
        model: config.model,
        provider: config.provider,
        messages: messages
      };
      console.log("\nINPUT:", JSON.stringify(inputPayload, null, 2));
      
      process.stdout.write("\n");
      
      // Execute single turn
      const responseMessages = await executeTurn(model, messages, config, quiet);
      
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
    if (sessionType === 'chat') {
      console.log(`Interactive chat mode with ${config.provider}/${config.model}.`);
      console.log("Type 'exit', '/exit', or Ctrl+C to quit.\n");
    }

    while (true) {
      const input = await inputHandler.readInput();
      
      if (input === null) {
        if (sessionType === 'chat') {
          console.log("Goodbye!");
        }
        break;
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
        
        if (sessionType === 'stream') {
          // For stream mode, output the input as JSON too
          outputHandler.publishOutput({
            type: 'input',
            content: input,
            timestamp: new Date().toISOString()
          });
        } else {
          console.log("\nINPUT:", JSON.stringify(inputPayload, null, 2));
        }
        
        if (sessionType !== 'stream') {
          process.stdout.write("\n");
        }
        
        // Execute turn
        const responseMessages = await executeTurn(model, messages, config, quiet);
        
        // Add response to conversation and output
        if (responseMessages && responseMessages.length > 0) {
          messages.push(...responseMessages);
          
          const lastMessage = responseMessages[responseMessages.length - 1];
          if (lastMessage.role === 'assistant') {
            outputHandler.publishOutput(lastMessage.content);
          }
        }
        
      } catch (error: any) {
        if (sessionType === 'stream') {
          outputHandler.publishOutput({
            type: 'error',
            error: error.message,
            timestamp: new Date().toISOString()
          });
        } else {
          console.error(`\nError generating response: ${error.message}\n`);
        }
        messages.pop(); // Remove the failed message
      }
    }

  } finally {
    outputHandler.close();
    inputHandler.close();
  }
}

