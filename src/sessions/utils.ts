import type { OutputHandler, TranscriptPaths } from "../types";
import type { ModelMessage } from 'ai';
import type { SessionConfig } from '../types';

export function displayTranscriptPaths(outputHandler: OutputHandler, transcriptPaths: TranscriptPaths) {
  outputHandler.publishOutput(`Transcript (HTML): ${transcriptPaths.htmlPath}`);
  outputHandler.publishOutput(`Transcript (JSONL): ${transcriptPaths.jsonlPath}`);
}

export function createInitMessages(config: SessionConfig): ModelMessage[] {
  return [
    {
      role: "system",
      content:
        config.systemPrompt ||
        "You are a helpful AI assistant that can use tools to help with various tasks. Be concise and helpful.",
    },
  ];
}
