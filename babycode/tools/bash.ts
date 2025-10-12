import { tool } from 'ai';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export const bashTool = tool({
  description: 'Execute bash commands and return stdout and stderr',
  parameters: z.object({
    command: z.string().describe('The bash command to execute')
  }),
  execute: async ({ command }) => {
    try {
      const { stdout, stderr } = await execAsync(command, { 
        timeout: 30000,
        maxBuffer: 1024 * 1024 
      });
      
      return {
        success: true,
        stdout: stdout || '',
        stderr: stderr || '',
        command
      };
    } catch (error: any) {
      return {
        success: false,
        stdout: error.stdout || '',
        stderr: error.stderr || error.message,
        command,
        error: error.message
      };
    }
  }
});