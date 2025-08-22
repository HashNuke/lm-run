import * as fs from 'fs';
import * as path from 'path';
import { globalConfigDir } from './config';
import type { SessionConfig } from './types';
import { v7 as uuidv7 } from 'uuid';
import type { ProviderConfig } from './types';
import type { StepResult } from 'ai';

export interface TranscriptEntry {
  id: string;
  timestamp: string;
  type: 'session-start' | 'step' | 'input' | 'output' | 'error';
  data: any;
}

// Session state for transcript operations (internal use)
interface TranscriptSessionState {
  sessionId: string;
  transcriptPath: string;
}

// Cache for session states to avoid recreating sessions
const sessionStates = new Map<string, TranscriptSessionState>();

function getSessionKey(config: SessionConfig): string {
  // Create a unique key based on session characteristics
  // For backwards compatibility, use the legacy provider/model if available
  const provider = config.provider || 'unknown';
  const model = config.model || 'unknown';
  return `${config.sessionType}-${provider}-${model}-${Date.now()}`;
}

async function getOrCreateSessionState(config: SessionConfig): Promise<TranscriptSessionState> {
  const sessionKey = getSessionKey(config);

  if (sessionStates.has(sessionKey)) {
    return sessionStates.get(sessionKey)!;
  }

  const transcriptDir = path.join(globalConfigDir(), 'transcripts');

  // Ensure transcript directory exists
  await fs.promises.mkdir(transcriptDir, { recursive: true });

  // Generate session ID and filename
  const sessionId = uuidv7();
  const timestamp = getTimestamp();
  const filename = `${timestamp}-${sessionId}.jsonl`;
  const transcriptPath = path.join(transcriptDir, filename);

  const sessionState = { sessionId, transcriptPath };
  sessionStates.set(sessionKey, sessionState);

  // Write session start entry
  await writeTranscriptEntry(transcriptPath, {
    id: sessionId,
    timestamp: new Date().toISOString(),
    type: 'session-start',
    data: {
      sessionConfig: config,
      sessionId: sessionId
    }
  });

  return sessionState;
}

/**
 * Initialize a new transcript session
 */
export async function initializeTranscript(config: SessionConfig): Promise<void> {
  await getOrCreateSessionState(config);
}

/**
 * Record a step completion
 */
export async function recordTranscriptStep(config: SessionConfig, stepData: StepResult<any>): Promise<void> {
  const session = await getOrCreateSessionState(config);
  await writeTranscriptEntry(session.transcriptPath, {
    id: session.sessionId,
    timestamp: new Date().toISOString(),
    type: 'step',
    data: stepData
  });
}

/**
 * Record user input
 */
export async function recordTranscriptInput(config: SessionConfig, input: string): Promise<void> {
  const session = await getOrCreateSessionState(config);
  await writeTranscriptEntry(session.transcriptPath, {
    id: session.sessionId,
    timestamp: new Date().toISOString(),
    type: 'input',
    data: { content: input }
  });
}

/**
 * Record assistant output
 */
export async function recordTranscriptOutput(config: SessionConfig, output: any): Promise<void> {
  const session = await getOrCreateSessionState(config);
  await writeTranscriptEntry(session.transcriptPath, {
    id: session.sessionId,
    timestamp: new Date().toISOString(),
    type: 'output',
    data: { content: output }
  });
}

/**
 * Record an error
 */
export async function recordTranscriptError(config: SessionConfig, error: string | Error): Promise<void> {
  const session = await getOrCreateSessionState(config);
  const errorData = typeof error === 'string'
    ? { message: error }
    : { message: error.message, stack: error.stack };

  await writeTranscriptEntry(session.transcriptPath, {
    id: session.sessionId,
    timestamp: new Date().toISOString(),
    type: 'error',
    data: errorData
  });
}

// Helper functions
async function writeTranscriptEntry(transcriptPath: string, entry: TranscriptEntry): Promise<void> {
  const line = JSON.stringify(entry) + '\n';

  try {
    await fs.promises.appendFile(transcriptPath, line, 'utf8');
  } catch (error) {
    console.error(`Failed to write to transcript: ${error}`);
    throw error;
  }
}

function getTimestamp(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');

  return `${year}${month}${day}${hours}${minutes}${seconds}`;
}
