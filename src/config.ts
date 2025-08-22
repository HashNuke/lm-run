import * as path from 'path';
import * as os from 'os';

export function globalConfigDir(): string {
  const envPath = process.env.LMRUN_CONFIG_PATH;
  if (envPath) {
    return envPath;
  }
  return path.join(os.homedir(), '.lm-run');
}
