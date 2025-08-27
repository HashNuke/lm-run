import type { StreamTextResult, ToolSet } from "ai";

export interface InputHandler {
  readInput(): Promise<string | null>;
  close(): void;
}

export type TranscriptPaths = {
  jsonlPath: string; htmlPath: string
}

export interface OutputHandler {
  publishOutput(message: any): void | Promise<void>;
  streamOutput?(textStream: AsyncIterable<string>): Promise<void>;
  handleStreamResult?(turnResult: StreamTextResult<ToolSet, never>): Promise<void>;
  close(): void;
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
}
