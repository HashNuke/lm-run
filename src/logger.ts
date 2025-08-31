import { Logger, type ILogObj } from 'tslog';
import * as fs from 'fs';
import * as path from 'path';
import { globalConfigDir } from './config';
import { v4 as uuidv4 } from 'uuid';
import { VERSION } from './info';
import type { LanguageModelUsage, ModelMessage } from 'ai';

const LOG_DIR = path.join(globalConfigDir(), 'logs')
const TRANSCRIPT_DIR = path.join(globalConfigDir(), 'transcripts')
const GLOBAL_LOG_FILE = path.join(globalConfigDir(), 'lm-run.log')

if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

if (!fs.existsSync(globalConfigDir())) {
  fs.mkdirSync(globalConfigDir(), { recursive: true });
}

const globalFileStream = fs.createWriteStream(GLOBAL_LOG_FILE, { flags: 'a' });

interface LoggerConfig {
  isInteractive?: boolean;
  sessionId?: string;
}

// Map to store session-specific loggers
const sessionLoggers = new Map<string, Logger<ILogObj>>();

export function createLogger(config: LoggerConfig = {}): Logger<ILogObj> {
  const { isInteractive = false, sessionId } = config;

  const logger = new Logger<ILogObj>({
    name: sessionId ? `lm-run-${sessionId}` : 'lm-run',
    minLevel: process.env.DEBUG ? 0 : 3,
    type: isInteractive ? 'pretty' : 'hidden', // Use hidden to disable console output completely
    prettyLogTemplate: '{{yyyy}}-{{mm}}-{{dd}} {{hh}}:{{MM}}:{{ss}} {{logLevelName}} ',
    prettyErrorTemplate: '\n{{errorName}} {{errorMessage}}\n{{errorStack}}',
    prettyErrorStackTemplate: '  {{fileName}}:{{lineNumber}}:{{columnNumber}}\n',
    prettyErrorParentNamesSeparator: ' <- ',
    prettyErrorLoggerNameDelimiter: ':',
    stylePrettyLogs: isInteractive,
    prettyLogTimeZone: 'local',
    hideLogPositionForProduction: true,
  });

  // Always attach global log file transport
  logger.attachTransport((logObj) => {
    const logString = JSON.stringify(logObj) + '\n';
    globalFileStream.write(logString);
  });

  // If sessionId is provided, also log to session-specific file
  if (sessionId) {
    const sessionLogFile = path.join(LOG_DIR, `${sessionId}.log`);
    const sessionFileStream = fs.createWriteStream(sessionLogFile, { flags: 'a' });

    logger.attachTransport((logObj) => {
      const logString = JSON.stringify(logObj) + '\n';
      sessionFileStream.write(logString);
    });
  }

  if (isInteractive) {
    logger.attachTransport((logObj) => {
      const { msg, _meta, ...args } = logObj;
      const argsStr = Object.keys(args).length > 0 ? ` ${JSON.stringify(args)}` : '';
      console.log(`[${_meta?.logLevelName}] ${msg}${argsStr}`);
    });
  }

  return logger;
}

// Create or get session-specific logger
export function getSessionLogger(sessionId: string, isInteractive: boolean = false): Logger<ILogObj> {
  const key = `${sessionId}-${isInteractive}`;

  if (!sessionLoggers.has(key)) {
    const logger = createLogger({ isInteractive, sessionId });
    sessionLoggers.set(key, logger);
  }

  return sessionLoggers.get(key)!;
}

// Custom session log entry interface
interface SessionLogEntry {
  parentUuid?: string;
  cwd: string;
  sessionId: string;
  version: string;
  gitBranch: string;
  timestamp: string;
  uuid: string;
  requestId?: string;
  message: ModelMessage;
  toolUseResult?: any;
}

// Get git branch
function getGitBranch(): string {
  try {
    const result = require('child_process').execSync('git rev-parse --abbrev-ref HEAD', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    });
    return result.trim();
  } catch {
    return 'unknown';
  }
}

// Get package version
function getVersion(): string {
  return VERSION.toString();
}

export function transcriptPath(sessionId: string): string {
  return path.join(TRANSCRIPT_DIR, `${sessionId}.jsonl`);
}

export function logToTranscript(sessionId: string, messages: ModelMessage[]) {
  const file = transcriptPath(sessionId);

  let logEntries: string[] = []
  for (const message of messages) {
    const logEntry = JSON.stringify(message);
    logEntries.push(logEntry);
  }

  try {
    const logString = logEntries.join("\n")
    fs.appendFileSync(file, logString, 'utf8');
  } catch (error) {
    console.error(`Failed to write transcript log: ${error}`);
  }
}

// Session-specific logging function with custom format
export function logSessionMessage(
  sessionId: string,
  message: ModelMessage,
  options: {
    parentUuid?: string;
    requestId?: string;
    messageId?: string;
    model?: string;
    stopReason?: string | null;
    stopSequences?: string[];
    toolUseResult?: any;
  } = {}
): void {
  let sessionLogFile = path.join(LOG_DIR, `${sessionId}.log`);
  if (destination == 'transcript') {
    sessionLogFile = transcriptPath(sessionId);
  }


  const logEntry: SessionLogEntry = {
    parentUuid: options.parentUuid,
    cwd: process.cwd(),
    sessionId,
    version: getVersion(),
    gitBranch: getGitBranch(),
    timestamp: new Date().toISOString(),
    uuid: uuidv4(),
    requestId: options.requestId,
    message: message
  };

  const logString = JSON.stringify(logEntry) + '\n';

  try {
    fs.appendFileSync(sessionLogFile, logString, 'utf8');
  } catch (error) {
    console.error(`Failed to write session log: ${error}`);
  }
}

// Default logger that only writes to file (no console output)
export const logger = createLogger({ isInteractive: false });
