export interface InputHandler {
  readInput(): Promise<string | null>;
  close(): void;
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
  mcpConfig?: string; // JSON string or path to MCP server config
  
  // Prompts
  initialPrompt?: string; // The 'p' field from architecture.md
  systemPrompt?: string;
}


