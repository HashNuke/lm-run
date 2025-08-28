import { tool } from 'ai';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
import type { SessionContext } from '../types';

const execAsync = promisify(exec);

export const Ls = (context: SessionContext) => tool({
  description: 'Lists files and directories in a given path',
  inputSchema: z.object({
    path: z.string().describe('The absolute path to the directory to list (MUST be absolute; not relative path)'),
    ignore: z.array(z.string()).optional().describe('List of glob patterns to ignore'),
  }),
  execute: async ({ path, ignore = [] }) => {
    try {
      let cmd = `ls -la "${path}"`;

      const { stdout } = await execAsync(cmd);

      if (ignore.length === 0) {
        return { results: stdout };
      }

      // Filter out ignored patterns
      const lines = stdout.split('\n');
      const filteredLines = lines.filter(line => {
        const filename = line.split(/\s+/).pop();
        if (!filename) return true;

        return !ignore.some(pattern => {
          // Convert glob pattern to regex
          const regex = new RegExp(
            pattern
              .replace(/\./g, '\\.')
              .replace(/\*/g, '.*')
              .replace(/\?/g, '.')
          );
          return regex.test(filename);
        });
      });

      return { results: filteredLines.join('\n') };
    } catch (error) {
      return { results: `Error listing directory: ${error}` };
    }
  },
});
