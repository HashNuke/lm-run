import { describe, it, expect, beforeEach } from 'bun:test';
import { toolRegistry } from '../src/tools/registry';
import { initializeTools } from '../src/tools/index';

describe('Debug Commands', () => {
  beforeEach(() => {
    // Initialize tools for testing
    initializeTools();
    toolRegistry.clearPermissions();
  });

  describe('/lm-run:tools command', () => {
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

    it('should have various types of tools available', () => {
      toolRegistry.setYoloMode(true);

      const tools = toolRegistry.getAllTools();
      const toolNames = tools.map(t => t.name);

      // Should have read and write tools available
      expect(toolNames).toContain('read_file');
      expect(toolNames).toContain('write_file');

      // Should have other core tools
      expect(toolNames.some(name => name.includes('replace'))).toBe(true);
      expect(toolNames.some(name => name.includes('glob') || name.includes('search'))).toBe(true);

      // Should have at least a few tools
      expect(tools.length).toBeGreaterThan(3);
    });
  });

  describe('Command parsing', () => {
    it('should identify lm-run commands', () => {
      const commands = [
        '/lm-run:tools',
        '/lm-run:invalid',
        'not a command',
        'exit',
        '/exit',
      ];

      const isLlmRunCommand = (cmd: string) => cmd.startsWith('/lm-run:');

      expect(isLlmRunCommand(commands[0])).toBe(true);
      expect(isLlmRunCommand(commands[1])).toBe(true);
      expect(isLlmRunCommand(commands[2])).toBe(false);
      expect(isLlmRunCommand(commands[3])).toBe(false);
      expect(isLlmRunCommand(commands[4])).toBe(false);
    });
  });
});
