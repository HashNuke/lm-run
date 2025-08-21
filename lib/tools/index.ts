/**
 * Tool system for llm-run
 * Exports all available tools and tool management utilities
 */

export * from './types.js';
export * from './registry.js';

// Import all tool implementations
export { ReadFileTool } from './read-file.js';
export { WriteFileTool } from './write-file.js';
export { ReplaceTool } from './replace.js';
export { ListDirectoryTool } from './list-directory.js';
export { RunShellCommandTool } from './run-shell-command.js';
export { SearchFileContentTool } from './search-file-content.js';
export { GlobTool } from './glob.js';
export { WebFetchTool } from './web-fetch.js';
export { GoogleWebSearchTool } from './google-web-search.js';
export { ReadManyFilesTool } from './read-many-files.js';

// Tool registration
import { toolRegistry } from './registry.js';
import { ReadFileTool } from './read-file.js';
import { WriteFileTool } from './write-file.js';
import { ReplaceTool } from './replace.js';
import { ListDirectoryTool } from './list-directory.js';
import { RunShellCommandTool } from './run-shell-command.js';
import { SearchFileContentTool } from './search-file-content.js';
import { GlobTool } from './glob.js';
import { WebFetchTool } from './web-fetch.js';
import { GoogleWebSearchTool } from './google-web-search.js';
import { ReadManyFilesTool } from './read-many-files.js';

/**
 * Initialize and register all available tools
 */
export function initializeTools(): void {
  // Clear any existing tools
  toolRegistry.clearPermissions();
  
  // Register all tools
  toolRegistry.register(new ReadFileTool());
  toolRegistry.register(new WriteFileTool());
  toolRegistry.register(new ReplaceTool());
  toolRegistry.register(new ListDirectoryTool());
  toolRegistry.register(new RunShellCommandTool());
  toolRegistry.register(new SearchFileContentTool());
  toolRegistry.register(new GlobTool());
  toolRegistry.register(new WebFetchTool());
  toolRegistry.register(new GoogleWebSearchTool());
  toolRegistry.register(new ReadManyFilesTool());
}

/**
 * Get the global tool registry instance
 */
export { toolRegistry };

/**
 * Convenience function to get all tool schemas for LLM function calling
 */
export function getToolSchemas() {
  return toolRegistry.getToolSchemas();
}

/**
 * Convenience function to get allowed tool schemas for LLM function calling
 */
export function getAllowedToolSchemas() {
  return toolRegistry.getAllowedToolSchemas();
}

/**
 * Get tool schemas formatted for AI SDK
 */
export function getAISDKToolSchemas() {
  return toolRegistry.getAISDKToolSchemas();
}

/**
 * Execute a tool by name with parameters
 */
export async function executeTool(
  toolName: string, 
  params: any, 
  signal: AbortSignal = new AbortController().signal
) {
  const tool = toolRegistry.getTool(toolName);
  
  if (!tool) {
    throw new Error(`Tool '${toolName}' not found`);
  }
  
  if (!toolRegistry.isToolAllowed(toolName)) {
    throw new Error(`Tool '${toolName}' is not allowed to execute`);
  }
  
  return await tool.validateBuildAndExecute(params, signal);
}

/**
 * Set tool permissions for yolo mode or specific tools
 */
export function setToolPermissions(options: {
  yolo?: boolean;
  allow?: string[];
  deny?: string[];
}) {
  if (options.yolo) {
    toolRegistry.setYoloMode(true);
  } else {
    toolRegistry.setYoloMode(false);
    
    if (options.allow) {
      toolRegistry.setAllowedTools(options.allow);
    }
    
    if (options.deny) {
      options.deny.forEach(toolName => toolRegistry.denyTool(toolName));
    }
  }
}

/**
 * Get statistics about available and allowed tools
 */
export function getToolStats() {
  return toolRegistry.getStats();
}