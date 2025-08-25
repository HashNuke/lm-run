import type { InputHandler, OutputHandler, UnifiedHandler } from "./types";
import type { SessionType } from "./types";
import { UserInputHandler, StreamInputHandler, NullInputHandler } from "./input";
import { UserOutputHandler, StreamOutputHandler, StdOutHandler } from "./output";
import { UnifiedTerminalKitHandler } from "./unified-terminalkit-handler";

export interface SessionHandlers {
  inputHandler: InputHandler;
  outputHandler: OutputHandler;
  unifiedHandler?: UnifiedHandler;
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
        const unifiedHandler = new UnifiedTerminalKitHandler();
        return {
          inputHandler: unifiedHandler,
          outputHandler: unifiedHandler,
          unifiedHandler: unifiedHandler,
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
