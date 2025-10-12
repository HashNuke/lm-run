import type { ModelMessage } from "ai";
import * as fs from 'fs';
import * as path from 'path';
import { globalConfigDir } from '../config';

const TRANSCRIPT_DIR = path.join(globalConfigDir(), 'transcripts');

export interface SessionLoadResult {
  messages: ModelMessage[];
  totalMessages: number;
}

/**
 * Load messages from an existing session transcript
 * @param sessionId - The session ID to load from
 * @param messageCount - Optional number of messages to load (loads all if not specified)
 * @returns Promise resolving to the loaded messages and total count
 */
export async function loadSessionMessages(sessionId: string, messageCount?: number): Promise<SessionLoadResult> {
  const transcriptPath = path.join(TRANSCRIPT_DIR, `${sessionId}.jsonl`);
  
  if (!fs.existsSync(transcriptPath)) {
    throw new Error(`Session ${sessionId} not found. Transcript file does not exist: ${transcriptPath}`);
  }

  const fileContent = fs.readFileSync(transcriptPath, 'utf-8');
  const lines = fileContent.trim().split('\n').filter(line => line.trim());
  
  const allMessages: ModelMessage[] = [];
  
  for (const line of lines) {
    try {
      const parsed = JSON.parse(line);
      
      // Handle different transcript formats
      if (parsed.message && typeof parsed.message === 'object') {
        // New format: each line has a .message property containing the ModelMessage
        allMessages.push(parsed.message);
      } else if (Array.isArray(parsed)) {
        // Old format: array of messages per line
        allMessages.push(...parsed);
      } else if (parsed.role) {
        // Direct ModelMessage format
        allMessages.push(parsed);
      }
    } catch (error) {
      console.warn(`Warning: Failed to parse transcript line: ${line.substring(0, 100)}...`);
    }
  }
  
  const totalMessages = allMessages.length;
  
  if (totalMessages === 0) {
    throw new Error(`Session ${sessionId} has no messages`);
  }
  
  // Return requested number of messages or all messages if not specified
  const messages = messageCount ? allMessages.slice(0, messageCount) : allMessages;
  
  return {
    messages,
    totalMessages
  };
}