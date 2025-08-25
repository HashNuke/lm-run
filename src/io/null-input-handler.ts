import * as readline from "readline/promises";
import type { InputHandler } from "../types";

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
