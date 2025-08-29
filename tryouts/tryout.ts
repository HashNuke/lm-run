import { generateText, streamText, type ModelMessage } from "ai";
import { z } from "zod";
import { promises as fs } from "fs";
import path from "path";
import { initializeModelsByMode, getModelsByMode } from "./src/models-by-mode";
import type { ModelsConfig } from "./src/types";

import { Read } from './src/tools/read'
import { Grep } from './src/tools/grep'
import { Glob } from './src/tools/glob'


// Simple tools for file operations
const tools = {
  read: Read,
  grep: Grep,
  glob: Glob
};

let messages: ModelMessage[] = [
  { role: "system", content: "You are a helpful assistant that can help find and analyze files." },
];

async function sendMessageWithTools(userInput: string, mode: 'lite' | 'work' | 'think' = 'work') {
  console.log(`\n🧑 User: ${userInput}`);

  // Add user message
  messages.push({ role: "user", content: userInput });

  // Use models-by-mode with groq provider and openai/gpt-oss-20b model
  const modelsByMode = getModelsByMode();
  const model = modelsByMode.languageModel(mode);

  let maxTurns = 20;
  let turnCount = 0;

  let outputJson = false;

  while (turnCount < maxTurns) {
    turnCount++;
    console.log(`\n--- Turn ${turnCount} ---`);

    try {
      const result = streamText({
        model,
        messages,
        tools,

        onStepFinish: (args) => {
          console.log("📣 Turn over");
        }
      });

      console.log("🔍 Result object keys:", Object.keys(result));
      console.log("🔍 textStream available:", !!result.textStream);

      // Consume the text stream and collect the full text
      const textStream = result.textStream;
      let fullText = '';
      
      if (textStream) {
        console.log("🌊 Starting stream...");
        for await (const textPart of textStream) {
          process.stdout.write(`\x1b[97m${textPart}\x1b[0m`); // White streaming text
          fullText += textPart;
        }
        console.log("\n🏁 Stream complete");
      } else {
        console.log("❌ No textStream available");
      }

      // Access the promised properties directly from the result object
      const [toolCalls, toolResults, response, finalText] = await Promise.all([
        result.toolCalls,
        result.toolResults, 
        result.response,
        result.text
      ]);

      console.log(`🤖 Assistant: ${finalText || "(no text, using tools)"}`);

      // Log any tool calls that were made
      if (toolCalls && toolCalls.length > 0) {
        for (const toolCall of toolCalls) {
          console.log(`🔧 Tool call: ${toolCall.toolName} ${JSON.stringify(toolCall.input)}`);
        }
      }

      // Log any tool results if they exist
      if (toolResults && toolResults.length > 0) {
        for (const toolResult of toolResults) {
          console.log(`✅ Tool result: ${JSON.stringify(toolResult).substring(0, 100)}...`);
        }
      }

      // // The key insight: Append response messages to maintain conversation flow
      // // This includes assistant messages with tool calls AND tool result messages
      // console.log("Available result properties:", Object.keys(result));

      messages.push(...response.messages);

      // console.log(JSON.stringify(messages, null, 2))

      // If there's a final text response and no more tool calls, we're done
      if (finalText && (!toolCalls || toolCalls.length === 0)) {
        console.log(`\n✨ Final response: ${finalText}`);
        break;
      }

      // // If we hit the tool roundtrip limit, continue in next turn
      if (!finalText && (!toolCalls || toolCalls.length === 0)) {
        console.log("⚠️ No progress made, ending conversation");
        break;
      }

    } catch (error) {
      console.error(`❌ Error in turn ${turnCount}:`, error);
      break;
    }
  }

  if (turnCount >= maxTurns) {
    console.log(`⚠️ Reached maximum turns (${maxTurns}), ending conversation`);
  }

  console.log(`\n📊 Total conversation turns: ${turnCount}`);
  console.log(`📋 Total messages in history: ${messages.length}`);
}

// Example usage
async function main() {
  try {
    // Initialize models-by-mode with groq provider and openai/gpt-oss-20b for all modes
    // const modelsConfig: ModelsConfig = {
    //   lite: { provider: "groq", model: "openai/gpt-oss-20b" },
    //   work: { provider: "groq", model: "openai/gpt-oss-20b" },
    //   think: { provider: "groq", model: "openai/gpt-oss-20b" }
    // };

    // let model = "moonshotai/kimi-k2-instruct"
    // let provider = "google"

    // let model = "gemini-2.5-flash"
    // let provider = "google"

    let model = "openai/gpt-oss-20b"
    let provider = "groq"

    // let model = "Qwen/Qwen3-Coder-30B-A3B-Instruct"
    // let provider = "deepinfra"

    let providerInfo = {
      provider: "openai-compatible",
      model: "Qwen/Qwen3-Coder-30B-A3B-Instruct",
      config: {
        name: "chutes",
        baseURL: "https://llm.chutes.ai/v1",
        apiKey: process.env.CHUTES_API_KEY
      }
    }
    const modelsConfig: ModelsConfig = {
      lite: providerInfo,
      work: providerInfo,
      think: providerInfo
    };

    // let model = "claude-3-5-haiku-latest"
    // let provider = "anthropic"
    // let modelsConfig: ModelsConfig = {
    //   lite: {provider, model},
    //   work: {provider, model},
    //   think: {provider, model}
    // }

    await initializeModelsByMode(modelsConfig);
    console.log(`✅ Models-by-mode initialized with openai-compatible provider for lite mode`);

    await sendMessageWithTools("Find markdown files in my project and tell me if we have a todo list in any of these files");
  } catch (error) {
    console.error("Main error:", error);
  }
}

// Only run if this script is executed directly
if (import.meta.main) {
  main();
}
