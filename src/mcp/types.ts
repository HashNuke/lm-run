import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';

export enum MCPServerStatus {
  DISCONNECTED = 'disconnected',
  CONNECTING = 'connecting',
  CONNECTED = 'connected',
  ERROR = 'error',
}

export enum MCPTransportType {
  STDIO = 'stdio',
  HTTP = 'http',
  SSE = 'sse',
}

export interface MCPServerConfig {
  name: string;
  transport: MCPTransportType;
  // stdio transport
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  // http/sse transport
  url?: string;
  headers?: Record<string, string>;
  // common
  timeout?: number;
}

export interface MCPConfig {
  servers: Record<string, MCPServerConfig>;
}

export interface MCPToolInfo {
  serverName: string;
  toolName: string;
  globalName: string; // mcp__<server>__<tool>
  tool: Tool;
}

export interface MCPClientInfo {
  serverName: string;
  config: MCPServerConfig;
  status: MCPServerStatus;
  transport?: Transport;
  tools: Map<string, MCPToolInfo>;
  error?: Error;
}

export interface ToolValidationResult {
  valid: string[];
  invalid: string[];
  warnings: string[];
  errors: string[];
}

export function formatMCPToolName(serverName: string, toolName: string): string {
  return `mcp__${serverName}__${toolName}`;
}

export function parseMCPToolName(globalName: string): { serverName: string; toolName: string } | null {
  if (!globalName.startsWith('mcp__')) {
    return null;
  }
  
  const parts = globalName.substring(5).split('__');
  if (parts.length !== 2) {
    return null;
  }
  
  // Check for empty server or tool name
  if (!parts[0] || !parts[1]) {
    return null;
  }
  
  return {
    serverName: parts[0],
    toolName: parts[1],
  };
}

export function isMCPTool(toolName: string): boolean {
  return toolName.startsWith('mcp__');
}