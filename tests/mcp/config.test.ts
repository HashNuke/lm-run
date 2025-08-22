import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { MCPConfigLoader } from '../../src/mcp/config';
import { writeFile, rm, mkdir } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';

describe('MCPConfigLoader', () => {
  let configLoader: MCPConfigLoader;
  let tempDir: string;

  beforeEach(async () => {
    configLoader = MCPConfigLoader.getInstance();
    configLoader.clearConfig();
    
    // Create a temp directory for test files
    tempDir = join(tmpdir(), `mcp-config-test-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });
  });

  afterEach(async () => {
    // Clean up temp directory
    await rm(tempDir, { recursive: true, force: true });
  });

  describe('loadConfig', () => {
    it('should load config from JSON string', async () => {
      const configJson = JSON.stringify({
        servers: {
          filesystem: {
            transport: 'stdio',
            command: 'npx',
            args: ['@modelcontextprotocol/server-filesystem'],
            env: {
              API_KEY: 'test-key',
            },
          },
        },
      });

      const config = await configLoader.loadConfig(configJson);
      
      expect(config).not.toBeNull();
      expect(config?.servers.filesystem).toBeDefined();
      expect(config?.servers.filesystem.transport).toBe('stdio');
      expect(config?.servers.filesystem.command).toBe('npx');
      expect(config?.servers.filesystem.args).toEqual(['@modelcontextprotocol/server-filesystem']);
      expect(config?.servers.filesystem.env?.API_KEY).toBe('test-key');
    });

    it('should load config from file path', async () => {
      const configPath = join(tempDir, 'mcpServers.json');
      const configData = {
        servers: {
          github: {
            transport: 'sse',
            url: 'https://api.github.com/mcp',
            headers: {
              Authorization: 'Bearer token123',
            },
          },
        },
      };

      await writeFile(configPath, JSON.stringify(configData));

      const config = await configLoader.loadConfig(configPath);
      
      expect(config).not.toBeNull();
      expect(config?.servers.github).toBeDefined();
      expect(config?.servers.github.transport).toBe('sse');
      expect(config?.servers.github.url).toBe('https://api.github.com/mcp');
      expect(config?.servers.github.headers?.Authorization).toBe('Bearer token123');
    });

    it('should process environment variables', async () => {
      // Set environment variable
      process.env.TEST_API_KEY = 'secret-key-123';
      process.env.TEST_URL = 'https://test.example.com';

      const configJson = JSON.stringify({
        servers: {
          test: {
            transport: 'sse',
            url: '${TEST_URL}/mcp',
            headers: {
              'X-API-Key': '${TEST_API_KEY}',
            },
          },
        },
      });

      const config = await configLoader.loadConfig(configJson);
      
      expect(config?.servers.test.url).toBe('https://test.example.com/mcp');
      expect(config?.servers.test.headers?.['X-API-Key']).toBe('secret-key-123');

      // Clean up
      delete process.env.TEST_API_KEY;
      delete process.env.TEST_URL;
    });

    it('should validate transport types', async () => {
      const invalidConfig = JSON.stringify({
        servers: {
          invalid: {
            transport: 'invalid-transport',
          },
        },
      });

      await expect(configLoader.loadConfig(invalidConfig)).rejects.toThrow(
        'Invalid transport type'
      );
    });

    it('should require command for stdio transport', async () => {
      const invalidConfig = JSON.stringify({
        servers: {
          stdio_server: {
            transport: 'stdio',
            // missing command
          },
        },
      });

      await expect(configLoader.loadConfig(invalidConfig)).rejects.toThrow(
        'stdio transport requires \'command\' field'
      );
    });

    it('should require url for http/sse transport', async () => {
      const invalidConfig = JSON.stringify({
        servers: {
          sse_server: {
            transport: 'sse',
            // missing url
          },
        },
      });

      await expect(configLoader.loadConfig(invalidConfig)).rejects.toThrow(
        'sse transport requires \'url\' field'
      );
    });

    it('should handle multiple servers', async () => {
      const configJson = JSON.stringify({
        servers: {
          filesystem: {
            transport: 'stdio',
            command: 'fs-server',
          },
          github: {
            transport: 'sse',
            url: 'https://github.com/mcp',
          },
          local: {
            transport: 'http',
            url: 'http://localhost:3000',
          },
        },
      });

      const config = await configLoader.loadConfig(configJson);
      
      expect(Object.keys(config?.servers || {})).toHaveLength(3);
      expect(config?.servers.filesystem).toBeDefined();
      expect(config?.servers.github).toBeDefined();
      expect(config?.servers.local).toBeDefined();
    });

    it('should set default timeout', async () => {
      const configJson = JSON.stringify({
        servers: {
          test: {
            transport: 'stdio',
            command: 'test',
          },
        },
      });

      const config = await configLoader.loadConfig(configJson);
      
      expect(config?.servers.test.timeout).toBe(60000); // Default 60 seconds
    });

    it('should use custom timeout', async () => {
      const configJson = JSON.stringify({
        servers: {
          test: {
            transport: 'stdio',
            command: 'test',
            timeout: 30000,
          },
        },
      });

      const config = await configLoader.loadConfig(configJson);
      
      expect(config?.servers.test.timeout).toBe(30000);
    });
  });

  describe('getServerConfig', () => {
    it('should get server config by name', async () => {
      const configJson = JSON.stringify({
        servers: {
          test1: { transport: 'stdio', command: 'cmd1' },
          test2: { transport: 'sse', url: 'http://test2' },
        },
      });

      await configLoader.loadConfig(configJson);
      
      const test1 = configLoader.getServerConfig('test1');
      expect(test1?.command).toBe('cmd1');
      
      const test2 = configLoader.getServerConfig('test2');
      expect(test2?.url).toBe('http://test2');
      
      const nonExistent = configLoader.getServerConfig('test3');
      expect(nonExistent).toBeNull();
    });
  });

  describe('clearConfig', () => {
    it('should clear loaded configuration', async () => {
      const configJson = JSON.stringify({
        servers: { test: { transport: 'stdio', command: 'test' } },
      });

      await configLoader.loadConfig(configJson);
      expect(configLoader.getConfig()).not.toBeNull();
      
      configLoader.clearConfig();
      expect(configLoader.getConfig()).toBeNull();
    });
  });
});