import { initializeModelsByMode, getModelsByMode } from "./models-by-mode";
import type { ProviderConfig } from "./types";
import { initializeTools, toolRegistry } from "./tools/index.js";
import type { SessionConfig } from "./types";
import { logger } from "./logger";
import { MCPClientManager } from "./mcp/client-manager.js";
import { describeModelsConfig } from "./model-utils";

export async function setup(config: SessionConfig, outputHandler: any) {
  // Initialize built-in tools
  initializeTools();

  // Initialize MCP if configured
  if (config.mcpConfig) {
    try {
      logger.info('Initializing MCP servers');
      const mcpManager = MCPClientManager.getInstance();

      // Load MCP configuration
      await mcpManager.initialize(config.mcpConfig);

      // Connect to all configured servers
      await mcpManager.connectAll();

      // Register discovered MCP tools
      const mcpTools = mcpManager.getAllTools();
      if (mcpTools.size > 0) {
        // Group tools by server for registration
        const toolsByServer = new Map<string, Map<string, any>>();
        for (const [name, tool] of mcpTools) {
          if (!toolsByServer.has(tool.serverName)) {
            toolsByServer.set(tool.serverName, new Map());
          }
          toolsByServer.get(tool.serverName)!.set(name, tool);
        }

        // Register tools for each server
        for (const [serverName, serverTools] of toolsByServer) {
          await toolRegistry.registerMCPTools(serverName, serverTools);
        }

        logger.info(`Registered ${mcpTools.size} MCP tools from ${toolsByServer.size} servers`);
      }

      // Report connection status
      const connected = mcpManager.getConnectedServers();
      const failed = mcpManager.getFailedServers();

      if (config.sessionType !== 'stream') {
        if (connected.length > 0) {
          await outputHandler.handleOutput(`✅ Connected to MCP servers: ${connected.join(', ')}`);
        }
        if (failed.length > 0) {
          await outputHandler.handleOutput(`⚠️ Failed to connect to MCP servers: ${failed.join(', ')}`);
        }
      }
    } catch (error: any) {
      logger.error('Failed to initialize MCP', { error: error.message });
      if (config.sessionType !== 'stream') {
        await outputHandler.handleOutput(`⚠️  MCP initialization failed: ${error.message}`);
      }
      // Continue without MCP - don't fail the entire setup
    }
  }

  // Validate allowed tools if specified
  if (config.allowedTools && config.allowedTools.length > 0) {
    const validation = await toolRegistry.validateAllowedTools(config.allowedTools);

    if (validation.invalid.length > 0) {
      logger.warn('Invalid tools in allowed list', {
        invalid: validation.invalid,
        errors: validation.errors
      });

      if (config.sessionType !== 'stream') {
        await outputHandler.handleOutput(`⚠️  Invalid tools: ${validation.invalid.join(', ')}`);
        for (const error of validation.errors) {
          await outputHandler.handleOutput(`   - ${error}`);
        }
      }
    }

    if (validation.warnings.length > 0 && config.sessionType !== 'stream') {
      for (const warning of validation.warnings) {
        await outputHandler.handleOutput(`ℹ️  ${warning}`);
      }
    }
  }

  // Set tool permissions
  if (config.yolo) {
    toolRegistry.setYoloMode(true);
  } else {
    toolRegistry.setYoloMode(false);
    if (config.allowedTools) {
      toolRegistry.setAllowedTools(config.allowedTools);
    }
    if (config.denyedTools) {
      config.denyedTools.forEach(tool => toolRegistry.denyTool(tool));
    }
  }

  // Log tool information (always log to file, only show to user in appropriate modes)
  const toolStats = toolRegistry.getStats();
  logger.info('Tool setup completed', {
    total: toolStats.total,
    allowed: toolStats.allowed,
    yolo: config.yolo,
    allowedTools: config.allowedTools
  });

  if (config.sessionType !== 'stream') {
    const toolMessage = `🛠️ Tools available: ${toolStats.total} - ${config.yolo ? 'all allowed' : `${toolStats.allowed} allowed`}`;
    await outputHandler.handleOutput(toolMessage);

    if (config.yolo) {
      await outputHandler.handleOutput("🚀 YOLO mode enabled - all tools are allowed!");
    } else if (toolStats.allowed > 0) {
      await outputHandler.handleOutput(`✅ Tools enabled: ${config.allowedTools?.join(', ') || 'none'}`);
      await outputHandler.handleOutput("✅ Function calling is enabled for the model.\n");
    } else {
      await outputHandler.handleOutput("⚠️ No tools are currently allowed\n");
    }
  }

  // Print provider and model information
  if (config.sessionType !== 'stream') {
    const modelsDescription = describeModelsConfig(config.models);
    await outputHandler.handleOutput(`🤖 Models: ${modelsDescription}\n`);
  }
  logger.info('Using configuration', { models: describeModelsConfig(config.models) });

  // Initialize the global models-by-mode provider
  let model;
  try {
    await initializeModelsByMode(config.models, config.providerConfig);
    const modelsByMode = getModelsByMode();
    model = modelsByMode.languageModel('work');
    logger.info('Models-by-mode provider initialized successfully', {
      models: config.models
    });
  } catch (error: any) {
    logger.error('Failed to initialize models-by-mode provider', { error: error.message });
    throw error; // Let the caller handle the error appropriately
  }

  return model;
}
