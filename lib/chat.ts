import * as readline from "readline/promises";
import { generateText, streamText, type ModelMessage, type CoreMessage } from "ai";
import { ProviderFactory, type ProviderConfig } from "./providers";
import { validateModel } from "./models";
import { initializeTools, toolRegistry, executeTool, setToolPermissions, getToolSchemas } from "./tools/index.js";

export interface ChatConfig extends ProviderConfig {
  yolo?: boolean;
  allowTools?: string[];
  denyTools?: string[];
  systemPrompt?: string;
}

async function setup(config: ChatConfig) {
	// Initialize tools
	initializeTools();
	
	// Set tool permissions
	setToolPermissions({
	  yolo: config.yolo,
	  allow: config.allowTools,
	  deny: config.denyTools,
	});
  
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

	return model
}

async function executeTurn(model: any, messages: ModelMessage[], config: ChatConfig): Promise<ModelMessage[]> {
	const hasAllowedTools = toolRegistry.isYoloMode() || toolRegistry.getStats().allowed > 0;
		
	const generateConfig: any = {
		model,
		messages,
		maxToolRoundtrips: 5, // Allow multiple tool rounds automatically
	};

	if (hasAllowedTools) {
		generateConfig.tools = toolRegistry.getAISDKToolSchemas();
	}
	
	console.log("🎃 Processing...");
		
	const result = await generateText(generateConfig);
	
	// Display tool calls and results from the step content
	if (result.steps && result.steps.length > 0) {
		for (const step of result.steps) {
			if (step.content) {
				for (const content of step.content) {
					if (content.type === 'tool-call') {
						console.log(`\n🔧 Tool Call: ${content.toolName}`);
						console.log('📥 Input:', JSON.stringify(content.input, null, 2));
					} else if (content.type === 'tool-result') {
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
	
	// If we have tool results but no final text, the model stopped prematurely
	// Let's continue the conversation to get the final response
	let finalText = result.text;
	if (!finalText && result.finishReason === 'tool-calls' && result.steps && result.steps.length > 0) {
		console.log("🔄 Model stopped after tool calls, continuing conversation...");
		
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
		console.log(`🔄 Continued conversation after tool call`);
		console.log(`📝 Final response: ${finalText}`);
	}
	
	// Display the final text response
	if (finalText) {
		console.log(`\n${finalText}`);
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
	console.log("\nOUTPUT:", JSON.stringify(outputInfo, null, 2));
	console.log();
	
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

export async function runNonInteractive(config: ChatConfig, prompt: string) {
	const model = await setup(config)
	const messages: ModelMessage[] = [
		{
		  role: "system",
		  content: config.systemPrompt || "You are a helpful AI assistant that can use tools to help with various tasks. Be concise and helpful."
		}
	];

	messages.push({ 
		role: "user", 
		content: prompt.trim()
	});

	try {
		const inputPayload = {
		  model: config.model,
		  provider: config.provider,
		  messages: messages
		};
		console.log("\nINPUT:", JSON.stringify(inputPayload, null, 2));
		
		process.stdout.write("\n");
		
		// Execute single turn - AI SDK handles tool rounds automatically
		const responseMessages = await executeTurn(model, messages, config);
		
		// Add all response messages to conversation
		if (responseMessages && responseMessages.length > 0) {
			messages.push(...responseMessages);
		}
		
	  } catch (error: any) {
		console.error(`\nError generating response: ${error.message}\n`);
		messages.pop();
	  }
}

export async function runInteractiveChat(config: ChatConfig) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log(`Interactive chat mode with ${config.provider}/${config.model}.`);
  console.log("Type 'exit', '/exit', or Ctrl+C to quit.\n");

  const model = await setup(config)

  const messages: CoreMessage[] = [
    {
      role: "system",
      content: config.systemPrompt || "You are a helpful AI assistant that can use tools to help with various tasks. Be concise and helpful."
    }
  ];

  while (true) {
    try {
      const input = await rl.question("🔥 ");
      
      if (input.toLowerCase() === "exit" || input === "/exit") {
        console.log("Goodbye!");
        rl.close();
        break;
      }

      if (!input.trim()) {
        continue;
      }

      messages.push({ 
		role: "user", 
		content: input.trim()
	  });

      try {
        const inputPayload = {
          model: config.model,
          provider: config.provider,
          messages: messages
        };
        console.log("\nINPUT:", JSON.stringify(inputPayload, null, 2));
        
		process.stdout.write("\n");
		
		// Execute single turn - AI SDK handles tool rounds automatically
		const responseMessages = await executeTurn(model, messages, config);
		
		// Add all response messages to conversation
		if (responseMessages && responseMessages.length > 0) {
			messages.push(...responseMessages);
		}
		
      } catch (error: any) {
        console.error(`\nError generating response: ${error.message}\n`);
        messages.pop();
      }
    } catch (error) {
      console.log("\nGoodbye!");
      rl.close();
      break;
    }
  }
}
