/**
 * Tool system for lm-run
 * Exports all available tools and tool management utilities
 */

// Import all the AI SDK tools
import { Read } from './read.js';
import { Write } from './write.js';
import { Bash, BashOutput, KillBash } from './bash.js';
import { Grep } from './grep.js';
import { Glob } from './glob.js';
import { Ls } from './ls.js';
import { Edit } from './edit.js';
import { WebFetch } from './webfetch.js';
import { TodoWrite } from './todowrite.js';

// Import the registry at module level
import { ToolRegistry } from './registry.js';

// Global tool registry instance
export const toolRegistry = new ToolRegistry();

/**
 * Initialize and register all available tools
 */
export function initializeTools(): void {
  // Clear any existing tools
  toolRegistry.clearPermissions();

  // Register all AI SDK tools directly
  toolRegistry.register('Read', Read);
  toolRegistry.register('Write', Write);
  toolRegistry.register('Bash', Bash);
  toolRegistry.register('BashOutput', BashOutput);
  toolRegistry.register('KillBash', KillBash);
  toolRegistry.register('Grep', Grep);
  toolRegistry.register('Glob', Glob);
  toolRegistry.register('LS', Ls);
  toolRegistry.register('Edit', Edit);
  toolRegistry.register('WebFetch', WebFetch);
  toolRegistry.register('TodoWrite', TodoWrite);
}

