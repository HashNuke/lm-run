import { tool } from 'ai';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export const Grep = tool({
  description: 'Searches for a pattern using grep in files',
  inputSchema: z.object({
    pattern: z.string().describe('The pattern to search for'),
    path: z.string().optional().describe('Path to search in (defaults to current directory)'),
    include: z.string().optional().describe('File pattern to include (e.g., "*.ts")'),
    case_sensitive: z.boolean().optional().describe('Case sensitive search'),
  }),
  execute: async ({ pattern, path = '.', include, case_sensitive = false }) => {
    try {
      let cmd = 'grep -rn';

      if (!case_sensitive) cmd += 'i';
      if (include) cmd += ` --include="${include}"`;

      cmd += ` "${pattern}" "${path}"`;

      const { stdout } = await execAsync(cmd);
      return { results: stdout || 'No matches found' };
    } catch (error) {
      return { results: 'No matches found' };
    }
  },
});
