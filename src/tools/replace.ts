/**
 * Replace tool implementation for llm-run
 * Based on Gemini CLI replace tool for editing files
 */

import { promises as fs } from 'fs';
import path from 'path';
import { BaseTool, BaseToolInvocation, ToolResult, ToolKind, ToolLocation, ToolErrorType } from './types.js';

export interface ReplaceToolParams {
  /**
   * The absolute path to the file to edit
   */
  file_path: string;

  /**
   * The text to search for and replace
   */
  old_string: string;

  /**
   * The replacement text
   */
  new_string: string;

  /**
   * Expected number of replacements (for verification)
   */
  expected_replacements?: number;
}

class ReplaceToolInvocation extends BaseToolInvocation<ReplaceToolParams, ToolResult> {
  constructor(params: ReplaceToolParams) {
    super(params);
  }

  getDescription(): string {
    const relativePath = this.params.file_path.replace(process.cwd(), '.');
    const oldPreview = this.params.old_string.length > 30 
      ? this.params.old_string.substring(0, 30) + '...'
      : this.params.old_string;
    return `Replacing "${oldPreview}" in ${relativePath}`;
  }

  override toolLocations(): ToolLocation[] {
    return [{ path: this.params.file_path }];
  }

  async execute(_signal: AbortSignal): Promise<ToolResult> {
    try {
      // Check if file exists and is readable
      await fs.access(this.params.file_path, fs.constants.R_OK);
      
      // Check if it's a file (not directory)
      const stats = await fs.stat(this.params.file_path);
      if (stats.isDirectory()) {
        return {
          llmContent: 'Could not edit file because the provided path is a directory, not a file.',
          returnDisplay: 'Error: Path is a directory',
          error: {
            message: 'Path is a directory, not a file',
            type: ToolErrorType.INVALID_TOOL_PARAMS,
          },
        };
      }

      // Read file content
      const originalContent = await fs.readFile(this.params.file_path, 'utf-8');
      
      // Check if old_string exists in the file
      if (!originalContent.includes(this.params.old_string)) {
        return {
          llmContent: `The string to replace was not found in the file.`,
          returnDisplay: 'Error: String not found',
          error: {
            message: 'String to replace not found in file',
            type: ToolErrorType.INVALID_TOOL_PARAMS,
          },
        };
      }

      // Perform replacement
      const newContent = originalContent.replace(new RegExp(
        this.params.old_string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'
      ), this.params.new_string);

      // Count actual replacements
      const actualReplacements = (originalContent.match(new RegExp(
        this.params.old_string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'
      )) || []).length;

      // Verify expected replacements if specified
      if (this.params.expected_replacements !== undefined && 
          actualReplacements !== this.params.expected_replacements) {
        return {
          llmContent: `Expected ${this.params.expected_replacements} replacements, but found ${actualReplacements} occurrences.`,
          returnDisplay: 'Error: Replacement count mismatch',
          error: {
            message: `Expected ${this.params.expected_replacements} replacements, found ${actualReplacements}`,
            type: ToolErrorType.INVALID_TOOL_PARAMS,
          },
        };
      }

      // Write the modified content back to file
      await fs.writeFile(this.params.file_path, newContent, 'utf-8');

      // Calculate metrics
      const fileName = path.basename(this.params.file_path);
      const originalLines = originalContent.split('\n').length;
      const newLines = newContent.split('\n').length;
      const lineDiff = newLines - originalLines;
      
      const summary = `Made ${actualReplacements} replacement${actualReplacements !== 1 ? 's' : ''} in ${fileName}`;

      let llmContent = `File edited successfully.
Path: ${this.params.file_path}
Replacements made: ${actualReplacements}
Lines before: ${originalLines}
Lines after: ${newLines}`;

      if (lineDiff !== 0) {
        llmContent += `\nLine difference: ${lineDiff > 0 ? '+' : ''}${lineDiff}`;
      }

      // Generate a simple diff for display
      const diffPreview = this.generateDiffPreview(originalContent, newContent);

      return {
        summary,
        llmContent,
        returnDisplay: diffPreview,
      };

    } catch (error) {
      let errorType: ToolErrorType;
      let llmContent: string;
      
      if (error instanceof Error) {
        if (error.message.includes('ENOENT') || error.message.includes('no such file')) {
          errorType = ToolErrorType.FILE_NOT_FOUND;
          llmContent = 'Could not edit file because no file was found at the specified path.';
        } else if (error.message.includes('EACCES') || error.message.includes('permission denied')) {
          errorType = ToolErrorType.PERMISSION_DENIED;
          llmContent = 'Could not edit file due to permission denied.';
        } else {
          errorType = ToolErrorType.WRITE_CONTENT_FAILURE;
          llmContent = `Could not edit file. ${error.message}`;
        }
      } else {
        errorType = ToolErrorType.WRITE_CONTENT_FAILURE;
        llmContent = 'Could not edit file due to unknown error.';
      }

      return {
        llmContent,
        returnDisplay: 'Error editing file',
        error: {
          message: error instanceof Error ? error.message : String(error),
          type: errorType,
        },
      };
    }
  }

  private generateDiffPreview(original: string, modified: string): string {
    const originalLines = original.split('\n');
    const modifiedLines = modified.split('\n');
    
    let diff = `--- ${path.basename(this.params.file_path)} (original)\n`;
    diff += `+++ ${path.basename(this.params.file_path)} (modified)\n`;
    
    // Simple line-by-line diff (not as sophisticated as git diff)
    const maxLines = Math.max(originalLines.length, modifiedLines.length);
    let diffLines = 0;
    
    for (let i = 0; i < maxLines && diffLines < 10; i++) {
      const origLine = originalLines[i];
      const modLine = modifiedLines[i];
      
      if (origLine !== modLine) {
        if (origLine !== undefined) {
          diff += `-${origLine}\n`;
          diffLines++;
        }
        if (modLine !== undefined) {
          diff += `+${modLine}\n`;
          diffLines++;
        }
      }
    }
    
    if (diffLines >= 10) {
      diff += '... (diff truncated)\n';
    }
    
    return diff;
  }
}

export class ReplaceTool extends BaseTool<ReplaceToolParams, ToolResult> {
  static readonly Name = 'replace';

  constructor() {
    super(
      ReplaceTool.Name,
      'Replace',
      `Replaces all occurrences of a specified string in a file with a new string. This tool performs exact string matching and replacement.`,
      ToolKind.Edit,
      {
        type: 'object',
        properties: {
          file_path: {
            type: 'string',
            description: "The absolute path to the file to edit (e.g., '/home/user/project/file.txt'). Relative paths are not supported.",
          },
          old_string: {
            type: 'string',
            description: 'The exact string to search for and replace. Must match exactly including whitespace.',
          },
          new_string: {
            type: 'string',
            description: 'The replacement string. Can be empty to delete the old_string.',
          },
          expected_replacements: {
            type: 'number',
            description: 'Optional: The expected number of replacements. Tool will fail if actual count differs.',
            minimum: 1,
          },
        },
        required: ['file_path', 'old_string', 'new_string'],
      },
    );
  }

  protected override validateToolParams(params: ReplaceToolParams): string | null {
    if (!params.file_path || params.file_path.trim() === '') {
      return "The 'file_path' parameter must be non-empty.";
    }

    if (!path.isAbsolute(params.file_path)) {
      return `File path must be absolute, but was relative: ${params.file_path}. You must provide an absolute path.`;
    }

    if (params.old_string === undefined || params.old_string === '') {
      return "The 'old_string' parameter must be non-empty.";
    }

    if (params.new_string === undefined) {
      return "The 'new_string' parameter is required.";
    }

    if (params.expected_replacements !== undefined && params.expected_replacements < 1) {
      return 'Expected replacements must be at least 1 if specified.';
    }

    return null;
  }

  protected buildInvocation(params: ReplaceToolParams): ReplaceToolInvocation {
    return new ReplaceToolInvocation(params);
  }
}