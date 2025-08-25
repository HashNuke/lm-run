import * as readline from "readline/promises";
import type { InputHandler } from "../types";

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
      const input = await this.rl.question(">> ");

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
