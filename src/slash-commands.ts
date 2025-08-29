import { toolRegistry } from "./tools/index.js";
import { logger } from "./logger";

export interface SlashCommandResult {
  handled: boolean;
  response?: string;
  shouldExit?: boolean;
}

export function handleSlashCommand(input: string): SlashCommandResult {
  const trimmed = input.trim();

  // Check for help command
  if (trimmed === '/help' || trimmed === 'help') {
    return {
      handled: true,
      response: `Available commands:
  lm-run:tools         - List all available tools
  lm-run:tool <name>   - Show details for a specific tool
  /help               - Show this help message
  /exit               - Exit the application`
    };
  }

  // Check for special commands
  if (trimmed === '/lm-run:tools') {
    const tools = toolRegistry.getAllTools();
    const toolNames = tools.map(t => t.name).sort();

    logger.info('Listing available tools', { count: toolNames.length });

    return {
      handled: true,
      response: `Available tools (${toolNames.length}):\n${toolNames.map(name => `  - ${name}`).join('\n')}`
    };
  }

  if (trimmed.startsWith('/lm-run:tool ')) {
    const toolName = trimmed.substring('lm-run:tool '.length).trim();

    if (!toolName) {
      return {
        handled: true,
        response: 'Usage: lm-run:tool <tool-name>\n\nUse "lm-run:tools" to see available tools.'
      };
    }

    const tool = toolRegistry.getAllTools().find(t => t.name === toolName);

    if (!tool) {
      const availableTools = toolRegistry.getAllTools().map(t => t.name).sort();
      return {
        handled: true,
        response: `Tool "${toolName}" not found.\n\nAvailable tools:\n${availableTools.map(name => `  - ${name}`).join('\n')}`
      };
    }

    logger.info('Showing tool info', { toolName });

    const schema = tool.schema;
    const description = tool.description || 'No description available';

    return {
      handled: true,
      response: `Tool: ${toolName}\n\nDescription:\n${description}\n\nInput Schema:\n${JSON.stringify(schema, null, 2)}`
    };
  }

  // Check for exit commands
  if (trimmed === 'exit' || trimmed === '/exit') {
    logger.info('Exit command received');
    return {
      handled: true,
      response: 'Goodbye!',
      shouldExit: true
    };
  }

  return { handled: false };
}
