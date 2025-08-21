import { InputHandler, OutputHandler } from "./types";
import type { SessionType } from "./types";
import { UserInputHandler, StreamInputHandler, NullInputHandler } from "./handlers/input";
import { UserOutputHandler, StreamOutputHandler, StdOutHandler } from "./handlers/output";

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
          outputHandler: new UserOutputHandler(),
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