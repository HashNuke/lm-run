import * as readline from "readline/promises";
import { generateText, streamText } from "ai";
import { ProviderFactory, type ProviderConfig } from "./providers";
import { validateModel } from "./models";
import { initializeTools, toolRegistry, executeTool, setToolPermissions, getToolSchemas } from "./tools/index.js";

export interface ChatConfig extends ProviderConfig {
  yolo?: boolean;
  allowTools?: string[];
  denyTools?: string[];
}

export async function runInteractiveChat(config: ChatConfig) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log(`Interactive chat mode with ${config.provider}/${config.model}.`);
  console.log("Type 'exit', '/exit', or Ctrl+C to quit.\n");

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
    rl.close();
    process.exit(1);
  }

  const messages: Array<{ role: "user" | "assistant"; content: string }> = [];

  while (true) {
    try {
      const input = await rl.question("🔥 ");
      
      // Check for exit commands
      if (input.toLowerCase() === "exit" || input === "/exit") {
        console.log("Goodbye!");
        rl.close();
        break;
      }

      // Add user message to history
      messages.push({ role: "user", content: input });

      try {
        // Display INPUT debug info
        const inputPayload = {
          model: config.model,
          provider: config.provider,
          messages: messages
        };
        console.log("\nINPUT:", JSON.stringify(inputPayload, null, 2));
        
        // Generate response from LLM
        process.stdout.write("\n");
        const hasAllowedTools = toolRegistry.isYoloMode() || toolRegistry.getStats().allowed > 0;
        
        const streamConfig: any = {
          model,
          messages,
        };

        // Enable tool calling if tools are allowed
        if (hasAllowedTools) {
          const toolSchemas = toolRegistry.getAISDKToolSchemas();
          streamConfig.tools = toolSchemas;
        }
          
        const { textStream, usage, finishReason, response, toolCalls, toolResults } = await streamText(streamConfig);

        let assistantMessage = "";
        
        // Log tool calls and results if any
        if (toolCalls && toolCalls.length > 0) {
          console.log(`\n🔧 Model requested ${toolCalls.length} tool call(s):`);
          toolCalls.forEach((call, index) => {
            console.log(`${index + 1}. ${call.toolName} with args:`, JSON.stringify(call.args, null, 2));
          });
        }
        
        if (toolResults && toolResults.length > 0) {
          console.log(`\n📤 Tool results received: ${toolResults.length}`);
          toolResults.forEach((result, index) => {
            console.log(`${index + 1}. Result:`, typeof result.result === 'string' 
              ? result.result.substring(0, 100) + (result.result.length > 100 ? '...' : '')
              : result.result);
          });
        }
        process.stdout.write("🎃 ");
        for await (const chunk of textStream) {
          process.stdout.write(chunk);
          assistantMessage += chunk;
        }
        process.stdout.write("\n");
        
        // Display OUTPUT debug info after streaming completes
        const outputInfo = {
          model: config.model,
          provider: config.provider,
          message: assistantMessage,
          finishReason: await finishReason,
          usage: await usage
        };
        console.log("\nOUTPUT:", JSON.stringify(outputInfo, null, 2));
        console.log();

        // Add assistant response to history
        messages.push({ role: "assistant", content: assistantMessage });
      } catch (error: any) {
        console.error(`\nError generating response: ${error.message}\n`);
        // Remove the user message if we failed to get a response
        messages.pop();
      }
    } catch (error) {
      // Handle Ctrl+C
      console.log("\nGoodbye!");
      rl.close();
      break;
    }
  }
}