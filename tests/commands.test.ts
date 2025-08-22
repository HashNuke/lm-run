import { describe, it, expect, beforeEach } from 'bun:test';
import { toolRegistry } from '../src/tools/registry';
import { initializeTools } from '../src/tools/index';

describe('Debug Commands', () => {
  beforeEach(() => {
    // Initialize tools for testing
    initializeTools();
    toolRegistry.clearPermissions();
  });

  describe('/llm-run:tools command', () => {
    it('should handle tools command with no allowed tools', () => {
      const tools = toolRegistry.getAllTools();
      const allowedTools = tools.filter(tool => toolRegistry.isToolAllowed(tool.name));
      
      expect(allowedTools).toHaveLength(0);
      expect(tools.length).toBeGreaterThan(0);
    });

    it('should handle tools command with specific allowed tools', () => {
      toolRegistry.setAllowedTools(['read_file', 'write_file']);
      
      const tools = toolRegistry.getAllTools();
      const allowedTools = tools.filter(tool => toolRegistry.isToolAllowed(tool.name));
      
      expect(allowedTools).toHaveLength(2);
      expect(allowedTools.map(t => t.name)).toContain('read_file');
      expect(allowedTools.map(t => t.name)).toContain('write_file');
    });

    it('should handle tools command in YOLO mode', () => {
      toolRegistry.setYoloMode(true);
      
      const tools = toolRegistry.getAllTools();
      const allowedTools = tools.filter(tool => toolRegistry.isToolAllowed(tool.name));
      
      expect(allowedTools).toHaveLength(tools.length);
    });

    it('should group tools by kind', () => {
      toolRegistry.setYoloMode(true);
      
      const tools = toolRegistry.getAllTools();
      const toolsByKind = new Map<string, typeof tools>();
      
      for (const tool of tools) {
        if (!toolsByKind.has(tool.kind)) {
          toolsByKind.set(tool.kind, []);
        }
        toolsByKind.get(tool.kind)!.push(tool);
      }
      
      // Should have at least read and edit kinds
      expect(toolsByKind.has('read')).toBe(true);
      expect(toolsByKind.has('edit')).toBe(true);
      
      // Each kind should have at least one tool
      for (const [kind, kindTools] of toolsByKind) {
        expect(kindTools.length).toBeGreaterThan(0);
      }
    });
  });

  describe('Command parsing', () => {
    it('should identify llm-run commands', () => {
      const commands = [
        '/llm-run:tools',
        '/llm-run:invalid',
        'not a command',
        'exit',
        '/exit',
      ];
      
      const isLlmRunCommand = (cmd: string) => cmd.startsWith('/llm-run:');
      
      expect(isLlmRunCommand(commands[0])).toBe(true);
      expect(isLlmRunCommand(commands[1])).toBe(true);
      expect(isLlmRunCommand(commands[2])).toBe(false);
      expect(isLlmRunCommand(commands[3])).toBe(false);
      expect(isLlmRunCommand(commands[4])).toBe(false);
    });
  });
});