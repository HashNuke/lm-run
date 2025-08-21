#!/usr/bin/env bun

import { parseArgs } from "util";
import { runInteractiveChat, type ChatConfig } from "./lib/chat";
import { ProviderFactory } from "./lib/providers";
import { getAvailableProviders, getModelsForProvider } from "./lib/models";

async function main() {
  const { values } = parseArgs({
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
    },
    strict: false,
    allowPositionals: true,
  });

  if (values.c) {
    const provider = values.provider as string;
    const model = values.model as string;
    const yolo = values.yolo as boolean;
    const allowTools = values.allow ? (values.allow as string).split(',').map(s => s.trim()) : undefined;
    const denyTools = values.deny ? (values.deny as string).split(',').map(s => s.trim()) : undefined;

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
    };

    await runInteractiveChat(chatConfig);
  } else {
    console.error("Usage: llm-run -c [--provider <provider>] [--model <model>] [--yolo] [--allow <tools>] [--deny <tools>]");
    console.error("\nOptions:");
    console.error("  -c                    Interactive chat mode");
    console.error("  --provider <provider> AI provider (default: google)");
    console.error("  --model <model>       Model to use (default: gemini-2.0-flash-exp)");
    console.error("  --yolo                Enable all tools (YOLO mode)");
    console.error("  --allow <tools>       Comma-separated list of allowed tools");
    console.error("  --deny <tools>        Comma-separated list of denied tools");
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