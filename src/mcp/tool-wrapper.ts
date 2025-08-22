import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import type { AnyTool, ToolResult } from '../tools/types.js';
import type { MCPToolInfo } from './types.js';
import { parseMCPToolName } from './types.js';
import { MCPClientManager } from './client-manager.js';
import { logger } from '../logger.js';

/**
 * Wraps an MCP tool to make it compatible with llm-run's tool system
 */
export class MCPToolWrapper implements AnyTool {
  public readonly name: string;
  public readonly displayName: string;
  public readonly description: string;
  public readonly schema: any;
  public readonly kind: string = 'mcp';
  public readonly isOutputMarkdown: boolean = true;
  public readonly canUpdateOutput: boolean = false;

  constructor(
    private readonly toolInfo: MCPToolInfo
  ) {
    this.name = toolInfo.globalName;
    this.displayName = toolInfo.toolName;
    this.description = toolInfo.tool.description || `MCP tool: ${toolInfo.toolName}`;
    this.schema = toolInfo.tool.inputSchema || { type: 'object', properties: {} };
  }

  build(params: any): never {
    throw new Error('MCP tools should use validateBuildAndExecute directly');
  }

  /**
   * Validate input, build internal parameters, and execute the tool
   */
  async validateBuildAndExecute(
    params: any,
    signal: AbortSignal
  ): Promise<ToolResult> {
    try {
      // Parse the MCP tool name to get server and tool names
      const parsed = parseMCPToolName(this.name);
      if (!parsed) {
        throw new Error(`Invalid MCP tool name: ${this.name}`);
      }

      const { serverName, toolName } = parsed;

      // Get the MCP client manager
      const manager = MCPClientManager.getInstance();

      // Call the tool through the MCP client
      logger.debug(`Executing MCP tool ${this.name}`, { serverName, toolName, params });
      
      const response = await manager.callTool(serverName, toolName, params);

      // Format the response
      const result = this.formatMCPResponse(response);

      logger.debug(`MCP tool ${this.name} executed successfully`, { result });

      return {
        llmContent: { type: 'text', value: result },
        returnDisplay: result,
      };
    } catch (error: any) {
      logger.error(`Failed to execute MCP tool ${this.name}`, { error: error.message });
      
      return {
        llmContent: { type: 'error-text', value: `Error executing MCP tool: ${error.message}` },
        returnDisplay: error.message || 'Unknown error',
        error: {
          message: error.message || 'Unknown error',
          code: 'MCP_TOOL_ERROR',
        },
      };
    }
  }

  /**
   * Format MCP response for LLM consumption
   */
  private formatMCPResponse(response: any): string {
    // Handle different response types from MCP
    if (!response) {
      return 'Tool executed successfully (no output)';
    }

    if (response.content) {
      // MCP content can be an array of content blocks
      if (Array.isArray(response.content)) {
        return this.formatContentBlocks(response.content);
      }
      // Or a single content item
      if (typeof response.content === 'string') {
        return response.content;
      }
      if (typeof response.content === 'object') {
        return JSON.stringify(response.content, null, 2);
      }
    }

    // Fallback to stringifying the entire response
    if (typeof response === 'string') {
      return response;
    }

    return JSON.stringify(response, null, 2);
  }

  /**
   * Format MCP content blocks
   */
  private formatContentBlocks(blocks: any[]): string {
    const parts: string[] = [];

    for (const block of blocks) {
      if (!block) continue;

      switch (block.type) {
        case 'text':
          parts.push(block.text || '');
          break;
        
        case 'image':
          parts.push(`[Image: ${block.mimeType || 'unknown type'}]`);
          break;
        
        case 'resource':
          if (block.resource?.text) {
            parts.push(block.resource.text);
          } else if (block.resource?.blob) {
            parts.push(`[Resource: ${block.resource.mimeType || 'binary data'}]`);
          }
          break;
        
        case 'resource_link':
          parts.push(`[Resource Link: ${block.title || block.name || block.uri}]`);
          break;
        
        default:
          // Unknown block type, try to stringify it
          if (typeof block === 'string') {
            parts.push(block);
          } else {
            parts.push(JSON.stringify(block, null, 2));
          }
      }
    }

    return parts.join('\n');
  }
}

/**
 * Create tool wrappers for all MCP tools
 */
export function createMCPToolWrappers(tools: Map<string, MCPToolInfo>): AnyTool[] {
  const wrappers: AnyTool[] = [];

  for (const toolInfo of tools.values()) {
    wrappers.push(new MCPToolWrapper(toolInfo));
  }

  return wrappers;
}