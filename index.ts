#!/usr/bin/env bun

import { parseArgs } from "util";
import { runSession } from "./src/run";
import type { SessionConfig } from "./src/types";
import { logger } from "./src/logger";
import { createModelsConfig } from "./src/model-utils";
import { getFormattedProvidersList } from "./src/models-dev";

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
      "model-config": {
        type: "string",
        description: "JSON string for multi-model configuration"
      },
      "provider-config": {
        type: "string",
        description: "JSON string for provider configuration"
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
      "mcp-config": {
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
      "list-providers": {
        type: "boolean",
        default: false,
      },
    },
    strict: false,
    allowPositionals: true,
  });

  const provider = values.provider as string;
  const model = values.model as string;
  const modelConfigJson = values["model-config"] as string | undefined;
  const yolo = values.yolo as boolean;
  const allowTools = values.allow ? (values.allow as string).split(',').map(s => s.trim()) : undefined;
  const denyTools = values.deny ? (values.deny as string).split(',').map(s => s.trim()) : undefined;
  const systemPrompt = values["system-prompt"] as string | undefined;
  const mcpConfig = values["mcp-config"] as string | undefined;
  const providerConfig = values["provider-config"] as string | undefined;
  const promptFlag = values.p as string;
  
  // Extract mode options
  const chatMode = values.chat as boolean;
  const runMode = values.run as boolean;
  const streamMode = values.stream as boolean;
  const helpFlag = values.help as boolean;
  const listProvidersFlag = values["list-providers"] as boolean;
  
  // Show help if requested
  if (helpFlag) {
    showHelp();
    process.exit(0);
  }

  // Show providers list if requested
  if (listProvidersFlag) {
    try {
      const providersList = await getFormattedProvidersList();
      console.log(providersList);
      process.exit(0);
    } catch (error: any) {
      console.error('Error: Failed to fetch providers list');
      console.error(error.message);
      process.exit(1);
    }
  }

  // Provider validation is now handled by the dynamic loading system

  // Create models configuration
  let models;
  if (modelConfigJson) {
    try {
      // Parse the JSON configuration
      const parsedConfig = JSON.parse(modelConfigJson);
      
      // Validate the structure - either single model or multi-mode
      const isSingleModel = typeof parsedConfig === 'object' && 
                           'provider' in parsedConfig && 
                           'model' in parsedConfig &&
                           !('lite' in parsedConfig || 'work' in parsedConfig || 'think' in parsedConfig);
      
      const isMultiMode = typeof parsedConfig === 'object' &&
                         'lite' in parsedConfig && 
                         'work' in parsedConfig && 
                         'think' in parsedConfig &&
                         parsedConfig.lite?.provider && parsedConfig.lite?.model &&
                         parsedConfig.work?.provider && parsedConfig.work?.model &&
                         parsedConfig.think?.provider && parsedConfig.think?.model;
      
      if (isSingleModel || isMultiMode) {
        models = parsedConfig;
      } else {
        console.error("Error: Invalid model-config JSON structure");
        console.error("\nExpected single model format:");
        console.error('  {"provider":"google","model":"gemini-2.0-flash"}');
        console.error("\nOr multi-mode format:");
        console.error('  {"lite":{"provider":"google","model":"gemini-2.0-flash"},');
        console.error('   "work":{"provider":"google","model":"gemini-2.0-flash-exp"},');
        console.error('   "think":{"provider":"google","model":"gemini-2.0-flash-thinking-exp"}}');
        process.exit(1);
      }
    } catch (error: any) {
      console.error("Error: Invalid JSON in --model-config:", error.message);
      process.exit(1);
    }
  } else {
    // Use simple provider/model for all modes
    models = createModelsConfig(provider, model);
  }

  // Create session configuration
  const createSessionConfig = (sessionType: 'run' | 'stream' | 'chat', initialPrompt?: string): SessionConfig => ({
    sessionType,
    models,
    // Keep legacy fields for backwards compatibility
    provider,
    model,
    providerConfig,
    yolo,
    allowedTools: allowTools,
    denyedTools: denyTools,
    systemPrompt,
    mcpConfig,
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
  console.log("  --model-config <json> JSON config for multi-model setup (see examples)");
  console.log("\nTool Options:");
  console.log("  --yolo                Enable all tools (YOLO mode)");
  console.log("  --allow <tools>       Comma-separated list of allowed tools");
  console.log("  --deny <tools>        Comma-separated list of denied tools");
  console.log("\nOther Options:");
  console.log("  --system-prompt <prompt> Custom system prompt for the AI");
  console.log("  --mcp-config <path>   Path to MCP server configuration file");
  console.log("  --provider-config <json> JSON configuration for providers");
  console.log("  --list-providers      List all available AI providers");
  console.log("  -h, --help            Show this help message");
  console.log("\nExamples:");
  console.log("  llm-run                        # Interactive chat (default)");
  console.log("  llm-run --chat                 # Interactive chat (explicit)");
  console.log("  llm-run --run -p \"What is 2+2?\" # Run single prompt");
  console.log("  llm-run --run \"List files\" --yolo # Run with all tools enabled");
  console.log("  llm-run --stream               # Stream mode for JSON I/O");
  console.log("\nModel Configuration Examples:");
  console.log("  # Single model via JSON (same as --provider/--model):");
  console.log("  llm-run --model-config '{\"provider\":\"google\",\"model\":\"gemini-2.5-flash\"}'");
  console.log("");
  console.log("  # Different models for different tasks (lite/work/think modes):");
  console.log("  llm-run --model-config '{\"lite\":{\"provider\":\"google\",\"model\":\"gemini-2.0-flash\"},");
  console.log("                           \"work\":{\"provider\":\"google\",\"model\":\"gemini-2.0-flash-exp\"},");
  console.log("                           \"think\":{\"provider\":\"google\",\"model\":\"gemini-2.0-flash-thinking-exp\"}}'");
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
