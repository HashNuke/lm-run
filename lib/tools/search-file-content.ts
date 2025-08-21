/**
 * Search file content tool implementation for llm-run
 * Based on Gemini CLI search_file_content tool
 */

import { promises as fs } from 'fs';
import path from 'path';
import { BaseTool, BaseToolInvocation, ToolResult, ToolKind, ToolErrorType } from './types.js';

export interface SearchFileContentToolParams {
  /**
   * The pattern to search for (regex or plain text)
   */
  pattern: string;

  /**
   * The directory path to search in (optional, defaults to current directory)
   */
  path?: string;

  /**
   * Glob pattern to filter files (optional)
   */
  include?: string;

  /**
   * Maximum number of results to return
   */
  max_results?: number;

  /**
   * Whether to treat the pattern as case-sensitive
   */
  case_sensitive?: boolean;
}

interface SearchResult {
  file: string;
  line: number;
  content: string;
  match: string;
}

class SearchFileContentToolInvocation extends BaseToolInvocation<SearchFileContentToolParams, ToolResult> {
  constructor(params: SearchFileContentToolParams) {
    super(params);
  }

  getDescription(): string {
    const searchPath = this.params.path || process.cwd();
    const relativePath = searchPath.replace(process.cwd(), '.');
    return `Searching for "${this.params.pattern}" in ${relativePath}`;
  }

  async execute(_signal: AbortSignal): Promise<ToolResult> {
    try {
      const searchPath = this.params.path ? path.resolve(this.params.path) : process.cwd();
      const maxResults = this.params.max_results || 100;
      
      // Ensure search path exists
      await fs.access(searchPath, fs.constants.R_OK);
      const stats = await fs.stat(searchPath);
      
      let filesToSearch: string[] = [];
      
      if (stats.isFile()) {
        filesToSearch = [searchPath];
      } else if (stats.isDirectory()) {
        filesToSearch = await this.findFiles(searchPath, this.params.include);
      } else {
        return {
          llmContent: 'Search path is neither a file nor a directory.',
          returnDisplay: 'Error: Invalid search path',
          error: {
            message: 'Search path is neither a file nor a directory',
            type: ToolErrorType.INVALID_TOOL_PARAMS,
          },
        };
      }

      // Create regex pattern
      const flags = this.params.case_sensitive ? 'g' : 'gi';
      let regex: RegExp;
      
      try {
        regex = new RegExp(this.params.pattern, flags);
      } catch (error) {
        // If regex is invalid, treat as literal string
        const escapedPattern = this.params.pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        regex = new RegExp(escapedPattern, flags);
      }

      // Search through files
      const results: SearchResult[] = [];
      let filesSearched = 0;
      
      for (const filePath of filesToSearch) {
        if (results.length >= maxResults) break;
        
        try {
          const content = await fs.readFile(filePath, 'utf-8');
          const lines = content.split('\n');
          
          for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const matches = line.match(regex);
            
            if (matches) {
              for (const match of matches) {
                if (results.length >= maxResults) break;
                
                results.push({
                  file: filePath,
                  line: i + 1,
                  content: line.trim(),
                  match,
                });
              }
            }
            
            if (results.length >= maxResults) break;
          }
          
          filesSearched++;
        } catch (error) {
          // Skip files that can't be read (binary, permission issues, etc.)
          continue;
        }
      }

      // Format results
      const summary = `Found ${results.length} matches in ${filesSearched} files`;
      
      let llmContent = `Search Results for pattern: "${this.params.pattern}"\n`;
      llmContent += `Search path: ${searchPath}\n`;
      llmContent += `Files searched: ${filesSearched}\n`;
      llmContent += `Matches found: ${results.length}\n\n`;

      let returnDisplay = '';
      
      if (results.length === 0) {
        llmContent += 'No matches found.\n';
        returnDisplay = 'No matches found';
      } else {
        // Group results by file
        const resultsByFile = new Map<string, SearchResult[]>();
        
        for (const result of results) {
          if (!resultsByFile.has(result.file)) {
            resultsByFile.set(result.file, []);
          }
          resultsByFile.get(result.file)!.push(result);
        }

        for (const [filePath, fileResults] of resultsByFile) {
          const relativePath = path.relative(searchPath, filePath);
          llmContent += `\n=== ${relativePath} (${fileResults.length} matches) ===\n`;
          
          for (const result of fileResults) {
            llmContent += `Line ${result.line}: ${result.content}\n`;
          }
        }

        // Generate condensed display
        returnDisplay = results.slice(0, 10).map(result => {
          const relativePath = path.relative(searchPath, result.file);
          return `${relativePath}:${result.line}: ${result.content}`;
        }).join('\n');
        
        if (results.length > 10) {
          returnDisplay += `\n... and ${results.length - 10} more matches`;
        }
      }

      if (results.length >= maxResults) {
        llmContent += `\nNote: Results truncated at ${maxResults} matches. Refine your search for more specific results.\n`;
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
          llmContent = 'Could not search because the specified path was not found.';
        } else if (error.message.includes('EACCES') || error.message.includes('permission denied')) {
          errorType = ToolErrorType.PERMISSION_DENIED;
          llmContent = 'Could not search due to permission denied.';
        } else {
          errorType = ToolErrorType.READ_CONTENT_FAILURE;
          llmContent = `Could not complete search. ${error.message}`;
        }
      } else {
        errorType = ToolErrorType.READ_CONTENT_FAILURE;
        llmContent = 'Could not complete search due to unknown error.';
      }

      return {
        llmContent,
        returnDisplay: 'Error during search',
        error: {
          message: error instanceof Error ? error.message : String(error),
          type: errorType,
        },
      };
    }
  }

  private async findFiles(dirPath: string, includePattern?: string): Promise<string[]> {
    const files: string[] = [];
    
    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);
        
        if (entry.isDirectory() && !entry.name.startsWith('.')) {
          // Recursively search subdirectories (but skip hidden dirs)
          const subFiles = await this.findFiles(fullPath, includePattern);
          files.push(...subFiles);
        } else if (entry.isFile()) {
          // Apply include pattern if specified
          if (includePattern) {
            const regex = new RegExp(includePattern.replace(/\*/g, '.*').replace(/\?/g, '.'));
            if (!regex.test(entry.name)) {
              continue;
            }
          }
          
          // Skip binary files and common non-text files
          const ext = path.extname(entry.name).toLowerCase();
          const textExtensions = [
            '.txt', '.md', '.js', '.ts', '.jsx', '.tsx', '.py', '.java', '.c', '.cpp', '.h',
            '.css', '.html', '.xml', '.json', '.yaml', '.yml', '.ini', '.conf', '.sh',
            '.php', '.rb', '.go', '.rs', '.swift', '.kt', '.scala', '.clj', '.hs',
            '.sql', '.r', '.m', '.pl', '.lua', '.vim', '.zsh', '.fish', '.ps1',
          ];
          
          if (ext === '' || textExtensions.includes(ext)) {
            files.push(fullPath);
          }
        }
      }
    } catch (error) {
      // Skip directories we can't read
    }
    
    return files;
  }
}

export class SearchFileContentTool extends BaseTool<SearchFileContentToolParams, ToolResult> {
  static readonly Name = 'search_file_content';

  constructor() {
    super(
      SearchFileContentTool.Name,
      'SearchFileContent',
      `Searches for a pattern (regex or plain text) within the content of files in a directory tree. Returns matching lines with file names and line numbers.`,
      ToolKind.Search,
      {
        type: 'object',
        properties: {
          pattern: {
            type: 'string',
            description: 'The pattern to search for. Can be a regular expression or plain text.',
          },
          path: {
            type: 'string',
            description: 'Optional: The directory or file path to search in. If not specified, searches in the current directory.',
          },
          include: {
            type: 'string',
            description: 'Optional: Glob pattern to filter files (e.g., "*.js" for JavaScript files, "*.{ts,tsx}" for TypeScript files).',
          },
          max_results: {
            type: 'number',
            description: 'Optional: Maximum number of matches to return (default: 100).',
            minimum: 1,
            maximum: 1000,
          },
          case_sensitive: {
            type: 'boolean',
            description: 'Optional: Whether the search should be case-sensitive (default: false).',
          },
        },
        required: ['pattern'],
      },
    );
  }

  protected override validateToolParams(params: SearchFileContentToolParams): string | null {
    if (!params.pattern || params.pattern.trim() === '') {
      return "The 'pattern' parameter must be non-empty.";
    }

    if (params.path && path.isAbsolute(params.path)) {
      // For now, we'll allow absolute paths but could restrict this
    }

    if (params.max_results !== undefined && (params.max_results < 1 || params.max_results > 1000)) {
      return 'max_results must be between 1 and 1000.';
    }

    return null;
  }

  protected buildInvocation(params: SearchFileContentToolParams): SearchFileContentToolInvocation {
    return new SearchFileContentToolInvocation(params);
  }
}