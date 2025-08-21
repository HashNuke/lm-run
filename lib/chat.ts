import * as readline from "readline/promises";
import { generateText, streamText, type ModelMessage } from "ai";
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
		
	const streamConfig: any = {
		model,
		messages,
		maxToolRoundtrips: 5, // Allow multiple tool rounds automatically
	};

	if (hasAllowedTools) {
		streamConfig.tools = toolRegistry.getAISDKToolSchemas();
	}
		
	const { fullStream, finishReason, usage, responseMessages } = await streamText(streamConfig);
	
	let assistantMessage = "";

	process.stdout.write("🎃 ");
	for await (const chunk of fullStream) {
		if (chunk.type === 'text-delta') {
			if (typeof chunk.text === 'string') {
				process.stdout.write(chunk.text);
				assistantMessage += chunk.text;
			}
		} else if (chunk.type === 'tool-call') {
			// Tool calls are automatically handled by AI SDK
			console.log(`\n🔧 Tool Call: ${chunk.toolName}`);
			console.log('📥 Input:', JSON.stringify(chunk.input, null, 2));
		} else if (chunk.type === 'tool-result') {
			// Tool results are automatically handled by AI SDK
			console.log('📤 Output:', typeof chunk.output === 'string' ? chunk.output.substring(0, 200) + '...' : JSON.stringify(chunk.output, null, 2));
			console.log('✅ Tool completed\n');
		}
	}
	process.stdout.write("\n");

	// Log final output info
	const outputInfo = {
		model: config.model,
		provider: config.provider,
		message: assistantMessage,
		finishReason,
		usage,
		toolCalls: responseMessages ? responseMessages.filter(m => m.role === 'assistant' && 'toolCalls' in m).length : 0
	};
	console.log("\nOUTPUT:", JSON.stringify(outputInfo, null, 2));
	console.log();
	
	// Return all response messages to add to conversation
	return responseMessages || [];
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
