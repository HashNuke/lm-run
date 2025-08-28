/**
 * Tool registry for managing available tools in lm-run
 */

import type { MCPToolInfo, ToolValidationResult } from '../mcp/types.js';
import { isMCPTool, parseMCPToolName } from '../mcp/types.js';
import { MCPClientManager } from '../mcp/client-manager.js';
import { createMCPToolWrappers } from '../mcp/tool-wrapper.js';
import { logger } from '../logger.js';

export class ToolRegistry {
  private toolFactories = new Map<string, (context: any) => any>(); // Tool factory functions
  private instantiatedTools = new Map<string, any>(); // Instantiated tools for current session
  private mcpTools = new Map<string, any>(); // MCP tools (also AI SDK format)
  private allowedTools = new Set<string>();
  private deniedTools = new Set<string>();
  private yoloMode = false;

  /**
   * Register a tool factory in the registry
   */
  registerFactory(name: string, factory: (context: any) => any): void {
    this.toolFactories.set(name, factory);
  }

  /**
   * Initialize tools for a session by instantiating all factories with context
   */
  initializeSessionTools(context: any): void {
    this.instantiatedTools.clear();
    for (const [name, factory] of this.toolFactories) {
      this.instantiatedTools.set(name, factory(context));
    }
  }

  /**
   * Get a tool by name (from instantiated session tools or MCP tools)
   */
  getTool(name: string): any {
    return this.instantiatedTools.get(name) || this.mcpTools.get(name);
  }

  /**
   * Get all registered tools (factories + MCP tools)
   */
  getAllTools(): string[] {
    return [...this.toolFactories.keys(), ...this.mcpTools.keys()];
  }

  /**
   * Check if a tool is allowed to execute
   */
  isToolAllowed(toolName: string): boolean {
    if (this.yoloMode) {
      return true;
    }

    if (this.deniedTools.has(toolName)) {
      return false;
    }

    return this.allowedTools.has(toolName);
  }

  /**
   * Allow a tool to execute
   */
  allowTool(toolName: string): void {
    this.allowedTools.add(toolName);
    this.deniedTools.delete(toolName);
  }

  /**
   * Deny a tool from executing
   */
  denyTool(toolName: string): void {
    this.deniedTools.add(toolName);
    this.allowedTools.delete(toolName);
  }

  /**
   * Enable or disable yolo mode (allow all tools)
   */
  setYoloMode(enabled: boolean): void {
    this.yoloMode = enabled;
  }

  /**
   * Check if yolo mode is enabled
   */
  isYoloMode(): boolean {
    return this.yoloMode;
  }

  /**
   * Clear all permissions
   */
  clearPermissions(): void {
    this.allowedTools.clear();
    this.deniedTools.clear();
    this.yoloMode = false;
  }

  /**
   * Set allowed tools from a list
   */
  setAllowedTools(toolNames: string[]): void {
    this.allowedTools.clear();
    this.deniedTools.clear();
    toolNames.forEach(name => this.allowedTools.add(name));
  }

  /**
   * Register MCP tools from discovered servers
   */
  async registerMCPTools(serverName: string, tools: Map<string, MCPToolInfo>): Promise<void> {
    // Clear existing tools from this server
    this.unregisterMCPTools(serverName);

    // Create wrappers and register
    const wrappers = createMCPToolWrappers(tools);
    for (const wrapper of wrappers) {
      this.mcpTools.set(wrapper.name, wrapper);
      logger.debug(`Registered MCP tool: ${wrapper.name}`);
    }
  }

  /**
   * Unregister MCP tools from a specific server
   */
  unregisterMCPTools(serverName: string): void {
    const toRemove: string[] = [];

    for (const [name, tool] of this.mcpTools) {
      if (name.startsWith(`mcp__${serverName}__`)) {
        toRemove.push(name);
      }
    }

    for (const name of toRemove) {
      this.mcpTools.delete(name);
      logger.debug(`Unregistered MCP tool: ${name}`);
    }
  }

  /**
   * Get all MCP tools
   */
  getMCPTools(): Map<string, any> {
    return new Map(this.mcpTools);
  }

  /**
   * Check if a tool is available (exists in registry)
   */
  isToolAvailable(toolName: string): boolean {
    return this.toolFactories.has(toolName) || this.mcpTools.has(toolName);
  }

  /**
   * Validate a list of allowed tools
   */
  async validateAllowedTools(tools: string[]): Promise<ToolValidationResult> {
    const result: ToolValidationResult = {
      valid: [],
      invalid: [],
      warnings: [],
      errors: [],
    };

    const mcpManager = MCPClientManager.getInstance();
    const mcpToolsToCheck = new Map<string, string[]>(); // serverName -> toolNames

    for (const toolName of tools) {
      if (isMCPTool(toolName)) {
        // Parse MCP tool name
        const parsed = parseMCPToolName(toolName);
        if (!parsed) {
          result.invalid.push(toolName);
          result.errors.push(`Invalid MCP tool name format: ${toolName}`);
          continue;
        }

        const { serverName, toolName: mcpToolName } = parsed;

        // Check if server is configured
        const client = mcpManager.getClient(serverName);
        if (!client) {
          result.invalid.push(toolName);
          result.errors.push(`MCP server '${serverName}' not configured for tool: ${toolName}`);
          continue;
        }

        // Add to list for batch checking
        if (!mcpToolsToCheck.has(serverName)) {
          mcpToolsToCheck.set(serverName, []);
        }
        mcpToolsToCheck.get(serverName)!.push(mcpToolName);

        // Temporarily mark as valid, will verify after connection
        result.valid.push(toolName);
        result.warnings.push(`Tool ${toolName} requires MCP server '${serverName}' to be connected`);
      } else {
        // Built-in tool
        if (this.toolFactories.has(toolName)) {
          result.valid.push(toolName);
        } else {
          result.invalid.push(toolName);
          result.errors.push(`Built-in tool '${toolName}' not found`);
        }
      }
    }

    // Verify MCP tools if servers are connected
    for (const [serverName, toolNames] of mcpToolsToCheck) {
      const client = mcpManager.getClient(serverName);
      if (client && client.getStatus() === 'connected') {
        for (const toolName of toolNames) {
          if (!client.hasTool(toolName)) {
            const globalName = `mcp__${serverName}__${toolName}`;
            const index = result.valid.indexOf(globalName);
            if (index > -1) {
              result.valid.splice(index, 1);
              result.invalid.push(globalName);
              result.errors.push(`Tool '${toolName}' not found on MCP server '${serverName}'`);
            }
          }
        }
      }
    }

    return result;
  }

  /**
   * Get available tools as a dictionary of functions with their original signatures
   */
  getAvailableTools(): Record<string, any> {
    const result: Record<string, any> = {};

    // Add instantiated session tools that are allowed
    for (const [name, tool] of this.instantiatedTools) {
      if (this.isToolAllowed(name)) {
        result[name] = tool;
      }
    }

    // Add MCP tools that are allowed
    for (const [name, tool] of this.mcpTools) {
      if (this.isToolAllowed(name)) {
        result[name] = tool;
      }
    }

    return result;
  }

  /**
   * Get statistics about registered tools
   */
  getStats(): {
    total: number;
    allowed: number;
    denied: number;
  } {
    return {
      total: this.toolFactories.size + this.mcpTools.size,
      allowed: this.allowedTools.size,
      denied: this.deniedTools.size,
    };
  }
}
