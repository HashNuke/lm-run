export interface InputHandler {
  readInput(): Promise<string | null>;
  close(): void;
}

export type TranscriptPaths = {
  jsonlPath: string; htmlPath: string
}

export interface OutputHandler {
  publishOutput(message: any): void;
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
}

// Model mode types
export type ModelMode = 'lite' | 'work' | 'think';

// Models configuration - either a single model or different models for each mode
export type ModelsConfig =
  | ModelConfig  // Single model for all operations
  | {
      lite: ModelConfig;
      work: ModelConfig;
      think: ModelConfig;
    };

// Unified session configuration for both runtime and transcript storage
export interface SessionConfig {
  // Session mode
  sessionType: 'run' | 'stream' | 'chat';

  // Model configuration - either single or multi-mode
  models: ModelsConfig;

  // Legacy fields for backwards compatibility (will be removed)
  provider: string;
  model: string;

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
