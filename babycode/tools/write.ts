import { tool } from 'ai';
import { z } from 'zod';
import { writeFile } from 'fs/promises';

export const writeTool = tool({
  description: 'Write contents to a file',
  parameters: z.object({
    filepath: z.string().describe('The path where to write the file'),
    contents: z.string().describe('The contents to write to the file')
  }),
  execute: async ({ filepath, contents }) => {
    try {
      await writeFile(filepath, contents, 'utf-8');
      
      return {
        success: true,
        message: `Successfully wrote to ${filepath}`,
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