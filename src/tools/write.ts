import { tool } from 'ai';
import { z } from 'zod';
import { writeFileSync } from 'fs';
import type { SessionContext } from '../types';

export const Write = (context: SessionContext) => tool({
  description: 'Writes a file to the local filesystem. The file path to write to must be absolute path',
  inputSchema: z.object({
    file_path: z.string().describe('The absolute path to the file to write (MUST be absolute path; not relative path)'),
    content: z.string().describe('The content to write to the file'),
  }),
  execute: async ({ file_path, content }) => {
    try {
      writeFileSync(file_path, content, 'utf-8');
      return { results: `Successfully wrote file: ${file_path}` };
    } catch (error) {
      return { results: `Error writing file: ${error}` };
    }
  },
});
