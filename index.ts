#!/usr/bin/env bun

import { parseArgs } from "util";
import { runSession } from "./src/session/run";
import type { SessionConfig } from "./src/types";
import { ProviderFactory } from "./src/providers";
import { getAvailableProviders, getModelsForProvider } from "./src/models";
import { logger } from "./src/logger";

async function main() {
  // Parse arguments with new option-based structure
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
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
      chat: {
        type: "boolean",
        default: false,
      },
      run: {
        type: "boolean", 
        default: false,
      },
      stream: {
        type: "boolean",
        default: false,
      },
      help: {
        type: "boolean",
        short: "h",
        default: false,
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
  
  // Extract mode options
  const chatMode = values.chat as boolean;
  const runMode = values.run as boolean;
  const streamMode = values.stream as boolean;
  const helpFlag = values.help as boolean;
  
  // Show help if requested
  if (helpFlag) {
    showHelp();
    process.exit(0);
  }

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

  // Create session configuration
  const createSessionConfig = (sessionType: 'run' | 'stream' | 'chat', initialPrompt?: string): SessionConfig => ({
    sessionType,
    provider,
    model,
    yolo,
    allowedTools: allowTools,
    denyedTools: denyTools,
    systemPrompt,
    initialPrompt,
  });

  // Determine mode - check for conflicts and set default
  const modeCount = [chatMode, runMode, streamMode].filter(Boolean).length;
  
  if (modeCount > 1) {
    console.error("Error: Only one mode option can be specified (--chat, --run, or --stream)");
    process.exit(1);
  }
  
  // Default to chat mode if no mode is specified
  let sessionType: 'chat' | 'run' | 'stream';
  if (runMode) {
    sessionType = 'run';
  } else if (streamMode) {
    sessionType = 'stream';
  } else {
    sessionType = 'chat'; // Default mode
  }
  
  // Route based on mode
  try {
    if (sessionType === 'chat') {
      const config = createSessionConfig('chat');
      await runSession(config);
    } else if (sessionType === 'run') {
      const prompt = promptFlag || positionals.join(' ');
      if (!prompt) {
        console.error("Error: --run mode requires a prompt");
        console.error("Usage: llm-run --run -p \"prompt\" or llm-run --run <prompt>");
        showHelp();
        process.exit(1);
      }
      const config = createSessionConfig('run', prompt);
      await runSession(config);
    } else if (sessionType === 'stream') {
      const config = createSessionConfig('stream');
      await runSession(config);
    }
  } catch (error: any) {
    // Handle provider initialization errors here since they happen before session starts
    logger.error('Session failed to start', { error: error.message });
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

function showHelp() {
  console.log("Usage: llm-run [options]");
  console.log("\nMode Options (default: --chat):");
  console.log("  --chat                Interactive chat mode (default)");
  console.log("  --run                 Run a single prompt and exit");
  console.log("  --stream              Stream mode for JSON I/O");
  console.log("\nGeneral Options:");
  console.log("  -p \"prompt\"           Prompt (required for --run mode)");
  console.log("  --provider <provider> AI provider (default: google)");
  console.log("  --model <model>       Model to use (default: gemini-2.0-flash-exp)");
  console.log("  --yolo                Enable all tools (YOLO mode)");
  console.log("  --allow <tools>       Comma-separated list of allowed tools");
  console.log("  --deny <tools>        Comma-separated list of denied tools");
  console.log("  --system-prompt <prompt> Custom system prompt for the AI");
  console.log("  -h, --help            Show this help message");
  console.log("\nExamples:");
  console.log("  llm-run                        # Interactive chat (default)");
  console.log("  llm-run --chat                 # Interactive chat (explicit)");
  console.log("  llm-run --run -p \"What is 2+2?\" # Run single prompt");
  console.log("  llm-run --run \"List files\" --yolo # Run with all tools enabled");
  console.log("  llm-run --stream               # Stream mode for JSON I/O");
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
