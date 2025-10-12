import { tool } from 'ai';
import { z } from 'zod';
import { readFile, writeFile } from 'fs/promises';

export const editTool = tool({
  description: 'Edit a file by replacing old_string with new_string',
  parameters: z.object({
    filepath: z.string().describe('The path to the file to edit'),
    old_string: z.string().describe('The text to find and replace'),
    new_string: z.string().describe('The text to replace with')
  }),
  execute: async ({ filepath, old_string, new_string }) => {
    try {
      // Read the current file contents
      const contents = await readFile(filepath, 'utf-8');
      
      // Check if old_string exists
      if (!contents.includes(old_string)) {
        return {
          success: false,
          error: `String "${old_string}" not found in file`,
          filepath
        };
      }

      // Replace the string
      const newContents = contents.replace(old_string, new_string);
      
      // Write back to file
      await writeFile(filepath, newContents, 'utf-8');
      
      return {
        success: true,
        message: `Successfully edited ${filepath}`,
        filepath,
        changes_made: 1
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