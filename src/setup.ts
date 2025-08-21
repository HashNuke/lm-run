import { ProviderFactory } from "./providers";
import type { ProviderConfig } from "./types";
import { initializeTools, toolRegistry, setToolPermissions } from "./tools/index.js";
import type { SessionConfig } from "./types";
import { logger } from "./logger";

export async function setup(config: SessionConfig, outputHandler: any) {
  // Initialize tools
  initializeTools();
  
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
    allowed: toolStats.allowed,
    yolo: config.yolo,
    allowedTools: config.allowedTools
  });
  
  if (config.sessionType !== 'stream') {
    const toolMessage = `Tools available: ${toolStats.total} (${config.yolo ? 'all allowed' : `${toolStats.allowed} allowed`})`;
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
    outputHandler.publishOutput(`Provider: ${config.provider}`);
    outputHandler.publishOutput(`Model: ${config.model}\n`);
  }
  logger.info('Using configuration', { provider: config.provider, model: config.model });
  
  // Create the provider
  let model;
  try {
    model = await ProviderFactory.createProvider(config);
    logger.info('Provider initialized successfully', { provider: config.provider, model: config.model });
  } catch (error: any) {
    logger.error('Failed to initialize provider', { error: error.message });
    throw error; // Let the caller handle the error appropriately
  }

  return model;
}
