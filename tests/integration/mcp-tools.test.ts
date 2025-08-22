import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { toolRegistry } from '../../src/tools/registry';
import { initializeTools } from '../../src/tools/index';
import { MCPClientManager } from '../../src/mcp/client-manager';
import { MCPConfigLoader } from '../../src/mcp/config';
import type { MCPToolInfo } from '../../src/mcp/types';

describe('MCP Tools Integration', () => {
  beforeEach(() => {
    // Initialize built-in tools
    initializeTools();
    
    // Clear any existing MCP configuration
    MCPClientManager.getInstance().clear();
    MCPConfigLoader.getInstance().clearConfig();
  });

  afterEach(() => {
    // Clean up
    MCPClientManager.getInstance().clear();
    MCPConfigLoader.getInstance().clearConfig();
  });

  describe('Tool Registry with MCP', () => {
    it('should validate built-in tools correctly', async () => {
      const validation = await toolRegistry.validateAllowedTools([
        'read_file',
        'write_file',
        'glob',
        'invalid_tool',
      ]);

      expect(validation.valid).toContain('read_file');
      expect(validation.valid).toContain('write_file');
      expect(validation.valid).toContain('glob');
      expect(validation.invalid).toContain('invalid_tool');
      expect(validation.errors).toContain('Built-in tool \'invalid_tool\' not found');
    });

    it('should validate MCP tool names without server config', async () => {
      const validation = await toolRegistry.validateAllowedTools([
        'mcp__filesystem__read_file',
        'mcp__github__create_issue',
      ]);

      expect(validation.invalid).toContain('mcp__filesystem__read_file');
      expect(validation.invalid).toContain('mcp__github__create_issue');
      expect(validation.errors).toContain(
        'MCP server \'filesystem\' not configured for tool: mcp__filesystem__read_file'
      );
      expect(validation.errors).toContain(
        'MCP server \'github\' not configured for tool: mcp__github__create_issue'
      );
    });

    it('should validate invalid MCP tool name format', async () => {
      const validation = await toolRegistry.validateAllowedTools([
        'mcp__',
        'mcp__server',
        'mcp__server__',
        'mcp__server__tool__extra',
      ]);

      expect(validation.invalid).toHaveLength(4);
      for (const invalid of validation.invalid) {
        expect(validation.errors.some(e => 
          e.includes(`Invalid MCP tool name format: ${invalid}`)
        )).toBe(true);
      }
    });

    it('should register and unregister MCP tools', async () => {
      const mcpTools = new Map<string, MCPToolInfo>([
        ['mcp__test__tool1', {
          serverName: 'test',
          toolName: 'tool1',
          globalName: 'mcp__test__tool1',
          tool: { 
            name: 'tool1',
            description: 'Test tool 1',
          },
        }],
        ['mcp__test__tool2', {
          serverName: 'test',
          toolName: 'tool2',
          globalName: 'mcp__test__tool2',
          tool: { 
            name: 'tool2',
            description: 'Test tool 2',
          },
        }],
      ]);

      // Register MCP tools
      await toolRegistry.registerMCPTools('test', mcpTools);

      // Check tools are available
      expect(toolRegistry.isToolAvailable('mcp__test__tool1')).toBe(true);
      expect(toolRegistry.isToolAvailable('mcp__test__tool2')).toBe(true);
      
      const tool1 = toolRegistry.getTool('mcp__test__tool1');
      expect(tool1).toBeDefined();
      expect(tool1?.description).toBe('Test tool 1');

      // Check stats
      const stats = toolRegistry.getStats();
      expect(stats.total).toBe(12); // 10 built-in tools + 2 MCP tools

      // Unregister tools
      toolRegistry.unregisterMCPTools('test');
      
      expect(toolRegistry.isToolAvailable('mcp__test__tool1')).toBe(false);
      expect(toolRegistry.isToolAvailable('mcp__test__tool2')).toBe(false);
    });

    it('should handle mixed tool validation', async () => {
      // Note: Without an actual MCP server connection, MCP tools will be marked as invalid
      // since validateAllowedTools checks if the server is configured via MCPClientManager
      
      const validation = await toolRegistry.validateAllowedTools([
        'read_file',              // valid built-in
        'invalid_builtin',        // invalid built-in
        'mcp__test__existing',    // invalid MCP (server not configured)
        'mcp__test__missing',     // invalid MCP (server not configured)
        'mcp__invalid',           // invalid MCP format
      ]);

      expect(validation.valid).toContain('read_file');
      expect(validation.invalid).toContain('invalid_builtin');
      expect(validation.invalid).toContain('mcp__test__existing');
      expect(validation.invalid).toContain('mcp__test__missing');
      expect(validation.invalid).toContain('mcp__invalid');
      
      // Check error messages
      expect(validation.errors.some(e => e.includes('Built-in tool \'invalid_builtin\' not found'))).toBe(true);
      expect(validation.errors.some(e => e.includes('MCP server \'test\' not configured'))).toBe(true);
      expect(validation.errors.some(e => e.includes('Invalid MCP tool name format'))).toBe(true);
    });
  });

  describe('Tool Execution with Permissions', () => {
    it('should respect allowed tools list', () => {
      toolRegistry.setAllowedTools(['read_file', 'write_file']);
      
      expect(toolRegistry.isToolAllowed('read_file')).toBe(true);
      expect(toolRegistry.isToolAllowed('write_file')).toBe(true);
      expect(toolRegistry.isToolAllowed('glob')).toBe(false);
      expect(toolRegistry.isToolAllowed('mcp__test__tool')).toBe(false);
    });

    it('should allow all tools in YOLO mode', () => {
      toolRegistry.setYoloMode(true);
      
      expect(toolRegistry.isToolAllowed('read_file')).toBe(true);
      expect(toolRegistry.isToolAllowed('any_tool')).toBe(true);
      expect(toolRegistry.isToolAllowed('mcp__test__tool')).toBe(true);
    });

    it('should get correct tool schemas for AI SDK', () => {
      toolRegistry.setAllowedTools(['read_file', 'write_file']);
      
      const schemas = toolRegistry.getAISDKToolSchemas();
      
      expect(Object.keys(schemas)).toContain('read_file');
      expect(Object.keys(schemas)).toContain('write_file');
      expect(Object.keys(schemas)).not.toContain('glob');
    });
  });

  describe('MCP Configuration Loading', () => {
    it('should handle missing MCP configuration gracefully', async () => {
      const manager = MCPClientManager.getInstance();
      
      // Initialize with no config
      await manager.initialize();
      
      expect(manager.getConfig()).toBeNull();
      expect(manager.getAllTools().size).toBe(0);
      expect(manager.getConnectedServers()).toHaveLength(0);
    });

    it('should parse and validate MCP configuration', async () => {
      const configJson = JSON.stringify({
        servers: {
          test1: {
            transport: 'stdio',
            command: 'echo',
            args: ['test'],
          },
          test2: {
            transport: 'sse',
            url: 'http://localhost:3000/mcp',
          },
        },
      });

      const manager = MCPClientManager.getInstance();
      await manager.initialize(configJson);
      
      const config = manager.getConfig();
      expect(config).not.toBeNull();
      expect(Object.keys(config?.servers || {})).toHaveLength(2);
      expect(config?.servers.test1.transport).toBe('stdio');
      expect(config?.servers.test2.transport).toBe('sse');
    });
  });
});