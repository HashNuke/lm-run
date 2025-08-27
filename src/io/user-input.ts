import * as readline from "readline/promises";
import type { InputHandler } from "../types";
import { getAnsiColor, theme } from '../theme';

/**
 * UserInputHandler - Interactive input from user via stdin
 * Used for 'chat' session type
 */
export class UserInputHandler implements InputHandler {
  private rl: readline.Interface;
  private isPaused: boolean = false;
  private escKeyListener?: (data: Buffer) => void;
  private originalRawMode: boolean = false;

  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    
    // Handle SIGINT at the readline level to exit gracefully
    this.rl.on('SIGINT', () => {
      console.log('\nGoodbye!');
      process.exit(0);
    });
  }

  pauseInput(): void {
    if (!this.isPaused) {
      this.isPaused = true;
    }
  }

  resumeInput(): void {
    if (this.isPaused) {
      this.rl.resume();
      this.isPaused = false;
    }
  }

  enableEscapeDetection(onEscape: () => void): void {
    // Clean up any existing listener first
    this.disableEscapeDetection();
    
    this.escKeyListener = (data: Buffer) => {
      // Check if ESC key was pressed (keycode 27)
      if (data.length === 1 && data[0] === 27) {
        onEscape();
      }
    };

    // Store original raw mode state
    this.originalRawMode = process.stdin.isRaw || false;
    
    // Enable raw mode to capture individual keystrokes
    if (process.stdin.setRawMode) {
      process.stdin.setRawMode(true);
    }
    
    process.stdin.on('data', this.escKeyListener);
  }

  disableEscapeDetection(): void {
    if (this.escKeyListener) {
      process.stdin.off('data', this.escKeyListener);
      this.escKeyListener = undefined;
      
      // Restore original raw mode state
      if (process.stdin.setRawMode) {
        process.stdin.setRawMode(this.originalRawMode);
      }
    }
  }

  async readInput(): Promise<string | null> {
    try {
      // Create colored prompt using theme colors
      const promptColor = getAnsiColor(theme.promptSymbol);
      const resetColor = '\x1b[0m';
      const input = await this.rl.question(`\n${promptColor}>> ${resetColor}`);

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
    this.disableEscapeDetection();
    this.rl.close();
  }
}
