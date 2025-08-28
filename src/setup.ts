import { initializeModelsByMode, getModelsByMode } from "./models-by-mode";
import type { ProviderConfig } from "./types";
import { initializeToolFactories, toolRegistry } from "./tools/index.js";
import type { SessionConfig, SessionContext, MCPStatus, ToolConfig, ToolValidation } from "./types";
import { logger } from "./logger";
import { MCPClientManager } from "./mcp/client-manager.js";
import { describeModelsConfig } from "./model-utils";
import { v7 as uuidv7 } from 'uuid';

export async function setup(config: SessionConfig): Promise<SessionContext> {
  const id = uuidv7();
  let mcpStatus: MCPStatus | undefined;
  let toolConfig: ToolConfig;

  // Initialize built-in tool factories (register factories, don't instantiate yet)
  initializeToolFactories();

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

      // Collect connection status
      const connected = mcpManager.getConnectedServers();
      const failed = mcpManager.getFailedServers();

      mcpStatus = {
        connected,
        failed
      };
    } catch (error: any) {
      logger.error('Failed to initialize MCP', { error: error.message });
      mcpStatus = {
        connected: [],
        failed: [],
        initializationError: error.message
      };
      // Continue without MCP - don't fail the entire setup
    }
  }

  // Validate allowed tools if specified
  let toolValidation: ToolValidation | undefined;
  if (config.allowedTools && config.allowedTools.length > 0) {
    const validation = await toolRegistry.validateAllowedTools(config.allowedTools);
    toolValidation = validation;

    if (validation.invalid.length > 0) {
      logger.warn('Invalid tools in allowed list', {
        invalid: validation.invalid,
        errors: validation.errors
      });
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

  // Collect tool information
  const toolStats = toolRegistry.getStats();
  logger.info('Tool setup completed', {
    total: toolStats.total,
    allowed: toolStats.allowed,
    yolo: config.yolo,
    allowedTools: config.allowedTools
  });

  toolConfig = {
    total: toolStats.total,
    allowed: toolStats.allowed,
    yoloMode: config.yolo || false,
    allowedTools: config.allowedTools,
    validation: toolValidation
  };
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

  // Create the SessionContext
  const context: SessionContext = {
    id,
    sessionType: config.sessionType,
    config,
    model,
    mcpStatus,
    toolConfig
  };

  // Now instantiate all tool factories with the session context
  toolRegistry.initializeSessionTools(context);

  return context;
}
