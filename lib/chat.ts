import * as readline from "readline/promises";
import { generateText, streamText } from "ai";
import { ProviderFactory, type ProviderConfig } from "./providers";
import { validateModel } from "./models";

export async function runInteractiveChat(config: ProviderConfig) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log(`Interactive chat mode with ${config.provider}/${config.model}.`);
  console.log("Type 'exit', '/exit', or Ctrl+C to quit.\n");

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
        const { textStream, usage, finishReason, response } = await streamText({
          model,
          messages,
        });

        let assistantMessage = "";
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