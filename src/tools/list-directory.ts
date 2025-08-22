/**
 * List directory tool implementation for lm-run
 * Based on Gemini CLI list_directory tool
 */

import { promises as fs } from 'fs';
import path from 'path';
import { z } from 'zod';
import { BaseTool, BaseToolInvocation, ToolErrorType } from './types.js';
import type { ToolResult, ToolLocation } from './types.js';

export interface ListDirectoryToolParams {
  /**
   * The absolute path to the directory to list
   */
  absolute_path?: string;

  /**
   * Whether to include hidden files (starting with .)
   */
  include_hidden?: boolean;

  /**
   * Whether to show detailed information (like ls -l)
   */
  detailed?: boolean;
}

interface FileInfo {
  name: string;
  type: 'file' | 'directory' | 'symlink';
  size?: number;
  modified?: Date;
  permissions?: string;
}

class ListDirectoryToolInvocation extends BaseToolInvocation<ListDirectoryToolParams, ToolResult> {
  constructor(params: ListDirectoryToolParams) {
    super(params);
  }

  getDescription(): string {
    const absolutePath = (this.params && this.params.absolute_path) || process.cwd();
    const relativePath = absolutePath.replace(process.cwd(), '.');
    return `Listing directory ${relativePath}`;
  }

  override toolLocations(): ToolLocation[] {
    return [{ path: (this.params && this.params.absolute_path) || process.cwd() }];
  }

  async execute(_signal: AbortSignal): Promise<ToolResult> {
    try {
      // Use default path if not provided - handle case where params might be undefined
      const targetPath = (this.params && this.params.absolute_path) || process.cwd();

      // Check if path exists and is accessible
      await fs.access(targetPath, fs.constants.R_OK);

      // Check if it's a directory
      const stats = await fs.stat(targetPath);
      if (!stats.isDirectory()) {
        return {
          llmContent: 'Could not list directory because the provided path is not a directory.',
          returnDisplay: 'Error: Path is not a directory',
          error: {
            message: 'Path is not a directory',
            type: ToolErrorType.INVALID_TOOL_PARAMS,
          },
        };
      }

      // Read directory contents
      const entries = await fs.readdir(targetPath);

      // Filter hidden files if requested
      const filteredEntries = (this.params && this.params.include_hidden)
        ? entries
        : entries.filter(entry => !entry.startsWith('.'));

      // Get detailed information for each entry if requested
      const fileInfos: FileInfo[] = [];

      for (const entry of filteredEntries) {
        const entryPath = path.join(targetPath, entry);

        try {
          const entryStats = await fs.lstat(entryPath); // Use lstat to detect symlinks

          const fileInfo: FileInfo = {
            name: entry,
            type: entryStats.isDirectory() ? 'directory' :
                  entryStats.isSymbolicLink() ? 'symlink' : 'file',
          };

          if (this.params && this.params.detailed) {
            fileInfo.size = entryStats.size;
            fileInfo.modified = entryStats.mtime;
            fileInfo.permissions = this.formatPermissions(entryStats.mode);
          }

          fileInfos.push(fileInfo);
        } catch (error) {
          // If we can't stat a file, still include it but mark as inaccessible
          fileInfos.push({
            name: entry,
            type: 'file', // Default assumption
          });
        }
      }

      // Sort entries: directories first, then files, alphabetically within each group
      fileInfos.sort((a, b) => {
        if (a.type === 'directory' && b.type !== 'directory') return -1;
        if (a.type !== 'directory' && b.type === 'directory') return 1;
        return a.name.localeCompare(b.name);
      });

      // Generate output
      const dirName = path.basename(targetPath) || targetPath;
      const summary = `Listed ${fileInfos.length} items in ${dirName}`;

      let llmContent = `Directory listing for: ${targetPath}\n`;
      llmContent += `Total items: ${fileInfos.length}\n\n`;

      let returnDisplay = '';

      if (this.params && this.params.detailed) {
        // Detailed format
        llmContent += 'Type       Size       Modified                 Name\n';
        llmContent += '-----      ----       --------                 ----\n';

        for (const info of fileInfos) {
          const typeSymbol = info.type === 'directory' ? 'd' :
                           info.type === 'symlink' ? 'l' : '-';
          const size = info.size !== undefined ? this.formatSize(info.size) : '-';
          const modified = info.modified ? info.modified.toISOString().split('T')[0] : '-';

          llmContent += `${typeSymbol}          ${size.padStart(8)}   ${modified}   ${info.name}\n`;
        }

        returnDisplay = llmContent;
      } else {
        // Simple format
        const directories = fileInfos.filter(f => f.type === 'directory');
        const files = fileInfos.filter(f => f.type !== 'directory');

        if (directories.length > 0) {
          llmContent += `Directories (${directories.length}):\n`;
          directories.forEach(dir => {
            llmContent += `  ${dir.name}/\n`;
          });
          llmContent += '\n';
        }

        if (files.length > 0) {
          llmContent += `Files (${files.length}):\n`;
          files.forEach(file => {
            const suffix = file.type === 'symlink' ? ' -> (symlink)' : '';
            llmContent += `  ${file.name}${suffix}\n`;
          });
        }

        if (fileInfos.length === 0) {
          llmContent += 'Directory is empty.\n';
        }

        returnDisplay = fileInfos.map(f => {
          const prefix = f.type === 'directory' ? '📁 ' : '📄 ';
          return `${prefix}${f.name}`;
        }).join('\n');
      }

      return {
        summary,
        llmContent,
        returnDisplay,
      };

    } catch (error) {
      let errorType: ToolErrorType;
      let llmContent: string;

      if (error instanceof Error) {
        if (error.message.includes('ENOENT') || error.message.includes('no such file')) {
          errorType = ToolErrorType.FILE_NOT_FOUND;
          llmContent = 'Could not list directory because no directory was found at the specified path.';
        } else if (error.message.includes('EACCES') || error.message.includes('permission denied')) {
          errorType = ToolErrorType.PERMISSION_DENIED;
          llmContent = 'Could not list directory due to permission denied.';
        } else {
          errorType = ToolErrorType.READ_CONTENT_FAILURE;
          llmContent = `Could not list directory. ${error.message}`;
        }
      } else {
        errorType = ToolErrorType.READ_CONTENT_FAILURE;
        llmContent = 'Could not list directory due to unknown error.';
      }

      return {
        llmContent,
        returnDisplay: 'Error listing directory',
        error: {
          message: error instanceof Error ? error.message : String(error),
          type: errorType,
        },
      };
    }
  }

  private formatSize(bytes: number): string {
    if (bytes === 0) return '0B';

    const units = ['B', 'KB', 'MB', 'GB'];
    const k = 1024;
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return `${(bytes / Math.pow(k, i)).toFixed(1)}${units[i]}`;
  }

  private formatPermissions(mode: number): string {
    const perms = (mode & 0o777).toString(8);
    return perms;
  }
}

// Define the Zod schema for parameters
export const listDirectorySchema = z.object({
  absolute_path: z.string().optional().describe("The path to the directory to list (e.g., '/home/user/project' or 'src/components'). Both absolute and relative paths are supported. Relative paths will be resolved against the current working directory. If not provided, defaults to current working directory."),
  include_hidden: z.boolean().optional().describe('Optional: Whether to include hidden files and directories (those starting with .). Default is false.'),
  detailed: z.boolean().optional().describe('Optional: Whether to show detailed information including file sizes, modification dates, and permissions. Default is false.'),
});

export class ListDirectoryTool extends BaseTool<ListDirectoryToolParams, ToolResult> {
  static readonly Name = 'list_directory';

  constructor() {
    super(
      ListDirectoryTool.Name,
      'ListDirectory',
      `Lists the contents of a specified directory. Supports both absolute and relative paths. Can optionally include hidden files and detailed information about each entry.`,
      
      listDirectorySchema,
    );
  }

  getHint = (params: ListDirectoryToolParams): string => {
    return params.absolute_path || process.cwd();
  }

  protected override validateToolParams(params: ListDirectoryToolParams): string | null {
    // Default to current working directory if no path provided
    if (!params.absolute_path || params.absolute_path.trim() === '') {
      (params as any).absolute_path = process.cwd();
    } else {
      // Convert relative path to absolute path if needed
      if (!path.isAbsolute(params.absolute_path)) {
        (params as any).absolute_path = path.resolve(process.cwd(), params.absolute_path);
      }
    }

    return null;
  }

  protected buildInvocation(params: ListDirectoryToolParams): ListDirectoryToolInvocation {
    return new ListDirectoryToolInvocation(params);
  }
}
