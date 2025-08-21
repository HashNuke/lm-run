/**
 * Write file tool implementation for llm-run
 * Based on Gemini CLI write_file tool
 */

import { promises as fs } from 'fs';
import path from 'path';
import { z } from 'zod';
import { BaseTool, BaseToolInvocation, ToolResult, ToolKind, ToolLocation, ToolErrorType } from './types.js';

export interface WriteFileToolParams {
  /**
   * The absolute path to the file to write
   */
  file_path: string;

  /**
   * The content to write to the file
   */
  content: string;
}

class WriteFileToolInvocation extends BaseToolInvocation<WriteFileToolParams, ToolResult> {
  constructor(params: WriteFileToolParams) {
    super(params);
  }

  getDescription(): string {
    const relativePath = this.params.file_path.replace(process.cwd(), '.');
    const lines = this.params.content.split('\n').length;
    return `Writing ${lines} lines to ${relativePath}`;
  }

  override toolLocations(): ToolLocation[] {
    return [{ path: this.params.file_path }];
  }

  async execute(_signal: AbortSignal): Promise<ToolResult> {
    try {
      // Ensure the directory exists
      const dir = path.dirname(this.params.file_path);
      await fs.mkdir(dir, { recursive: true });

      // Check if file already exists to determine if we're creating or overwriting
      let isNewFile = false;
      let originalSize = 0;
      
      try {
        const stats = await fs.stat(this.params.file_path);
        originalSize = stats.size;
      } catch {
        isNewFile = true;
      }

      // Write the file
      await fs.writeFile(this.params.file_path, this.params.content, 'utf-8');

      // Calculate metrics
      const newSize = Buffer.byteLength(this.params.content, 'utf-8');
      const lines = this.params.content.split('\n').length;
      const fileName = path.basename(this.params.file_path);
      
      const action = isNewFile ? 'Created' : 'Overwrote';
      const summary = `${action} ${fileName} with ${lines} lines (${newSize} bytes)`;

      let llmContent = `File written successfully.
Path: ${this.params.file_path}
Content: ${lines} lines, ${newSize} bytes`;

      if (!isNewFile) {
        llmContent += `\nPrevious size: ${originalSize} bytes`;
      }

      return {
        summary,
        llmContent,
        returnDisplay: `${action} file: ${fileName}`,
      };

    } catch (error) {
      let errorType: ToolErrorType;
      let llmContent: string;
      
      if (error instanceof Error) {
        if (error.message.includes('EACCES') || error.message.includes('permission denied')) {
          errorType = ToolErrorType.PERMISSION_DENIED;
          llmContent = 'Could not write file due to permission denied.';
        } else if (error.message.includes('ENOSPC') || error.message.includes('no space left')) {
          errorType = ToolErrorType.WRITE_CONTENT_FAILURE;
          llmContent = 'Could not write file due to insufficient disk space.';
        } else if (error.message.includes('ENOTDIR')) {
          errorType = ToolErrorType.INVALID_TOOL_PARAMS;
          llmContent = 'Could not write file because a component of the path is not a directory.';
        } else {
          errorType = ToolErrorType.WRITE_CONTENT_FAILURE;
          llmContent = `Could not write file. ${error.message}`;
        }
      } else {
        errorType = ToolErrorType.WRITE_CONTENT_FAILURE;
        llmContent = 'Could not write file due to unknown error.';
      }

      return {
        llmContent,
        returnDisplay: 'Error writing file',
        error: {
          message: error instanceof Error ? error.message : String(error),
          type: errorType,
        },
      };
    }
  }
}

// Define the Zod schema for parameters
export const writeFileSchema = z.object({
  file_path: z.string().describe("The absolute path to the file to write (e.g., '/home/user/project/file.txt'). Relative paths are not supported. You must provide an absolute path."),
  content: z.string().describe('The content to write to the file. This will replace any existing content.'),
});

export class WriteFileTool extends BaseTool<WriteFileToolParams, ToolResult> {
  static readonly Name = 'write_file';

  constructor() {
    super(
      WriteFileTool.Name,
      'WriteFile',
      `Writes content to a specified file. If the file exists, it will be overwritten. If the file doesn't exist, it will be created along with any necessary parent directories.`,
      ToolKind.Edit,
      writeFileSchema,
    );
  }

  protected override validateToolParams(params: WriteFileToolParams): string | null {
    if (!params.file_path || params.file_path.trim() === '') {
      return "The 'file_path' parameter must be non-empty.";
    }

    if (!path.isAbsolute(params.file_path)) {
      return `File path must be absolute, but was relative: ${params.file_path}. You must provide an absolute path.`;
    }

    if (params.content === undefined) {
      return "The 'content' parameter is required.";
    }

    return null;
  }

  protected buildInvocation(params: WriteFileToolParams): WriteFileToolInvocation {
    return new WriteFileToolInvocation(params);
  }
}