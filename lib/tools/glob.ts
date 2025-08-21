/**
 * Glob tool implementation for llm-run
 * Based on Gemini CLI glob tool for file pattern matching
 */

import { promises as fs } from 'fs';
import path from 'path';
import { z } from 'zod';
import { BaseTool, BaseToolInvocation, ToolResult, ToolKind, ToolErrorType } from './types.js';

export interface GlobToolParams {
  /**
   * The glob pattern to match files
   */
  pattern: string;

  /**
   * The directory to search in (optional, defaults to current directory)
   */
  directory?: string;

  /**
   * Maximum number of results to return
   */
  max_results?: number;
}

class GlobToolInvocation extends BaseToolInvocation<GlobToolParams, ToolResult> {
  constructor(params: GlobToolParams) {
    super(params);
  }

  getDescription(): string {
    const searchDir = this.params.directory || process.cwd();
    const relativeDir = searchDir.replace(process.cwd(), '.');
    return `Finding files matching "${this.params.pattern}" in ${relativeDir}`;
  }

  async execute(_signal: AbortSignal): Promise<ToolResult> {
    try {
      const searchDir = this.params.directory 
        ? path.resolve(this.params.directory)
        : process.cwd();
      
      const maxResults = this.params.max_results || 1000;
      
      // Ensure search directory exists
      await fs.access(searchDir, fs.constants.R_OK);
      const stats = await fs.stat(searchDir);
      
      if (!stats.isDirectory()) {
        return {
          llmContent: 'Search path must be a directory.',
          returnDisplay: 'Error: Search path is not a directory',
          error: {
            message: 'Search path is not a directory',
            type: ToolErrorType.INVALID_TOOL_PARAMS,
          },
        };
      }

      // Convert glob pattern to regex
      const regex = this.globToRegex(this.params.pattern);
      
      // Find matching files
      const matches = await this.findMatches(searchDir, regex, maxResults);
      
      // Sort results
      matches.sort((a, b) => {
        // Directories first, then files, alphabetically within each group
        const aIsDir = a.isDirectory;
        const bIsDir = b.isDirectory;
        
        if (aIsDir && !bIsDir) return -1;
        if (!aIsDir && bIsDir) return 1;
        
        return a.relativePath.localeCompare(b.relativePath);
      });

      // Format results
      const summary = `Found ${matches.length} files matching "${this.params.pattern}"`;
      
      let llmContent = `Glob search results for pattern: "${this.params.pattern}"\n`;
      llmContent += `Search directory: ${searchDir}\n`;
      llmContent += `Matches found: ${matches.length}\n\n`;

      if (matches.length === 0) {
        llmContent += 'No matching files found.\n';
        return {
          summary,
          llmContent,
          returnDisplay: 'No matches found',
        };
      }

      // List matches
      llmContent += 'Matching files:\n';
      for (const match of matches) {
        const typeIndicator = match.isDirectory ? '📁 ' : '📄 ';
        llmContent += `${typeIndicator}${match.relativePath}\n`;
      }

      if (matches.length >= maxResults) {
        llmContent += `\nNote: Results truncated at ${maxResults} files.\n`;
      }

      // Generate condensed display
      const displayMatches = matches.slice(0, 20);
      const returnDisplay = displayMatches.map(match => {
        const typeIndicator = match.isDirectory ? '📁 ' : '📄 ';
        return `${typeIndicator}${match.relativePath}`;
      }).join('\n');
      
      const finalDisplay = matches.length > 20 
        ? `${returnDisplay}\n... and ${matches.length - 20} more matches`
        : returnDisplay;

      return {
        summary,
        llmContent,
        returnDisplay: finalDisplay,
      };

    } catch (error) {
      let errorType: ToolErrorType;
      let llmContent: string;
      
      if (error instanceof Error) {
        if (error.message.includes('ENOENT') || error.message.includes('no such file')) {
          errorType = ToolErrorType.FILE_NOT_FOUND;
          llmContent = 'Could not search because the specified directory was not found.';
        } else if (error.message.includes('EACCES') || error.message.includes('permission denied')) {
          errorType = ToolErrorType.PERMISSION_DENIED;
          llmContent = 'Could not search due to permission denied.';
        } else {
          errorType = ToolErrorType.READ_CONTENT_FAILURE;
          llmContent = `Could not complete glob search. ${error.message}`;
        }
      } else {
        errorType = ToolErrorType.READ_CONTENT_FAILURE;
        llmContent = 'Could not complete glob search due to unknown error.';
      }

      return {
        llmContent,
        returnDisplay: 'Error during glob search',
        error: {
          message: error instanceof Error ? error.message : String(error),
          type: errorType,
        },
      };
    }
  }

  private globToRegex(pattern: string): RegExp {
    // Convert glob pattern to regex
    let regexStr = pattern
      .replace(/\./g, '\\.')        // Escape dots
      .replace(/\?/g, '[^/]')       // ? matches any single character except /
      .replace(/\*\*/g, '§§§')      // Temporarily replace ** 
      .replace(/\*/g, '[^/]*')      // * matches any characters except /
      .replace(/§§§/g, '.*');       // ** matches any characters including /

    // Handle character classes [abc] and ranges [a-z]
    regexStr = regexStr.replace(/\[([^\]]+)\]/g, '[$1]');

    // Anchor the pattern (match full path relative to search dir)
    regexStr = `^${regexStr}$`;

    return new RegExp(regexStr);
  }

  private async findMatches(
    dirPath: string, 
    pattern: RegExp, 
    maxResults: number,
    currentPath: string = ''
  ): Promise<Array<{ relativePath: string; fullPath: string; isDirectory: boolean }>> {
    const matches: Array<{ relativePath: string; fullPath: string; isDirectory: boolean }> = [];
    
    if (matches.length >= maxResults) {
      return matches;
    }

    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      
      for (const entry of entries) {
        if (matches.length >= maxResults) break;
        
        const relativePath = currentPath ? `${currentPath}/${entry.name}` : entry.name;
        const fullPath = path.join(dirPath, entry.name);
        
        // Test if current path matches the pattern
        if (pattern.test(relativePath)) {
          matches.push({
            relativePath,
            fullPath,
            isDirectory: entry.isDirectory(),
          });
        }
        
        // Recursively search subdirectories (unless it's a hidden directory)
        if (entry.isDirectory() && !entry.name.startsWith('.')) {
          const subMatches = await this.findMatches(
            fullPath, 
            pattern, 
            maxResults - matches.length,
            relativePath
          );
          matches.push(...subMatches);
        }
      }
    } catch (error) {
      // Skip directories we can't read
    }
    
    return matches;
  }
}

export class GlobTool extends BaseTool<GlobToolParams, ToolResult> {
  static readonly Name = 'glob';

  constructor() {
    super(
      GlobTool.Name,
      'Glob',
      `Finds files and directories that match a glob pattern. Supports wildcards like *, **, ?, and character classes [abc].`,
      ToolKind.Search,
      {
        type: 'object',
        properties: {
          pattern: {
            type: 'string',
            description: 'Glob pattern to match files and directories. Examples: "*.js" (all JS files), "**/*.ts" (all TS files recursively), "src/**/test*.js" (test files in src tree).',
          },
          directory: {
            type: 'string',
            description: 'Optional: Directory to search in. If not specified, searches in the current directory.',
          },
          max_results: {
            type: 'number',
            description: 'Optional: Maximum number of matches to return (default: 1000).',
            minimum: 1,
            maximum: 5000,
          },
        },
        required: ['pattern'],
      },
    );
  }

  protected override validateToolParams(params: GlobToolParams): string | null {
    if (!params.pattern || params.pattern.trim() === '') {
      return "The 'pattern' parameter must be non-empty.";
    }

    // Check for potentially problematic patterns
    if (params.pattern.includes('..')) {
      return 'Glob pattern cannot contain ".." (parent directory references).';
    }

    if (params.max_results !== undefined && (params.max_results < 1 || params.max_results > 5000)) {
      return 'max_results must be between 1 and 5000.';
    }

    if (params.directory && path.isAbsolute(params.directory)) {
      // For now, we'll allow absolute paths but could restrict this
    }

    return null;
  }

  protected buildInvocation(params: GlobToolParams): GlobToolInvocation {
    return new GlobToolInvocation(params);
  }
}