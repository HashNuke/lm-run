#!/usr/bin/env bun

import { parseArgs } from "util";
import { runSession, type ChatConfig } from "./lib/run-loop";
import { ProviderFactory } from "./lib/providers";
import { getAvailableProviders, getModelsForProvider } from "./lib/models";

async function main() {
  // Extract subcommand from first positional
  const args = Bun.argv.slice(2);
  const subcommand = args[0];
  const subcommandArgs = args.slice(1);

  // Parse remaining arguments
  const { values, positionals } = parseArgs({
    args: subcommandArgs,
    options: {
      p: {
        type: "string",
        short: "p",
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
  const promptFlag = values.p as string;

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

  // Route based on subcommand
  switch (subcommand) {
    case "chat":
      await runSession('chat', chatConfig);
      break;
      
    case "run":
      const prompt = promptFlag || positionals.join(' ');
      if (!prompt) {
        console.error("Error: 'run' command requires a prompt");
        console.error("Usage: llm-run run -p \"prompt\" or llm-run run <prompt>");
        process.exit(1);
      }
      await runSession('run', chatConfig, prompt);
      break;
      
    case "stream":
      await runSession('stream', chatConfig);
      break;
      
    default:
      // If no subcommand or unknown subcommand, show help
      console.error("Usage: llm-run <command> [options]");
      console.error("\nCommands:");
      console.error("  chat                  Interactive chat mode");
      console.error("  run                   Run a single prompt and exit");
      console.error("  stream                Stream mode for JSON I/O (not yet implemented)");
      console.error("\nOptions:");
      console.error("  -p \"prompt\"           Prompt for run command");
      console.error("  --provider <provider> AI provider (default: google)");
      console.error("  --model <model>       Model to use (default: gemini-2.0-flash-exp)");
      console.error("  --yolo                Enable all tools (YOLO mode)");
      console.error("  --allow <tools>       Comma-separated list of allowed tools");
      console.error("  --deny <tools>        Comma-separated list of denied tools");
      console.error("  --system-prompt <prompt> Custom system prompt for the AI");
      console.error("\nExamples:");
      console.error("  llm-run chat");
      console.error("  llm-run run -p \"What is 2+2?\"");
      console.error("  llm-run run \"List files in current directory\" --yolo");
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
