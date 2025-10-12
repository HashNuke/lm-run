#!/usr/bin/env bun

import { parseArgs } from "util";
import { runOnce } from "./src/sessions/run-once";
import { startChat } from "./src/sessions/chat";
import { startStream } from "./src/sessions/stream";
import type { SessionConfig } from "./src/types";
import { logger } from "./src/logger";
import { createModelsConfig } from "./src/model-utils";
import { getFormattedProvidersList } from "./src/models-dev";
import { readFileSync } from "fs";
import { join } from "path";
import {
  initializeConfig,
  loadYamlConfig,
  getProfileConfig,
  profileToModelsConfig,
  createSingleModelConfig,
  generateProviderConfigJson,
} from "./src/config";

async function main() {
  // Parse arguments with new option-based structure
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      p: {
        type: "string",
        short: "p",
      },
      model: {
        type: "string",
        description: "Model in format provider:model (overrides profile)"
      },
      profile: {
        type: "string",
        default: "default",
        description: "Configuration profile to use from config.yml"
      },
      config: {
        type: "string",
        description: "Path to custom config file (default: ~/.lm-run/config.yml)"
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
      fork: {
        type: "string",
        description: "Fork from existing session (format: sessionid or sessionid/count)"
      },
    },
    strict: false,
    allowPositionals: true,
  });

  const model = values.model as string | undefined;
  const profile = values.profile as string;
  const configPath = values.config as string | undefined;
  const yolo = values.yolo as boolean;
  const allowTools = values.allow ? (values.allow as string).split(',').map(s => s.trim()) : undefined;
  const denyTools = values.deny ? (values.deny as string).split(',').map(s => s.trim()) : undefined;
  const systemPrompt = values["system-prompt"] as string | undefined;
  const mcpConfig = values["mcp-config"] as string | undefined;
  const promptFlag = values.p as string | undefined;
  const forkFlag = values.fork as string | undefined;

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

  // Validate mutual exclusivity of --model and --profile
  if (model && profile !== 'default') {
    console.error("Error: --model and --profile options are mutually exclusive");
    console.error("Use either --model provider:model OR --profile profilename");
    process.exit(1);
  }

  // Initialize and load configuration
  let yamlConfig;
  try {
    initializeConfig(configPath);
    yamlConfig = loadYamlConfig();
  } catch (error: any) {
    console.error("Error loading config file:", error.message);
    process.exit(1);
  }

  // Create models configuration
  let models;
  let providerConfig: string | undefined;

  if (model) {
    // Single model override - use for all modes
    if (yamlConfig) {
      models = createSingleModelConfig(model, yamlConfig);
      providerConfig = generateProviderConfigJson(models, yamlConfig);
    } else {
      // Fallback: parse model string manually and use createModelsConfig
      const parts = model.split(':');
      if (parts.length < 2) {
        console.error("Error: Model must be in format provider:model");
        process.exit(1);
      }
      const provider = parts[0];
      const modelName = parts.slice(1).join(':'); // Handle models with colons
      models = createModelsConfig(provider, modelName);
    }
  } else {
    // Use profile configuration
    if (!yamlConfig) {
      // No config file and no model specified - use defaults
      models = createModelsConfig("google", "gemini-2.0-flash-exp");
    } else {
      try {
        const profileConfig = getProfileConfig(profile, yamlConfig);
        models = profileToModelsConfig(profileConfig, yamlConfig);
        providerConfig = generateProviderConfigJson(models, yamlConfig);
      } catch (error: any) {
        console.error("Error:", error.message);
        console.log("Stacktrace:", error.stack);
        process.exit(1);
      }
    }
  }

  // Parse fork configuration if provided
  let forkConfig: { sessionId: string; messageCount?: number } | undefined;
  if (forkFlag) {
    const parts = forkFlag.split('/');
    const sessionId = parts[0];
    const messageCount = parts[1] ? parseInt(parts[1], 10) : undefined;
    
    if (!sessionId) {
      console.error("Error: Invalid fork format. Use --fork sessionid or --fork sessionid/count");
      process.exit(1);
    }
    
    if (parts[1] && (isNaN(messageCount!) || messageCount! <= 0)) {
      console.error("Error: Invalid message count in fork option. Must be a positive number");
      process.exit(1);
    }
    
    forkConfig = { sessionId, messageCount };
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
    forkConfig,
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
  console.log("Stacktrace:", error.stack);
  process.exit(1);
});
