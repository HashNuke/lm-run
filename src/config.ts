import * as path from 'path';
import * as os from 'os';

export function globalConfigDir(): string {
  const envPath = process.env.LLMRUN_CONFIG_PATH;
  if (envPath) {
    return envPath;
  }
  return path.join(os.homedir(), '.llm-run');
}

