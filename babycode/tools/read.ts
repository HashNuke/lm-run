import { tool } from 'ai';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export const readTool = tool({
  description: 'Read file contents with line numbers using cat -n',
  parameters: z.object({
    filepath: z.string().describe('The path to the file to read')
  }),
  execute: async ({ filepath }) => {
    try {
      const { stdout, stderr } = await execAsync(`cat -n "${filepath}"`, {
        timeout: 10000,
        maxBuffer: 1024 * 1024
      });

      if (stderr) {
        return {
          success: false,
          error: stderr,
          filepath
        };
      }

      return {
        success: true,
        contents: stdout,
        filepath
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message,
        filepath
      };
    }
  }
});