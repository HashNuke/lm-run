import type { IoHandler, SessionType } from "./types";
import { UserIoHandler } from "./io/user-io";
import { StreamIoHandler } from "./io/stream-io";
import { StdOutHandler } from "./io/stdout";
import { LogHandler } from "./io/log-handler";

export interface SessionHandlers {
  ioHandlers: IoHandler[];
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
          ioHandlers: [new UserIoHandler(), logHandler],
        };

      case 'run':
        return {
          ioHandlers: [new StdOutHandler(), logHandler],
        };

      case 'stream':
        return {
          ioHandlers: [new StreamIoHandler(), logHandler],
        };

      default:
        throw new Error(`Unknown session type: ${sessionType}`);
    }
  }
}
