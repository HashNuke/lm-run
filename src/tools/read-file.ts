/**
 * Read file tool implementation for lm-run
 * Based on Gemini CLI read_file tool
 */

import { promises as fs } from 'fs';
import path from 'path';
import { z } from 'zod';
import { BaseTool, BaseToolInvocation, ToolLocation } from './types.js';

export interface ReadFileToolParams {
  /**
   * The absolute path to the file to read
   */
  absolute_path: string;

  /**
   * The line number to start reading from (optional)
   */
  offset?: number;

  /**
   * The number of lines to read (optional)
   */
  limit?: number;
}

class ReadFileToolInvocation extends BaseToolInvocation<ReadFileToolParams, ToolResult> {
  constructor(params: ReadFileToolParams) {
    super(params);
  }

  getDescription(): string {
    const relativePath = this.params.absolute_path.replace(process.cwd(), '.');
    return `Reading ${relativePath}`;
  }

  override toolLocations(): ToolLocation[] {
    return [{ path: this.params.absolute_path, line: this.params.offset }];
  }

  async execute(_signal: AbortSignal): Promise<ToolResult> {
    try {
      // Check if file exists and is readable
      await fs.access(this.params.absolute_path, fs.constants.R_OK);

      // Check if it's a file (not directory)
      const stats = await fs.stat(this.params.absolute_path);
      if (stats.isDirectory()) {
        return {
          llmContent: 'Could not read file because the provided path is a directory, not a file.',
          returnDisplay: 'Error: Path is a directory',
          error: {
            message: 'Path is a directory, not a file',
            type: ToolErrorType.INVALID_TOOL_PARAMS,
          },
        };
      }

      // Read file content
      const content = await fs.readFile(this.params.absolute_path, 'utf-8');
      const lines = content.split('\n');

      // Apply offset and limit if specified
      let displayLines = lines;
      let isTruncated = false;
      let linesShown: [number, number] | undefined;

      if (this.params.offset !== undefined || this.params.limit !== undefined) {
        const startLine = this.params.offset || 0;
        const endLine = this.params.limit ? startLine + this.params.limit : lines.length;

        if (startLine >= lines.length) {
          return {
            llmContent: `Offset ${startLine} is beyond the end of the file (${lines.length} lines)`,
            returnDisplay: 'Error: Offset beyond file end',
            error: {
              message: 'Offset beyond file end',
              type: ToolErrorType.INVALID_TOOL_PARAMS,
            },
          };
        }

        displayLines = lines.slice(startLine, endLine);
        isTruncated = endLine < lines.length;
        linesShown = [startLine + 1, Math.min(endLine, lines.length)];
      }

      // Check for binary content (basic heuristic)
      const displayContent = displayLines.join('\n');
      const isBinary = /[\x00-\x08\x0E-\x1F\x7F]/.test(displayContent);

      if (isBinary) {
        return {
          llmContent: 'File appears to contain binary data and cannot be displayed as text.',
          returnDisplay: 'Binary file detected',
          error: {
            message: 'Binary file cannot be read as text',
            type: ToolErrorType.READ_CONTENT_FAILURE,
          },
        };
      }

      // Format output
      let llmContent = displayContent;
      if (isTruncated && linesShown) {
        const nextOffset = linesShown[1];
        llmContent = `IMPORTANT: The file content has been truncated.
Status: Showing lines ${linesShown[0]}-${linesShown[1]} of ${lines.length} total lines.
Action: To read more of the file, use offset: ${nextOffset} in a subsequent read_file call.

--- FILE CONTENT (truncated) ---
${displayContent}`;
      }

      const fileSize = stats.size;
      const summary = `Read ${displayLines.length} lines from ${path.basename(this.params.absolute_path)} (${fileSize} bytes)`;

      return {
        summary,
        llmContent,
        returnDisplay: displayContent,
      };

    } catch (error) {
      let errorType: ToolErrorType;
      let llmContent: string;

      if (error instanceof Error) {
        if (error.message.includes('ENOENT') || error.message.includes('no such file')) {
          errorType = ToolErrorType.FILE_NOT_FOUND;
          llmContent = 'Could not read file because no file was found at the specified path.';
        } else if (error.message.includes('EACCES') || error.message.includes('permission denied')) {
          errorType = ToolErrorType.PERMISSION_DENIED;
          llmContent = 'Could not read file due to permission denied.';
        } else {
          errorType = ToolErrorType.READ_CONTENT_FAILURE;
          llmContent = `Could not read file. ${error.message}`;
        }
      } else {
        errorType = ToolErrorType.READ_CONTENT_FAILURE;
        llmContent = 'Could not read file due to unknown error.';
      }

      return {
        llmContent,
        returnDisplay: 'Error reading file',
        error: {
          message: error instanceof Error ? error.message : String(error),
          type: errorType,
        },
      };
    }
  }
}

// Define the Zod schema for parameters
export const readFileSchema = z.object({
  absolute_path: z.string().describe("The path to the file to read (e.g., '/home/user/project/file.txt' or 'src/index.js'). Both absolute and relative paths are supported. Relative paths will be resolved against the current working directory."),
  offset: z.number().optional().describe("Optional: For text files, the 0-based line number to start reading from. Requires 'limit' to be set. Use for paginating through large files."),
  limit: z.number().optional().describe("Optional: For text files, maximum number of lines to read. Use with 'offset' to paginate through large files. If omitted, reads the entire file."),
});

export class ReadFileTool extends BaseTool<ReadFileToolParams, ToolResult> {
  static readonly Name = 'read_file';

  constructor() {
    super(
      ReadFileTool.Name,
      'ReadFile',
      `Reads and returns the content of a specified file. Supports both absolute and relative paths. If the file is large, the content will be truncated. The tool's response will clearly indicate if truncation has occurred and will provide details on how to read more of the file using the 'offset' and 'limit' parameters. Handles text files only.`,
      
      readFileSchema,  // Use Zod schema directly
    );
  }

  getHint = (params: ReadFileToolParams): string => {
    return params.absolute_path || '';
  }

  protected override validateToolParams(params: ReadFileToolParams): string | null {
    if (!params.absolute_path || params.absolute_path.trim() === '') {
      return "The 'absolute_path' parameter must be non-empty.";
    }

    // Convert relative path to absolute path if needed
    if (!path.isAbsolute(params.absolute_path)) {
      params.absolute_path = path.resolve(process.cwd(), params.absolute_path);
    }

    if (params.offset !== undefined && params.offset < 0) {
      return 'Offset must be a non-negative number';
    }

    if (params.limit !== undefined && params.limit <= 0) {
      return 'Limit must be a positive number';
    }

    return null;
  }

  protected buildInvocation(params: ReadFileToolParams): ReadFileToolInvocation {
    return new ReadFileToolInvocation(params);
  }
}
