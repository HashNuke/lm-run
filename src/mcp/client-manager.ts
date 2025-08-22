import { MCPClient } from './client.js';
import { MCPConfigLoader } from './config.js';
import type { 
  MCPConfig, 
  MCPServerConfig, 
  MCPClientInfo,
  MCPToolInfo
} from './types.js';
import { logger } from '../logger.js';

export class MCPClientManager {
  private static instance: MCPClientManager;
  private clients = new Map<string, MCPClient>();
  private config: MCPConfig | null = null;

  private constructor() {}

  static getInstance(): MCPClientManager {
    if (!MCPClientManager.instance) {
      MCPClientManager.instance = new MCPClientManager();
    }
    return MCPClientManager.instance;
  }

  /**
   * Initialize MCP clients from configuration
   */
  async initialize(configPathOrString?: string): Promise<void> {
    try {
      // Load configuration
      const configLoader = MCPConfigLoader.getInstance();
      this.config = await configLoader.loadConfig(configPathOrString);
      
      if (!this.config) {
        logger.info('No MCP configuration to load');
        return;
      }

      logger.info('Initializing MCP clients', { 
        servers: Object.keys(this.config.servers) 
      });

      // Create clients for each server
      for (const [serverName, serverConfig] of Object.entries(this.config.servers)) {
        const client = new MCPClient(serverName, serverConfig);
        this.clients.set(serverName, client);
      }
    } catch (error: any) {
      logger.error('Failed to initialize MCP clients', { error: error.message });
      throw error;
    }
  }

  /**
   * Connect all configured MCP servers
   */
  async connectAll(): Promise<void> {
    const connectPromises: Promise<void>[] = [];
    
    for (const [serverName, client] of this.clients) {
      connectPromises.push(
        client.connect().catch(error => {
          logger.error(`Failed to connect to MCP server ${serverName}`, { 
            error: error.message 
          });
          // Don't throw - allow partial connections
        })
      );
    }

    await Promise.all(connectPromises);
    
    // Log connection results
    const connected = this.getConnectedServers();
    const failed = this.getFailedServers();
    
    logger.info('MCP connection results', {
      connected: connected.length,
      failed: failed.length,
      connectedServers: connected,
      failedServers: failed,
    });
  }

  /**
   * Connect a specific MCP server
   */
  async connect(serverName: string): Promise<void> {
    const client = this.clients.get(serverName);
    if (!client) {
      throw new Error(`MCP server ${serverName} not configured`);
    }
    
    await client.connect();
  }

  /**
   * Disconnect all MCP servers
   */
  async disconnectAll(): Promise<void> {
    const disconnectPromises: Promise<void>[] = [];
    
    for (const client of this.clients.values()) {
      disconnectPromises.push(
        client.disconnect().catch(error => {
          logger.error('Error disconnecting MCP client', { error: error.message });
        })
      );
    }

    await Promise.all(disconnectPromises);
    logger.info('All MCP clients disconnected');
  }

  /**
   * Disconnect a specific MCP server
   */
  async disconnect(serverName: string): Promise<void> {
    const client = this.clients.get(serverName);
    if (!client) {
      throw new Error(`MCP server ${serverName} not configured`);
    }
    
    await client.disconnect();
  }

  /**
   * Get all discovered tools from all connected servers
   */
  getAllTools(): Map<string, MCPToolInfo> {
    const allTools = new Map<string, MCPToolInfo>();
    
    for (const client of this.clients.values()) {
      const tools = client.getTools();
      for (const [name, tool] of tools) {
        allTools.set(name, tool);
      }
    }
    
    return allTools;
  }

  /**
   * Get tools from a specific server
   */
  getServerTools(serverName: string): Map<string, MCPToolInfo> {
    const client = this.clients.get(serverName);
    if (!client) {
      return new Map();
    }
    
    return client.getTools();
  }

  /**
   * Call a tool on an MCP server
   */
  async callTool(serverName: string, toolName: string, params: any): Promise<any> {
    const client = this.clients.get(serverName);
    if (!client) {
      throw new Error(`MCP server ${serverName} not configured`);
    }
    
    return await client.callTool(toolName, params);
  }

  /**
   * Check if a tool exists
   */
  hasTool(serverName: string, toolName: string): boolean {
    const client = this.clients.get(serverName);
    if (!client) {
      return false;
    }
    
    return client.hasTool(toolName);
  }

  /**
   * Get client by server name
   */
  getClient(serverName: string): MCPClient | undefined {
    return this.clients.get(serverName);
  }

  /**
   * Get all client information
   */
  getClientsInfo(): MCPClientInfo[] {
    const info: MCPClientInfo[] = [];
    
    for (const [serverName, client] of this.clients) {
      const config = this.config?.servers[serverName];
      if (!config) continue;
      
      info.push({
        serverName,
        config,
        status: client.getStatus(),
        tools: client.getTools(),
        error: client.getLastError(),
      });
    }
    
    return info;
  }

  /**
   * Get list of connected servers
   */
  getConnectedServers(): string[] {
    const connected: string[] = [];
    
    for (const [serverName, client] of this.clients) {
      if (client.getStatus() === 'connected') {
        connected.push(serverName);
      }
    }
    
    return connected;
  }

  /**
   * Get list of failed servers
   */
  getFailedServers(): string[] {
    const failed: string[] = [];
    
    for (const [serverName, client] of this.clients) {
      const status = client.getStatus();
      if (status === 'error' || status === 'disconnected') {
        failed.push(serverName);
      }
    }
    
    return failed;
  }

  /**
   * Clear all clients and configuration
   */
  clear(): void {
    this.disconnectAll().catch(error => {
      logger.error('Error clearing MCP clients', { error: error.message });
    });
    this.clients.clear();
    this.config = null;
  }

  /**
   * Get configuration
   */
  getConfig(): MCPConfig | null {
    return this.config;
  }
}