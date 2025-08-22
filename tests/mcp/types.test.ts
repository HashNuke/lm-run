import { describe, it, expect } from 'bun:test';
import { 
  formatMCPToolName, 
  parseMCPToolName, 
  isMCPTool,
  MCPServerStatus,
  MCPTransportType
} from '../../src/mcp/types';

describe('MCP Types', () => {
  describe('formatMCPToolName', () => {
    it('should format MCP tool names correctly', () => {
      expect(formatMCPToolName('filesystem', 'read_file')).toBe('mcp__filesystem__read_file');
      expect(formatMCPToolName('github', 'create_issue')).toBe('mcp__github__create_issue');
      expect(formatMCPToolName('server-123', 'tool_456')).toBe('mcp__server-123__tool_456');
    });
  });

  describe('parseMCPToolName', () => {
    it('should parse valid MCP tool names', () => {
      expect(parseMCPToolName('mcp__filesystem__read_file')).toEqual({
        serverName: 'filesystem',
        toolName: 'read_file',
      });
      
      expect(parseMCPToolName('mcp__github__create_issue')).toEqual({
        serverName: 'github',
        toolName: 'create_issue',
      });
    });

    it('should return null for invalid MCP tool names', () => {
      expect(parseMCPToolName('read_file')).toBeNull();
      expect(parseMCPToolName('mcp__')).toBeNull();
      expect(parseMCPToolName('mcp__server')).toBeNull();
      expect(parseMCPToolName('mcp__server__')).toBeNull();
      expect(parseMCPToolName('mcp__server__tool__extra')).toBeNull();
    });

    it('should handle non-MCP tool names', () => {
      expect(parseMCPToolName('write_file')).toBeNull();
      expect(parseMCPToolName('glob')).toBeNull();
      expect(parseMCPToolName('')).toBeNull();
    });
  });

  describe('isMCPTool', () => {
    it('should identify MCP tools correctly', () => {
      expect(isMCPTool('mcp__filesystem__read_file')).toBe(true);
      expect(isMCPTool('mcp__github__create_issue')).toBe(true);
      expect(isMCPTool('mcp__anything__goes')).toBe(true);
    });

    it('should identify non-MCP tools correctly', () => {
      expect(isMCPTool('read_file')).toBe(false);
      expect(isMCPTool('write_file')).toBe(false);
      expect(isMCPTool('glob')).toBe(false);
      expect(isMCPTool('')).toBe(false);
      expect(isMCPTool('mcpread_file')).toBe(false);
    });
  });

  describe('Enums', () => {
    it('should have correct MCPServerStatus values', () => {
      expect(MCPServerStatus.DISCONNECTED).toBe(MCPServerStatus.DISCONNECTED);
      expect(MCPServerStatus.CONNECTING).toBe(MCPServerStatus.CONNECTING);
      expect(MCPServerStatus.CONNECTED).toBe(MCPServerStatus.CONNECTED);
      expect(MCPServerStatus.ERROR).toBe(MCPServerStatus.ERROR);
    });

    it('should have correct MCPTransportType values', () => {
      expect(MCPTransportType.STDIO).toBe(MCPTransportType.STDIO);
      expect(MCPTransportType.HTTP).toBe(MCPTransportType.HTTP);
      expect(MCPTransportType.SSE).toBe(MCPTransportType.SSE);
    });
  });
});