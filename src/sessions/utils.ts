import type { ModelMessage } from 'ai';
import type { SessionConfig, IoHandler } from '../types';
import { readFileSync } from 'fs';
import { join } from 'path';

export async function callHandlers(
  context: any,
  handlers: IoHandler[],
  method: string,
  ...args: any[]
): Promise<any[]> {
  return Promise.all(
    handlers.map(handler => {
      if (method in handler && typeof handler[method] === 'function') {
        return (handler as any)[method](...args);
      }
      return undefined;
    })
  );
}

export function createInitMessages(config: SessionConfig): ModelMessage[] {
  const messages: ModelMessage[] = [
    {
      role: "system",
      content:
        config.systemPrompt ||
        `You are a helpful AI assistant that can use tools to help with various tasks. Be concise and helpful.
        You have access to various tools to perform actions.

        When you see fit, or when requested by the user,
        you can kickoff tasks using the Task tool to perform actions in a separate thread,
        and return the output to the main thread.
        `
    },
    {
      role: "system",
      content: `The current working directory is ${process.cwd()}`
    },
  ];

  // Add AGENTS.md content as a system message if it exists
  try {
    const agentsMdPath = join(process.cwd(), 'AGENTS.md');
    const agentsContent = readFileSync(agentsMdPath, 'utf-8');
    messages.push({
      role: "system",
      content: `Here is the AGENTS.md file contents for reference:\n\n${agentsContent}`
    });
  } catch (error) {
    // AGENTS.md doesn't exist or can't be read, which is fine - ignore silently
  }

  return messages;
}
