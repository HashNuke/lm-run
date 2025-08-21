import * as fs from 'fs';
import * as path from 'path';
import { globalConfigDir } from './config';
import { v7 as uuidv7 } from 'uuid';
import type { ProviderConfig } from './providers';
import type { SessionType } from './handlers/types';

export interface TranscriptEntry {
  id: string;
  timestamp: string;
  type: 'session-start' | 'step' | 'input' | 'output' | 'error';
  data: any;
}

// Unified session configuration for both runtime and transcript storage
export interface SessionConfig {
  // Session mode
  sessionType: 'run' | 'stream' | 'chat';
  
  // Provider selection (which provider/model to use)
  provider: string;
  model: string;
  
  // Provider configuration object (from architecture.md)
  providerConfig?: string; // JSON string of provider configurations
  
  // Tool configuration
  yolo?: boolean;
  allowedTools?: string[];
  denyedTools?: string[];
  
  // MCP configuration
  mcpConfig?: string; // JSON string of MCP server config
  
  // Prompts
  initialPrompt?: string; // The 'p' field from architecture.md
  systemPrompt?: string;
}

/**
 * Helper to map SessionType to SessionConfig sessionType
 */
export function getSessionType(sessionType: SessionType): SessionConfig['sessionType'] {
  // Now they're the same, so just return directly
  return sessionType;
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