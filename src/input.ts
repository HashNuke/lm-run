import * as readline from "readline/promises";
import type { InputHandler } from "./types";

/**
 * UserInputHandler - Interactive input from user via stdin
 * Used for 'chat' session type
 */
export class UserInputHandler implements InputHandler {
  private rl: readline.Interface;

  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
  }

  async readInput(): Promise<string | null> {
    try {
      const input = await this.rl.question("🔥 ");
      
      if (input.toLowerCase() === "exit" || input === "/exit") {
        return null;
      }
      
      if (!input.trim()) {
        return this.readInput(); // Skip empty inputs and ask again
      }
      
      return input.trim();
    } catch (error) {
      // Handle Ctrl+C
      return null;
    }
  }

  close(): void {
    this.rl.close();
  }
}

/**
 * StreamInputHandler - JSON stream input from stdin
 * Used for 'stream' session type
 */
export class StreamInputHandler implements InputHandler {
  private buffer: string = "";
  private closed: boolean = false;

  constructor() {
    process.stdin.setEncoding('utf8');
  }

  async readInput(): Promise<string | null> {
    if (this.closed) return null;

    return new Promise((resolve) => {
      const onData = (chunk: string) => {
        this.buffer += chunk;
        
        // Try to parse complete JSON objects from buffer
        const lines = this.buffer.split('\n');
        
        for (let i = 0; i < lines.length - 1; i++) {
          const line = lines[i]?.trim();
          if (line) {
            try {
              const parsed = JSON.parse(line);
              // Remove processed line from buffer
              this.buffer = lines.slice(i + 1).join('\n');
              
              // Clean up listeners
              process.stdin.removeListener('data', onData);
              process.stdin.removeListener('end', onEnd);
              
              // Return the prompt from JSON
              resolve(parsed.prompt || parsed.message || parsed.content || null);
              return;
            } catch (e) {
              // Not valid JSON yet, continue buffering
            }
          }
        }
      };

      const onEnd = () => {
        this.closed = true;
        process.stdin.removeListener('data', onData);
        resolve(null);
      };

      process.stdin.on('data', onData);
      process.stdin.once('end', onEnd);
    });
  }

  close(): void {
    this.closed = true;
  }
}

/**
 * NullInputHandler - No input, used for single prompt execution
 * Used for 'run' session type
 */
export class NullInputHandler implements InputHandler {
  async readInput(): Promise<string | null> {
    return null;
  }

  close(): void {
    // Nothing to close
  }
}