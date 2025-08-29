/**
 * Tool system for lm-run
 * Exports all available tools and tool management utilities
 */

// Import all the AI SDK tools
import { Read } from './read';
import { Write } from './write';
import { Bash, BashOutput, KillBash } from './bash';
import { Grep } from './grep';
import { Glob } from './glob';
import { Ls } from './ls';
import { Edit } from './edit';
import { WebFetch } from './webfetch';
import { TodoWrite } from './todowrite';
import { Task } from './task';

// Import the registry at module level
import { ToolRegistry } from './registry';

// Global tool registry instance
export const toolRegistry = new ToolRegistry();

/**
 * Initialize and register all tool factories
 */
export function initializeToolFactories(): void {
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
  toolRegistry.registerFactory('Task', Task);
}

/**
 * @deprecated Use initializeToolFactories instead
 */
export function initializeTools(): void {
  initializeToolFactories();
}
