import type { StreamTextResult, ToolSet } from "ai";

export type TranscriptPaths = {
  jsonlPath: string; htmlPath: string
}

export interface MCPStatus {
  connected: string[];
  failed: string[];
  initializationError?: string;
}

export interface ToolValidation {
  invalid: string[];
  errors: string[];
  warnings: string[];
}

export interface ToolConfig {
  total: number;
  allowed: number;
  yoloMode: boolean;
  allowedTools?: string[];
  validation?: ToolValidation;
}

export interface SessionContext {
  id: string;
  sessionType: SessionType;
  config: SessionConfig;  // Original configuration preserved
  model: any;  // The initialized language model
  transcriptPaths?: TranscriptPaths;
  mcpStatus?: MCPStatus;
  toolConfig?: ToolConfig;
}

export interface IoHandler {
  // input
  readInput?(): Promise<string | null>;
  pauseInput?(): void;
  resumeInput?(): void;

  // output
  intro?(context: SessionContext): void | Promise<void>;
  handleOutput?(message: any): void | Promise<void>;
  handleTurnStart?(abortController?: AbortController): void | Promise<void>;
  handleTurnEnd?(): void | Promise<void>;
  handleStreamResult?(turnResult: StreamTextResult<ToolSet, never>): Promise<void>;
  handleError?(error: any): void | Promise<void>;
  handleInterruption?(): void | Promise<void>;
  showGoodbye?(): void | Promise<void>;

  close?(): void;
}

export type SessionType = 'chat' | 'run' | 'stream';

export interface ProviderConfig {
  provider: string;
  model: string;
}

// Model configuration for a single model
export interface ModelConfig {
  provider: string;
  model: string;
  config?: Record<string, any>; // Provider-specific configuration
}

// Model mode types
export type ModelMode = 'lite' | 'work' | 'think';

// Models configuration - either a single model or different models for each mode
export interface ModelsConfig {
  lite: ModelConfig;
  work: ModelConfig;
  think: ModelConfig;
}

// Unified session configuration for both runtime and transcript storage
export interface SessionConfig {
  // Session mode
  sessionType: 'run' | 'stream' | 'chat';

  // Model configuration - either single or multi-mode
  models: ModelsConfig;

  // Provider configuration object (from architecture.md)
  providerConfig?: string; // JSON string of provider configurations

  // Tool configuration
  yolo?: boolean;
  allowedTools?: string[];
  denyedTools?: string[];

  // MCP configuration
  mcpConfig?: string; // JSON string or path to MCP server config

  // Prompts
  initialPrompt?: string; // The 'p' field from architecture.md
  systemPrompt?: string;

  // Fork configuration
  forkConfig?: {
    sessionId: string;
    messageCount?: number; // undefined means load all messages
  };
}
