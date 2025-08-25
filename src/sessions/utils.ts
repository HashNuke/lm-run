import type { OutputHandler, TranscriptPaths } from "../types";
import type { ModelMessage } from 'ai';
import type { SessionConfig } from '../types';
import { readFileSync } from 'fs';
import { join } from 'path';

export function displayTranscriptPaths(outputHandler: OutputHandler, transcriptPaths: TranscriptPaths) {
  outputHandler.publishOutput(`Transcript (HTML): ${transcriptPaths.htmlPath}`);
  outputHandler.publishOutput(`Transcript (JSONL): ${transcriptPaths.jsonlPath}`);
}

export function createInitMessages(config: SessionConfig): ModelMessage[] {
  const messages: ModelMessage[] = [
    {
      role: "system",
      content:
        config.systemPrompt ||
        "You are a helpful AI assistant that can use tools to help with various tasks. Be concise and helpful.",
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
