import { describe, it, expect, beforeEach, mock } from 'bun:test';
import { MCPToolWrapper, createMCPToolWrappers } from '../../src/mcp/tool-wrapper';
import { MCPClientManager } from '../../src/mcp/client-manager';
import type { MCPToolInfo } from '../../src/mcp/types';

describe('MCPToolWrapper', () => {
  let mockManager: any;

  beforeEach(() => {
    // Mock the MCPClientManager singleton
    mockManager = {
      callTool: mock(() => Promise.resolve({ content: 'Success' })),
    };
    
    // Replace getInstance with mock
    MCPClientManager.getInstance = mock(() => mockManager) as any;
  });

  describe('MCPToolWrapper class', () => {
    it('should create wrapper with correct properties', () => {
      const toolInfo: MCPToolInfo = {
        serverName: 'filesystem',
        toolName: 'read_file',
        globalName: 'mcp__filesystem__read_file',
        tool: {
          name: 'read_file',
          description: 'Read a file from the filesystem',
          inputSchema: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'File path' },
            },
            required: ['path'],
          },
        },
      };

      const wrapper = new MCPToolWrapper(toolInfo);
      
      expect(wrapper.name).toBe('mcp__filesystem__read_file');
      expect(wrapper.description).toBe('Read a file from the filesystem');
      expect(wrapper.kind).toBe('mcp');
      expect(wrapper.schema).toEqual(toolInfo.tool.inputSchema);
    });

    it('should use default description if not provided', () => {
      const toolInfo: MCPToolInfo = {
        serverName: 'test',
        toolName: 'test_tool',
        globalName: 'mcp__test__test_tool',
        tool: {
          name: 'test_tool',
          // No description
        },
      };

      const wrapper = new MCPToolWrapper(toolInfo);
      
      expect(wrapper.description).toBe('MCP tool: test_tool');
    });

    it('should execute tool successfully', async () => {
      const toolInfo: MCPToolInfo = {
        serverName: 'filesystem',
        toolName: 'read_file',
        globalName: 'mcp__filesystem__read_file',
        tool: {
          name: 'read_file',
        },
      };

      const wrapper = new MCPToolWrapper(toolInfo);
      const params = { path: '/test/file.txt' };
      const signal = new AbortController().signal;

      mockManager.callTool = mock(() => 
        Promise.resolve({ 
          content: 'File contents here' 
        })
      );

      const result = await wrapper.validateBuildAndExecute(params, signal);
      
      expect(result.error).toBeUndefined();
      expect(result.llmContent).toBe('File contents here');
      expect(mockManager.callTool).toHaveBeenCalledWith('filesystem', 'read_file', params);
    });

    it('should handle tool execution errors', async () => {
      const toolInfo: MCPToolInfo = {
        serverName: 'filesystem',
        toolName: 'read_file',
        globalName: 'mcp__filesystem__read_file',
        tool: {
          name: 'read_file',
        },
      };

      const wrapper = new MCPToolWrapper(toolInfo);
      const params = { path: '/test/file.txt' };
      const signal = new AbortController().signal;

      mockManager.callTool = mock(() => 
        Promise.reject(new Error('File not found'))
      );

      const result = await wrapper.validateBuildAndExecute(params, signal);
      
      expect(result.success).toBe(false);
      expect(result.error?.message).toBe('File not found');
      expect(result.error?.code).toBe('MCP_TOOL_ERROR');
      expect(result.llmContent).toContain('Error executing MCP tool');
    });

    it('should format content blocks correctly', async () => {
      const toolInfo: MCPToolInfo = {
        serverName: 'test',
        toolName: 'multi_content',
        globalName: 'mcp__test__multi_content',
        tool: {
          name: 'multi_content',
        },
      };

      const wrapper = new MCPToolWrapper(toolInfo);
      const params = {};
      const signal = new AbortController().signal;

      mockManager.callTool = mock(() => 
        Promise.resolve({
          content: [
            { type: 'text', text: 'Line 1' },
            { type: 'text', text: 'Line 2' },
            { type: 'image', mimeType: 'image/png' },
            { type: 'resource', resource: { text: 'Resource text' } },
            { type: 'resource_link', uri: 'http://example.com', title: 'Example' },
          ],
        })
      );

      const result = await wrapper.validateBuildAndExecute(params, signal);
      
      expect(result.error).toBeUndefined();
      expect(result.llmContent).toContain('Line 1');
      expect(result.llmContent).toContain('Line 2');
      expect(result.llmContent).toContain('[Image: image/png]');
      expect(result.llmContent).toContain('Resource text');
      expect(result.llmContent).toContain('[Resource Link: Example]');
    });

    it('should handle null response', async () => {
      const toolInfo: MCPToolInfo = {
        serverName: 'test',
        toolName: 'void_tool',
        globalName: 'mcp__test__void_tool',
        tool: {
          name: 'void_tool',
          inputSchema: {
            type: 'object' as const,
            properties: {},
          },
        },
      };

      const wrapper = new MCPToolWrapper(toolInfo);
      const params = {};
      const signal = new AbortController().signal;

      mockManager.callTool = mock(() => Promise.resolve(null));

      const result = await wrapper.validateBuildAndExecute(params, signal);
      
      expect(result.error).toBeUndefined();
      expect(result.llmContent).toBe('Tool executed successfully (no output)');
    });

    it('should handle string response', async () => {
      const toolInfo: MCPToolInfo = {
        serverName: 'test',
        toolName: 'string_tool',
        globalName: 'mcp__test__string_tool',
        tool: {
          name: 'string_tool',
          inputSchema: {
            type: 'object' as const,
            properties: {},
          },
        },
      };

      const wrapper = new MCPToolWrapper(toolInfo);
      const params = {};
      const signal = new AbortController().signal;

      mockManager.callTool = mock(() => Promise.resolve('Simple string response'));

      const result = await wrapper.validateBuildAndExecute(params, signal);
      
      expect(result.error).toBeUndefined();
      expect(result.llmContent).toBe('Simple string response');
    });

    it('should handle object response', async () => {
      const toolInfo: MCPToolInfo = {
        serverName: 'test',
        toolName: 'object_tool',
        globalName: 'mcp__test__object_tool',
        tool: {
          name: 'object_tool',
        },
      };

      const wrapper = new MCPToolWrapper(toolInfo);
      const params = {};
      const signal = new AbortController().signal;

      const responseObj = { key: 'value', nested: { prop: 123 } };
      mockManager.callTool = mock(() => Promise.resolve(responseObj));

      const result = await wrapper.validateBuildAndExecute(params, signal);
      
      expect(result.error).toBeUndefined();
      expect(result.llmContent).toBe(JSON.stringify(responseObj, null, 2));
    });
  });

  describe('createMCPToolWrappers', () => {
    it('should create wrappers for all tools', () => {
      const tools = new Map<string, MCPToolInfo>([
        ['mcp__fs__read', {
          serverName: 'fs',
          toolName: 'read',
          globalName: 'mcp__fs__read',
          tool: { 
            name: 'read',
            inputSchema: {
              type: 'object' as const,
              properties: {},
            },
          },
        }],
        ['mcp__fs__write', {
          serverName: 'fs',
          toolName: 'write',
          globalName: 'mcp__fs__write',
          tool: { 
            name: 'write',
            inputSchema: {
              type: 'object' as const,
              properties: {},
            },
          },
        }],
        ['mcp__github__create', {
          serverName: 'github',
          toolName: 'create',
          globalName: 'mcp__github__create',
          tool: { 
            name: 'create',
            inputSchema: {
              type: 'object' as const,
              properties: {},
            },
          },
        }],
      ]);

      const wrappers = createMCPToolWrappers(tools);
      
      expect(wrappers).toHaveLength(3);
      expect(wrappers[0].name).toBe('mcp__fs__read');
      expect(wrappers[1].name).toBe('mcp__fs__write');
      expect(wrappers[2].name).toBe('mcp__github__create');
      
      for (const wrapper of wrappers) {
        expect(wrapper.kind).toBe('mcp');
      }
    });

    it('should create empty array for empty map', () => {
      const tools = new Map<string, MCPToolInfo>();
      const wrappers = createMCPToolWrappers(tools);
      
      expect(wrappers).toHaveLength(0);
    });
  });
});