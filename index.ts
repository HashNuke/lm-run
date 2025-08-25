#!/usr/bin/env bun

import { parseArgs } from "util";
import { runOnce } from "./src/sessions/run-once";
import { startChat } from "./src/sessions/chat";
import { startStream } from "./src/sessions/stream";
import type { SessionConfig } from "./src/types";
import { logger } from "./src/logger";
import { createModelsConfig } from "./src/model-utils";
import { getFormattedProvidersList } from "./src/models-dev";
import { substituteEnvVars, substituteEnvVarsInJsonString } from "./src/env-substitution";
import { readFileSync } from "fs";
import { join } from "path";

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

  // Apply environment variable substitution to configuration values
  const provider = substituteEnvVars(values.provider as string);
  const model = substituteEnvVars(values.model as string);
  const modelConfigJson = values["model-config"] ? substituteEnvVars(values["model-config"] as string) : undefined;
  const yolo = values.yolo as boolean;
  const allowTools = values.allow ? (values.allow as string).split(',').map(s => s.trim()) : undefined;
  const denyTools = values.deny ? (values.deny as string).split(',').map(s => s.trim()) : undefined;
  const systemPrompt = values["system-prompt"] ? substituteEnvVars(values["system-prompt"] as string) : undefined;
  const mcpConfig = values["mcp-config"] ? substituteEnvVars(values["mcp-config"] as string) : undefined;
  const providerConfig = values["provider-config"] ? substituteEnvVars(values["provider-config"] as string) : undefined;
  const promptFlag = values.p ? substituteEnvVars(values.p as string) : undefined;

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
      // Parse the JSON configuration and substitute environment variables
      const parsedConfig = substituteEnvVarsInJsonString(modelConfigJson);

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
      const config = createSessionConfig('chat', promptFlag);
      await startChat(config);
    } else if (sessionType === 'run') {
      const prompt = promptFlag || positionals.join(' ');
      if (!prompt) {
        console.error("Error: --run mode requires a prompt");
        console.error("Usage: lm-run --run -p \"prompt\" or lm-run --run <prompt>");
        showHelp();
        process.exit(1);
      }
      const config = createSessionConfig('run', prompt);
      await runOnce(config);
      process.exit(0);
    } else if (sessionType === 'stream') {
      const config = createSessionConfig('stream');
      await startStream(config);
    }
  } catch (error: any) {
    // Handle provider initialization errors here since they happen before session starts
    logger.error('Session failed to start', { error: error.message });
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

function showHelp() {
  try {
    // Try multiple possible paths for the help template
    const possiblePaths = [
      join(__dirname, "src", "templates", "help.txt"),  // Development
      join(__dirname, "templates", "help.txt"),         // Binary with templates copied
      join(process.cwd(), "src", "templates", "help.txt"), // Current working directory
    ];

    let helpText: string | null = null;
    for (const helpPath of possiblePaths) {
      try {
        helpText = readFileSync(helpPath, "utf-8");
        break;
      } catch {
        // Continue to next path
      }
    }

    if (!helpText) {
      throw new Error("Help template not found in any expected location");
    }

    console.log(helpText);
  } catch (error) {
    console.error("Error loading help text:", error);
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
