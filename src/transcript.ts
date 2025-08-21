import * as fs from 'fs';
import * as path from 'path';
import { globalConfigDir } from './config';
import type { SessionConfig } from './types';
import { v7 as uuidv7 } from 'uuid';
import type { ProviderConfig } from './types';

export interface TranscriptEntry {
  id: string;
  timestamp: string;
  type: 'session-start' | 'step' | 'input' | 'output' | 'error';
  data: any;
}


export interface StepData {
  stepType: string;
  finishReason?: string;
  usage?: any;
  text?: string;
  reasoning?: string;
  sources?: any[];
  files?: any[];
  toolCalls?: any[];
  toolResults?: any[];
}

export class TranscriptManager {
  private sessionId: string | null = null;
  private transcriptPath: string | null = null;
  private transcriptDir: string;

  constructor() {
    this.transcriptDir = path.join(globalConfigDir(), 'transcripts');
  }

  /**
   * Initialize a new session and create transcript file
   */
  async initializeSession(config: SessionConfig): Promise<string> {
    // Ensure transcript directory exists
    await this.ensureTranscriptDirectory();

    // Generate session ID and filename
    this.sessionId = uuidv7();
    const timestamp = this.getTimestamp();
    const filename = `${timestamp}-${this.sessionId}.jsonl`;
    this.transcriptPath = path.join(this.transcriptDir, filename);

    // Write session start entry
    await this.writeEntry({
      id: this.sessionId,
      timestamp: new Date().toISOString(),
      type: 'session-start',
      data: {
        sessionConfig: config,
        sessionId: this.sessionId
      }
    });

    return this.sessionId;
  }

  /**
   * Record a step completion using onStepFinish data
   */
  async recordStep(stepData: StepData): Promise<void> {
    if (!this.sessionId || !this.transcriptPath) {
      throw new Error('Session not initialized. Call initializeSession first.');
    }

    await this.writeEntry({
      id: this.sessionId,
      timestamp: new Date().toISOString(),
      type: 'step',
      data: stepData
    });
  }

  /**
   * Record user input
   */
  async recordInput(input: string): Promise<void> {
    if (!this.sessionId || !this.transcriptPath) {
      return; // Silent fail if session not initialized
    }

    await this.writeEntry({
      id: this.sessionId,
      timestamp: new Date().toISOString(),
      type: 'input',
      data: { content: input }
    });
  }

  /**
   * Record assistant output
   */
  async recordOutput(output: any): Promise<void> {
    if (!this.sessionId || !this.transcriptPath) {
      return; // Silent fail if session not initialized
    }

    await this.writeEntry({
      id: this.sessionId,
      timestamp: new Date().toISOString(),
      type: 'output',
      data: { content: output }
    });
  }

  /**
   * Record an error
   */
  async recordError(error: string | Error): Promise<void> {
    if (!this.sessionId || !this.transcriptPath) {
      return; // Silent fail if session not initialized
    }

    const errorData = typeof error === 'string' 
      ? { message: error }
      : { message: error.message, stack: error.stack };

    await this.writeEntry({
      id: this.sessionId,
      timestamp: new Date().toISOString(),
      type: 'error',
      data: errorData
    });
  }

  /**
   * Get the current session ID
   */
  getSessionId(): string | null {
    return this.sessionId;
  }

  /**
   * Get the transcript file path
   */
  getTranscriptPath(): string | null {
    return this.transcriptPath;
  }

  private async ensureTranscriptDirectory(): Promise<void> {
    try {
      await fs.promises.mkdir(this.transcriptDir, { recursive: true });
    } catch (error) {
      console.error(`Failed to create transcript directory: ${error}`);
      throw error;
    }
  }

  private async writeEntry(entry: TranscriptEntry): Promise<void> {
    if (!this.transcriptPath) {
      throw new Error('Transcript path not set');
    }

    const line = JSON.stringify(entry) + '\n';
    
    try {
      await fs.promises.appendFile(this.transcriptPath, line, 'utf8');
    } catch (error) {
      console.error(`Failed to write to transcript: ${error}`);
      throw error;
    }
  }

  private getTimestamp(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    
    return `${year}${month}${day}${hours}${minutes}${seconds}`;
  }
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
  return `${config.sessionType}-${config.provider}-${config.model}-${Date.now()}`;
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
export async function initializeTranscriptSession(config: SessionConfig): Promise<void> {
  await getOrCreateSessionState(config);
}

/**
 * Record a step completion
 */
export async function recordTranscriptStep(config: SessionConfig, stepData: StepData): Promise<void> {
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