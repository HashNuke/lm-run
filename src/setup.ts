import { createConfiguredRegistry, formatModelString } from "./provider-registry";
import type { ProviderConfig } from "./types";
import { initializeTools, toolRegistry, setToolPermissions } from "./tools/index.js";
import type { SessionConfig } from "./types";
import { logger } from "./logger";
import { MCPClientManager } from "./mcp/client-manager.js";
import { getModelForMode, describeModelsConfig } from "./model-utils";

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
          outputHandler.publishOutput(`✅ Connected to MCP servers: ${connected.join(', ')}`);
        }
        if (failed.length > 0) {
          outputHandler.publishOutput(`⚠️  Failed to connect to MCP servers: ${failed.join(', ')}`);
        }
      }
    } catch (error: any) {
      logger.error('Failed to initialize MCP', { error: error.message });
      if (config.sessionType !== 'stream') {
        outputHandler.publishOutput(`⚠️  MCP initialization failed: ${error.message}`);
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
        outputHandler.publishOutput(`⚠️  Invalid tools: ${validation.invalid.join(', ')}`);
        for (const error of validation.errors) {
          outputHandler.publishOutput(`   - ${error}`);
        }
      }
    }
    
    if (validation.warnings.length > 0 && config.sessionType !== 'stream') {
      for (const warning of validation.warnings) {
        outputHandler.publishOutput(`ℹ️  ${warning}`);
      }
    }
  }
  
  // Set tool permissions
  setToolPermissions({
    yolo: config.yolo,
    allow: config.allowedTools,
    deny: config.denyedTools,
  });
  
  // Log tool information (always log to file, only show to user in appropriate modes)
  const toolStats = toolRegistry.getStats();
  logger.info('Tool setup completed', {
    total: toolStats.total,
    byKind: toolStats.byKind,
    allowed: toolStats.allowed,
    yolo: config.yolo,
    allowedTools: config.allowedTools
  });
  
  if (config.sessionType !== 'stream') {
    const kindBreakdown = Object.entries(toolStats.byKind)
      .map(([kind, count]) => `${kind}: ${count}`)
      .join(', ');
    const toolMessage = `Tools available: ${toolStats.total} (${kindBreakdown}) - ${config.yolo ? 'all allowed' : `${toolStats.allowed} allowed`}`;
    outputHandler.publishOutput(toolMessage);
    
    if (config.yolo) {
      outputHandler.publishOutput("🚀 YOLO mode enabled - all tools are allowed!");
      outputHandler.publishOutput("✅ Function calling is enabled for the model.\n");
    } else if (toolStats.allowed > 0) {
      outputHandler.publishOutput(`✅ Tools enabled: ${config.allowedTools?.join(', ') || 'none'}`);
      outputHandler.publishOutput("✅ Function calling is enabled for the model.\n");
    } else {
      outputHandler.publishOutput("⚠️  No tools are currently allowed\n");
    }
  }
  
  // Print provider and model information
  if (config.sessionType !== 'stream') {
    const modelsDescription = describeModelsConfig(config.models);
    outputHandler.publishOutput(`Models: ${modelsDescription}\n`);
  }
  logger.info('Using configuration', { models: describeModelsConfig(config.models) });
  
  // Get the work model configuration 
  const workModel = getModelForMode(config.models, 'work');
  
  // Create the provider registry with only the required provider
  let model;
  try {
    const registry = await createConfiguredRegistry(workModel.provider, config.providerConfig);
    const modelString = formatModelString(workModel.provider, workModel.model);
    model = registry.languageModel(modelString as any);
    logger.info('Provider initialized successfully', { provider: workModel.provider, model: workModel.model, modelString });
  } catch (error: any) {
    logger.error('Failed to initialize provider', { error: error.message });
    throw error; // Let the caller handle the error appropriately
  }

  return model;
}
