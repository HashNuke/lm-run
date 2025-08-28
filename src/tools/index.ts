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
 * Initialize and register all tool factories
 */
export function initializeToolFactories(): void {
  // Clear any existing tools
  toolRegistry.clearPermissions();

  // Register all tool factories (they will be instantiated with session context later)
  toolRegistry.registerFactory('Read', Read);
  toolRegistry.registerFactory('Write', Write);
  toolRegistry.registerFactory('Bash', Bash);
  toolRegistry.registerFactory('BashOutput', BashOutput);
  toolRegistry.registerFactory('KillBash', KillBash);
  toolRegistry.registerFactory('Grep', Grep);
  toolRegistry.registerFactory('Glob', Glob);
  toolRegistry.registerFactory('LS', Ls);
  toolRegistry.registerFactory('Edit', Edit);
  toolRegistry.registerFactory('WebFetch', WebFetch);
  toolRegistry.registerFactory('TodoWrite', TodoWrite);
}

/**
 * @deprecated Use initializeToolFactories instead
 */
export function initializeTools(): void {
  initializeToolFactories();
}

