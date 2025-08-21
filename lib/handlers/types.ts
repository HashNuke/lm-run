export interface InputHandler {
  readInput(): Promise<string | null>;
  close(): void;
}

export interface OutputHandler {
  publishOutput(message: any): void;
  close(): void;
}

export type SessionType = 'chat' | 'run' | 'stream';