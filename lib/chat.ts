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

async function executeTurn(model: any, messages: ModelMessage[], config: ChatConfig): Promise<void> {
	const hasAllowedTools = toolRegistry.isYoloMode() || toolRegistry.getStats().allowed > 0;
		
	const streamConfig: any = {
		model,
		messages,
		stopWhen: async ({steps}) => {
			if (steps.length > 1000); return true;
			return false;
		}
	};

	if (hasAllowedTools) {
		streamConfig.tools = toolRegistry.getAISDKToolSchemas();
	}
		
	const { fullStream, finishReason, usage } = await streamText(streamConfig);
	
	let assistantMessage = "";
	const toolCalls: any[] = [];

	process.stdout.write("🎃 ");
	for await (const chunk of fullStream) {
		if (chunk.type === 'text-delta' && typeof chunk.textDelta === 'string') {
			process.stdout.write(chunk.textDelta);
			assistantMessage += chunk.textDelta;
		} else if (chunk.type === 'tool-call') {
			toolCalls.push(chunk);
		}
	}
	process.stdout.write("\n");

	if (toolCalls.length > 0) {
		// Tools are automatically executed by the AI SDK through the tool registry
		// No need to execute them again here
		
		// Add assistant message indicating tool was executed
		messages.push({ 
			role: "assistant", 
			content: assistantMessage.trim() || "I executed the requested tool successfully."
		});
	} else if (assistantMessage.trim()) {
		// No tool calls, just add text response
		messages.push({ 
			role: "assistant", 
			content: assistantMessage.trim()
		});
	}

	const outputInfo = {
		model: config.model,
		provider: config.provider,
		message: assistantMessage,
		finishReason,
		usage
	};
	console.log("\nOUTPUT:", JSON.stringify(outputInfo, null, 2));
	console.log();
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
		await executeTurn(model, messages, config)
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

  const messages: ModelMessage[] = [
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
		await executeTurn(model, messages, config)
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
