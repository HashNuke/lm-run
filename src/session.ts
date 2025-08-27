import type { InputHandler, OutputHandler } from "./types";
import type { SessionType } from "./types";
import { UserInputHandler } from "./io/user-input";
import { StreamInputHandler } from "./io/stream-input";
import { NullInputHandler } from "./io/null-input";
import { UserOutputHandler } from "./io/user-output";
import { StreamOutputHandler } from "./io/stream-output";
import { StdOutHandler } from "./io/stdout";
import { LogHandler } from "./io/log-handler";

export interface SessionHandlers {
  inputHandler: InputHandler;
  outputHandlers: OutputHandler[];
}

export class SessionFactory {
  /**
   * Create appropriate handlers based on session type
   *
   * Session types:
   * - 'chat': Interactive mode with UserInputHandler + UserOutputHandler + LogHandler
   * - 'run': Non-interactive with NullInputHandler + StdOutHandler + LogHandler
   * - 'stream': Streaming JSON with StreamInputHandler + StreamOutputHandler + LogHandler
   */
  static createSession(sessionType: SessionType, sessionId: string): SessionHandlers {
    const logHandler = new LogHandler(sessionId);
    
    switch (sessionType) {
      case 'chat':
        return {
          inputHandler: new UserInputHandler(),
          outputHandlers: [new UserOutputHandler(), logHandler]
        };

      case 'run':
        return {
          inputHandler: new NullInputHandler(),
          outputHandlers: [new StdOutHandler(), logHandler],
        };

      case 'stream':
        return {
          inputHandler: new StreamInputHandler(),
          outputHandlers: [new StreamOutputHandler(), logHandler],
        };

      default:
        throw new Error(`Unknown session type: ${sessionType}`);
    }
  }
}
