import type { InputHandler, OutputHandler } from "./types";
import type { SessionType } from "./types";
import { UserInputHandler } from "./io/user-input";
import { StreamInputHandler } from "./io/stream-input";
import { NullInputHandler } from "./io/null-input";
import { UserOutputHandler } from "./io/user-output";
import { StreamOutputHandler } from "./io/stream-output";
import { StdOutHandler } from "./io/stdout";

export interface SessionHandlers {
  inputHandler: InputHandler;
  outputHandler: OutputHandler;
}

export class SessionFactory {
  /**
   * Create appropriate handlers based on session type
   *
   * Session types:
   * - 'chat': Interactive mode with UserInputHandler + UserOutputHandler
   * - 'run': Non-interactive with NullInputHandler + StdOutHandler
   * - 'stream': Streaming JSON with StreamInputHandler + StreamOutputHandler
   */
  static createSession(sessionType: SessionType): SessionHandlers {
    switch (sessionType) {
      case 'chat':
        return {
          inputHandler: new UserInputHandler(),
          outputHandler: new UserOutputHandler()
        };

      case 'run':
        return {
          inputHandler: new NullInputHandler(),
          outputHandler: new StdOutHandler(),
        };

      case 'stream':
        return {
          inputHandler: new StreamInputHandler(),
          outputHandler: new StreamOutputHandler(),
        };

      default:
        throw new Error(`Unknown session type: ${sessionType}`);
    }
  }
}
