#!/usr/bin/env bun

import { parseArgs } from "util";
import { runInteractiveChat, runNonInteractive, type ChatConfig } from "./lib/chat";
import { ProviderFactory } from "./lib/providers";
import { getAvailableProviders, getModelsForProvider } from "./lib/models";

async function main() {
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      c: {
        type: "boolean",
        short: "c",
        default: false,
      },
      provider: {
        type: "string",
        default: "google",
      },
      model: {
        type: "string",
        default: "gemini-2.0-flash-exp",
      },
      yolo: {
        type: "boolean",
        default: false,
      },
      allow: {
        type: "string",
      },
      deny: {
        type: "string",
      },
      "system-prompt": {
        type: "string",
      },
      i: {
        type: "string",
        short: "i",
      },
    },
    strict: false,
    allowPositionals: true,
  });

  const provider = values.provider as string;
  const model = values.model as string;
  const yolo = values.yolo as boolean;
  const allowTools = values.allow ? (values.allow as string).split(',').map(s => s.trim()) : undefined;
  const denyTools = values.deny ? (values.deny as string).split(',').map(s => s.trim()) : undefined;
  const systemPrompt = values["system-prompt"] as string | undefined;
  const inputFlag = values.i as string;

  // Validate provider
  const supportedProviders = ProviderFactory.getSupportedProviders();
  if (!supportedProviders.includes(provider.toLowerCase())) {
    console.error(`Error: Unsupported provider '${provider}'`);
    console.error(`Supported providers: ${supportedProviders.join(", ")}`);
    
    // Try to show available providers from models.dev
    try {
      const availableProviders = await getAvailableProviders();
      if (availableProviders.length > 0) {
        console.error(`\nProviders available in models.dev API: ${availableProviders.join(", ")}`);
      }
    } catch {}
    
    process.exit(1);
  }

  const chatConfig: ChatConfig = {
    provider,
    model,
    yolo,
    allowTools,
    denyTools,
    systemPrompt,
  };

  if (values.c) {
    await runInteractiveChat(chatConfig);
  } else if (inputFlag) {
    await runNonInteractive(chatConfig, inputFlag);
  } else if (positionals.length > 0) {
    const prompt = positionals.join(' ');
    await runNonInteractive(chatConfig, prompt);
  } else {
    console.error("Usage: llm-run [-c] [-i \"prompt\"] [--provider <provider>] [--model <model>] [--yolo] [--allow <tools>] [--deny <tools>] [--system-prompt <prompt>] [prompt]");
    console.error("\nOptions:");
    console.error("  -c                    Interactive chat mode");
    console.error("  -i \"prompt\"           Input prompt for non-interactive mode");
    console.error("  [prompt]              Prompt for non-interactive mode");
    console.error("  --provider <provider> AI provider (default: google)");
    console.error("  --model <model>       Model to use (default: gemini-2.0-flash-exp)");
    console.error("  --yolo                Enable all tools (YOLO mode)");
    console.error("  --allow <tools>       Comma-separated list of allowed tools");
    console.error("  --deny <tools>        Comma-separated list of denied tools");
    console.error("  --system-prompt <prompt> Custom system prompt for the AI");
    process.exit(1);
  }
}

// Handle Ctrl+C gracefully
process.on("SIGINT", () => {
  console.log("\nGoodbye!");
  process.exit(0);
});

main().catch((error) => {
  console.error("Error:", error);
  process.exit(1);
});
