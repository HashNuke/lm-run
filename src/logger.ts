import { Logger, type ILogObj } from 'tslog';
import * as fs from 'fs';
import * as path from 'path';
import { globalConfigDir } from './config';

const LOG_DIR = globalConfigDir();
const LOG_FILE = path.join(LOG_DIR, 'lm-run.log');

if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

const fileStream = fs.createWriteStream(LOG_FILE, { flags: 'a' });

interface LoggerConfig {
  isInteractive?: boolean;
}

export function createLogger(config: LoggerConfig = {}): Logger<ILogObj> {
  const { isInteractive = false } = config;

  const logger = new Logger<ILogObj>({
    name: 'lm-run',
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

  logger.attachTransport((logObj) => {
    const logString = JSON.stringify(logObj) + '\n';
    fileStream.write(logString);
  });

  if (isInteractive) {
    logger.attachTransport((logObj) => {
      const { msg, _meta, ...args } = logObj;
      const argsStr = Object.keys(args).length > 0 ? ` ${JSON.stringify(args)}` : '';
      console.log(`[${_meta?.logLevelName}] ${msg}${argsStr}`);
    });
  }

  return logger;
}

// Default logger that only writes to file (no console output)
export const logger = createLogger({ isInteractive: false });
