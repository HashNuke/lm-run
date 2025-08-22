import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { 
  MCPServerConfig, 
  MCPServerStatus, 
  MCPToolInfo,
  MCPTransportType,
  formatMCPToolName
} from './types.js';
import { logger } from '../logger.js';
import { spawn } from 'child_process';

export class MCPClient {
  private client: Client;
  private transport?: Transport;
  private status = MCPServerStatus.DISCONNECTED;
  private tools = new Map<string, MCPToolInfo>();
  private lastError?: Error;

  constructor(
    private readonly serverName: string,
    private readonly config: MCPServerConfig
  ) {
    this.client = new Client({
      name: `llm-run-mcp-client-${this.serverName}`,
      version: '1.0.0',
    });
  }

  /**
   * Get current connection status
   */
  getStatus(): MCPServerStatus {
    return this.status;
  }

  /**
   * Get last error if any
   */
  getLastError(): Error | undefined {
    return this.lastError;
  }

  /**
   * Get discovered tools
   */
  getTools(): Map<string, MCPToolInfo> {
    return this.tools;
  }

  /**
   * Connect to the MCP server
   */
  async connect(): Promise<void> {
    if (this.status === MCPServerStatus.CONNECTED) {
      logger.debug(`MCP client ${this.serverName} already connected`);
      return;
    }

    try {
      this.status = MCPServerStatus.CONNECTING;
      logger.info(`Connecting to MCP server: ${this.serverName}`);

      // Create transport based on config
      this.transport = await this.createTransport();

      // Set up error handling
      this.client.onerror = (error) => {
        logger.error(`MCP client error for ${this.serverName}`, { error: error.message });
        this.lastError = error instanceof Error ? error : new Error(String(error));
        this.status = MCPServerStatus.ERROR;
      };

      // Connect to the server
      await this.client.connect(this.transport, {
        timeout: this.config.timeout,
      });

      this.status = MCPServerStatus.CONNECTED;
      logger.info(`Connected to MCP server: ${this.serverName}`);

      // Discover tools after connection
      await this.discoverTools();
    } catch (error: any) {
      this.status = MCPServerStatus.ERROR;
      this.lastError = error;
      logger.error(`Failed to connect to MCP server ${this.serverName}`, { 
        error: error.message 
      });
      throw error;
    }
  }

  /**
   * Disconnect from the MCP server
   */
  async disconnect(): Promise<void> {
    if (this.status === MCPServerStatus.DISCONNECTED) {
      return;
    }

    try {
      logger.info(`Disconnecting from MCP server: ${this.serverName}`);
      
      if (this.transport) {
        await this.client.close();
        this.transport = undefined;
      }

      this.status = MCPServerStatus.DISCONNECTED;
      this.tools.clear();
      this.lastError = undefined;
      
      logger.info(`Disconnected from MCP server: ${this.serverName}`);
    } catch (error: any) {
      logger.error(`Error disconnecting from MCP server ${this.serverName}`, { 
        error: error.message 
      });
      // Force disconnect state even on error
      this.status = MCPServerStatus.DISCONNECTED;
      this.transport = undefined;
    }
  }

  /**
   * Create transport based on configuration
   */
  private async createTransport(): Promise<Transport> {
    switch (this.config.transport) {
      case 'stdio':
        return this.createStdioTransport();
      case 'sse':
        return this.createSSETransport();
      case 'http':
        throw new Error('HTTP transport not yet implemented');
      default:
        throw new Error(`Unknown transport type: ${this.config.transport}`);
    }
  }

  /**
   * Create stdio transport
   */
  private async createStdioTransport(): Promise<Transport> {
    if (!this.config.command) {
      throw new Error('stdio transport requires command');
    }

    const childProcess = spawn(this.config.command, this.config.args || [], {
      env: { ...process.env, ...this.config.env },
      stdio: 'pipe',
    });

    childProcess.on('error', (error) => {
      logger.error(`Failed to spawn MCP server process for ${this.serverName}`, { 
        error: error.message 
      });
      this.lastError = error;
      this.status = MCPServerStatus.ERROR;
    });

    childProcess.on('exit', (code, signal) => {
      logger.info(`MCP server process exited for ${this.serverName}`, { code, signal });
      this.status = MCPServerStatus.DISCONNECTED;
    });

    return new StdioClientTransport({
      stdin: childProcess.stdin!,
      stdout: childProcess.stdout!,
      stderr: childProcess.stderr!,
    });
  }

  /**
   * Create SSE transport
   */
  private async createSSETransport(): Promise<Transport> {
    if (!this.config.url) {
      throw new Error('SSE transport requires url');
    }

    return new SSEClientTransport(new URL(this.config.url), {
      headers: this.config.headers,
    });
  }

  /**
   * Discover available tools from the server
   */
  private async discoverTools(): Promise<void> {
    try {
      logger.debug(`Discovering tools from MCP server: ${this.serverName}`);
      
      const response = await this.client.listTools();
      const tools = response.tools || [];
      
      this.tools.clear();
      
      for (const tool of tools) {
        const globalName = formatMCPToolName(this.serverName, tool.name);
        const toolInfo: MCPToolInfo = {
          serverName: this.serverName,
          toolName: tool.name,
          globalName,
          tool,
        };
        this.tools.set(globalName, toolInfo);
      }
      
      logger.info(`Discovered ${tools.length} tools from MCP server: ${this.serverName}`, {
        tools: tools.map(t => t.name),
      });
    } catch (error: any) {
      logger.error(`Failed to discover tools from MCP server ${this.serverName}`, { 
        error: error.message 
      });
      throw error;
    }
  }

  /**
   * Call a tool on the MCP server
   */
  async callTool(toolName: string, params: any): Promise<any> {
    if (this.status !== MCPServerStatus.CONNECTED) {
      throw new Error(`MCP server ${this.serverName} is not connected`);
    }

    try {
      logger.debug(`Calling tool ${toolName} on MCP server ${this.serverName}`, { params });
      
      const response = await this.client.callTool({
        name: toolName,
        arguments: params,
      });
      
      logger.debug(`Tool ${toolName} response from MCP server ${this.serverName}`, { 
        response 
      });
      
      return response;
    } catch (error: any) {
      logger.error(`Failed to call tool ${toolName} on MCP server ${this.serverName}`, { 
        error: error.message 
      });
      throw error;
    }
  }

  /**
   * Check if a specific tool exists
   */
  hasTool(toolName: string): boolean {
    const globalName = formatMCPToolName(this.serverName, toolName);
    return this.tools.has(globalName);
  }

  /**
   * Get a specific tool info
   */
  getTool(toolName: string): MCPToolInfo | undefined {
    const globalName = formatMCPToolName(this.serverName, toolName);
    return this.tools.get(globalName);
  }
}