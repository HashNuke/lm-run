/**
 * Read many files tool implementation for llm-run
 * Based on Gemini CLI read_many_files tool
 */

import { promises as fs } from 'fs';
import path from 'path';
import { BaseTool, BaseToolInvocation, ToolResult, ToolKind, ToolLocation, ToolErrorType } from './types.js';

export interface ReadManyFilesToolParams {
  /**
   * Array of absolute file paths to read
   */
  file_paths: string[];

  /**
   * Optional glob pattern to filter files
   */
  glob_pattern?: string;

  /**
   * Maximum number of files to read
   */
  max_files?: number;

  /**
   * Maximum size per file in bytes
   */
  max_file_size?: number;
}

interface FileReadResult {
  path: string;
  success: boolean;
  content?: string;
  error?: string;
  size?: number;
  lines?: number;
}

class ReadManyFilesToolInvocation extends BaseToolInvocation<ReadManyFilesToolParams, ToolResult> {
  constructor(params: ReadManyFilesToolParams) {
    super(params);
  }

  getDescription(): string {
    const fileCount = this.params.file_paths.length;
    const maxFiles = this.params.max_files || fileCount;
    const actualCount = Math.min(fileCount, maxFiles);
    return `Reading ${actualCount} file${actualCount !== 1 ? 's' : ''}`;
  }

  override toolLocations(): ToolLocation[] {
    return this.params.file_paths.map(path => ({ path }));
  }

  async execute(_signal: AbortSignal): Promise<ToolResult> {
    try {
      const maxFiles = this.params.max_files || 50;
      const maxFileSize = this.params.max_file_size || 1024 * 1024; // 1MB default
      
      let filesToRead = this.params.file_paths.slice(0, maxFiles);
      
      // Apply glob filtering if specified
      if (this.params.glob_pattern) {
        const regex = this.globToRegex(this.params.glob_pattern);
        filesToRead = filesToRead.filter(filePath => {
          const fileName = path.basename(filePath);
          return regex.test(fileName);
        });
      }

      const results: FileReadResult[] = [];
      let totalSize = 0;
      let successCount = 0;
      
      for (const filePath of filesToRead) {
        try {
          // Validate path
          if (!path.isAbsolute(filePath)) {
            results.push({
              path: filePath,
              success: false,
              error: 'Path must be absolute',
            });
            continue;
          }

          // Check if file exists and get stats
          const stats = await fs.stat(filePath);
          
          if (stats.isDirectory()) {
            results.push({
              path: filePath,
              success: false,
              error: 'Path is a directory, not a file',
            });
            continue;
          }

          if (stats.size > maxFileSize) {
            results.push({
              path: filePath,
              success: false,
              error: `File too large (${stats.size} bytes, max: ${maxFileSize})`,
              size: stats.size,
            });
            continue;
          }

          // Read file content
          const content = await fs.readFile(filePath, 'utf-8');
          const lines = content.split('\n').length;
          
          results.push({
            path: filePath,
            success: true,
            content,
            size: stats.size,
            lines,
          });
          
          totalSize += stats.size;
          successCount++;

        } catch (error) {
          let errorMessage = 'Unknown error';
          
          if (error instanceof Error) {
            if (error.message.includes('ENOENT')) {
              errorMessage = 'File not found';
            } else if (error.message.includes('EACCES')) {
              errorMessage = 'Permission denied';
            } else if (error.message.includes('EISDIR')) {
              errorMessage = 'Path is a directory';
            } else {
              errorMessage = error.message;
            }
          }
          
          results.push({
            path: filePath,
            success: false,
            error: errorMessage,
          });
        }
      }

      // Generate summary
      const requestedCount = this.params.file_paths.length;
      const filteredCount = filesToRead.length;
      const failureCount = results.length - successCount;
      
      const summary = `Read ${successCount}/${requestedCount} files successfully (${totalSize} bytes total)`;
      
      // Generate LLM content
      let llmContent = `Multi-file read operation completed\n`;
      llmContent += `Files requested: ${requestedCount}\n`;
      
      if (this.params.glob_pattern) {
        llmContent += `Files after glob filter: ${filteredCount}\n`;
      }
      
      llmContent += `Files successfully read: ${successCount}\n`;
      llmContent += `Files failed: ${failureCount}\n`;
      llmContent += `Total size read: ${totalSize} bytes\n\n`;

      // Add successful file contents
      const successfulResults = results.filter(r => r.success);
      
      if (successfulResults.length === 0) {
        llmContent += 'No files were successfully read.\n';
        
        // Show error summary
        const errorSummary = results.map(r => `${r.path}: ${r.error}`).join('\n');
        llmContent += '\nErrors:\n' + errorSummary;
        
        return {
          summary,
          llmContent,
          returnDisplay: 'No files could be read',
          error: {
            message: 'No files could be read successfully',
            type: ToolErrorType.READ_CONTENT_FAILURE,
          },
        };
      }

      for (const result of successfulResults) {
        const relativePath = result.path.replace(process.cwd(), '.');
        llmContent += `=== ${relativePath} (${result.lines} lines, ${result.size} bytes) ===\n`;
        llmContent += `${result.content}\n\n`;
      }

      // Add error summary if there were failures
      const failedResults = results.filter(r => !r.success);
      if (failedResults.length > 0) {
        llmContent += '\n--- FAILED FILES ---\n';
        for (const result of failedResults) {
          const relativePath = result.path.replace(process.cwd(), '.');
          llmContent += `${relativePath}: ${result.error}\n`;
        }
      }

      // Generate user display
      let returnDisplay = `Successfully read ${successCount} files:\n\n`;
      
      for (const result of successfulResults.slice(0, 3)) { // Show first 3 files in detail
        const relativePath = result.path.replace(process.cwd(), '.');
        returnDisplay += `**${relativePath}** (${result.lines} lines)\n`;
        
        // Show first few lines of content
        const contentLines = result.content!.split('\n');
        const previewLines = contentLines.slice(0, 5);
        returnDisplay += previewLines.join('\n');
        
        if (contentLines.length > 5) {
          returnDisplay += `\n... (${contentLines.length - 5} more lines)`;
        }
        returnDisplay += '\n\n';
      }
      
      if (successfulResults.length > 3) {
        returnDisplay += `... and ${successfulResults.length - 3} more files`;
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
        errorType = ToolErrorType.READ_CONTENT_FAILURE;
        llmContent = `Could not read files. ${error.message}`;
      } else {
        errorType = ToolErrorType.READ_CONTENT_FAILURE;
        llmContent = 'Could not read files due to unknown error.';
      }

      return {
        llmContent,
        returnDisplay: 'Error reading files',
        error: {
          message: error instanceof Error ? error.message : String(error),
          type: errorType,
        },
      };
    }
  }

  private globToRegex(pattern: string): RegExp {
    // Convert glob pattern to regex (simplified version)
    let regexStr = pattern
      .replace(/\./g, '\\.')        // Escape dots
      .replace(/\?/g, '.')          // ? matches any single character
      .replace(/\*/g, '.*');        // * matches any characters

    return new RegExp(`^${regexStr}$`);
  }
}

export class ReadManyFilesTool extends BaseTool<ReadManyFilesToolParams, ToolResult> {
  static readonly Name = 'read_many_files';

  constructor() {
    super(
      ReadManyFilesTool.Name,
      'ReadManyFiles',
      `Reads content from multiple files in a single operation. Useful for batch processing or when you need to analyze multiple related files together.`,
      ToolKind.Read,
      {
        type: 'object',
        properties: {
          file_paths: {
            type: 'array',
            items: {
              type: 'string',
            },
            description: 'Array of absolute file paths to read. All paths must be absolute.',
            minItems: 1,
            maxItems: 100,
          },
          glob_pattern: {
            type: 'string',
            description: 'Optional: Glob pattern to filter the file list (e.g., "*.js", "test*.ts"). Applied to filenames only.',
          },
          max_files: {
            type: 'number',
            description: 'Optional: Maximum number of files to read (default: 50).',
            minimum: 1,
            maximum: 100,
          },
          max_file_size: {
            type: 'number',
            description: 'Optional: Maximum size per file in bytes (default: 1MB).',
            minimum: 1024,
            maximum: 10 * 1024 * 1024, // 10MB max
          },
        },
        required: ['file_paths'],
      },
    );
  }

  protected override validateToolParams(params: ReadManyFilesToolParams): string | null {
    if (!params.file_paths || params.file_paths.length === 0) {
      return "The 'file_paths' parameter must contain at least one file path.";
    }

    if (params.file_paths.length > 100) {
      return 'Cannot read more than 100 files in a single operation.';
    }

    // Validate each file path
    for (const filePath of params.file_paths) {
      if (!filePath || filePath.trim() === '') {
        return 'All file paths must be non-empty.';
      }

      if (!path.isAbsolute(filePath)) {
        return `File path must be absolute: ${filePath}`;
      }
    }

    if (params.max_files !== undefined && (params.max_files < 1 || params.max_files > 100)) {
      return 'max_files must be between 1 and 100.';
    }

    if (params.max_file_size !== undefined && 
        (params.max_file_size < 1024 || params.max_file_size > 10 * 1024 * 1024)) {
      return 'max_file_size must be between 1KB and 10MB.';
    }

    return null;
  }

  protected buildInvocation(params: ReadManyFilesToolParams): ReadManyFilesToolInvocation {
    return new ReadManyFilesToolInvocation(params);
  }
}