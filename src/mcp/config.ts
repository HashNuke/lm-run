import { readFile } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';
import { existsSync } from 'fs';
import type { MCPConfig, MCPServerConfig, MCPTransportType } from './types.js';
import { logger } from '../logger.js';

export class MCPConfigLoader {
  private static instance: MCPConfigLoader;
  private config: MCPConfig | null = null;

  private constructor() {}

  static getInstance(): MCPConfigLoader {
    if (!MCPConfigLoader.instance) {
      MCPConfigLoader.instance = new MCPConfigLoader();
    }
    return MCPConfigLoader.instance;
  }

  /**
   * Load MCP configuration from file or string
   */
  async loadConfig(configPathOrString?: string): Promise<MCPConfig | null> {
    if (!configPathOrString) {
      // Try to find config in default locations
      const configPath = await this.findConfigFile();
      if (!configPath) {
        logger.debug('No MCP configuration found');
        return null;
      }
      configPathOrString = configPath;
    }

    try {
      let configData: string;
      
      // Check if it's a file path or JSON string
      if (configPathOrString.startsWith('{')) {
        configData = configPathOrString;
      } else {
        configData = await readFile(configPathOrString, 'utf-8');
      }

      const rawConfig = JSON.parse(configData);
      this.config = this.parseConfig(rawConfig);
      
      logger.info('MCP configuration loaded', { 
        servers: Object.keys(this.config.servers) 
      });
      
      return this.config;
    } catch (error: any) {
      logger.error('Failed to load MCP configuration', { error: error.message });
      throw new Error(`Failed to load MCP configuration: ${error.message}`);
    }
  }

  /**
   * Find MCP config file in default locations
   */
  private async findConfigFile(): Promise<string | null> {
    const locations = [
      // Project-specific
      join(process.cwd(), '.tava', 'mcpServers.json'),
      join(process.cwd(), '.llm-run', 'mcpServers.json'),
      join(process.cwd(), 'mcpServers.json'),
      // Global
      join(homedir(), '.tava', 'mcpServers.json'),
      join(homedir(), '.llm-run', 'mcpServers.json'),
    ];

    for (const location of locations) {
      if (existsSync(location)) {
        logger.debug('Found MCP config file', { location });
        return location;
      }
    }

    return null;
  }

  /**
   * Parse and validate raw config
   */
  private parseConfig(raw: any): MCPConfig {
    if (!raw.servers || typeof raw.servers !== 'object') {
      throw new Error('Invalid MCP config: missing or invalid servers field');
    }

    const config: MCPConfig = { servers: {} };

    for (const [name, serverConfig] of Object.entries(raw.servers)) {
      config.servers[name] = this.parseServerConfig(name, serverConfig as any);
    }

    return config;
  }

  /**
   * Parse individual server configuration
   */
  private parseServerConfig(name: string, raw: any): MCPServerConfig {
    const config: MCPServerConfig = {
      name,
      transport: raw.transport as MCPTransportType,
      timeout: raw.timeout || 60000, // 60 seconds default
    };

    // Validate transport type
    if (!['stdio', 'http', 'sse'].includes(config.transport)) {
      throw new Error(`Invalid transport type for server ${name}: ${config.transport}`);
    }

    // Parse transport-specific config
    switch (config.transport) {
      case 'stdio':
        if (!raw.command) {
          throw new Error(`Server ${name}: stdio transport requires 'command' field`);
        }
        config.command = raw.command;
        config.args = raw.args || [];
        config.env = this.processEnvironmentVariables(raw.env || {});
        break;

      case 'http':
      case 'sse':
        if (!raw.url) {
          throw new Error(`Server ${name}: ${config.transport} transport requires 'url' field`);
        }
        config.url = this.processEnvironmentVariable(raw.url);
        config.headers = this.processEnvironmentVariables(raw.headers || {});
        break;
    }

    return config;
  }

  /**
   * Process environment variables in config values
   */
  private processEnvironmentVariables(obj: Record<string, string>): Record<string, string> {
    const result: Record<string, string> = {};
    
    for (const [key, value] of Object.entries(obj)) {
      result[key] = this.processEnvironmentVariable(value);
    }
    
    return result;
  }

  /**
   * Replace ${VAR_NAME} with environment variable value
   */
  private processEnvironmentVariable(value: string): string {
    return value.replace(/\$\{([^}]+)\}/g, (match, varName) => {
      const envValue = process.env[varName];
      if (!envValue) {
        logger.warn(`Environment variable ${varName} not found`);
        return match;
      }
      return envValue;
    });
  }

  /**
   * Get loaded configuration
   */
  getConfig(): MCPConfig | null {
    return this.config;
  }

  /**
   * Get server configuration by name
   */
  getServerConfig(name: string): MCPServerConfig | null {
    return this.config?.servers[name] || null;
  }

  /**
   * Clear loaded configuration
   */
  clearConfig(): void {
    this.config = null;
  }
}