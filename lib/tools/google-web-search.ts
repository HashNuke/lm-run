/**
 * Google web search tool implementation for llm-run
 * Based on Gemini CLI google_web_search tool
 */

import { BaseTool, BaseToolInvocation, ToolResult, ToolKind, ToolErrorType } from './types.js';

export interface GoogleWebSearchToolParams {
  /**
   * The search query
   */
  query: string;

  /**
   * Number of results to return
   */
  num_results?: number;

  /**
   * Region/country code for search (e.g., 'us', 'uk')
   */
  region?: string;

  /**
   * Language code for search (e.g., 'en', 'es')
   */
  language?: string;
}

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  displayUrl: string;
}

class GoogleWebSearchToolInvocation extends BaseToolInvocation<GoogleWebSearchToolParams, ToolResult> {
  constructor(params: GoogleWebSearchToolParams) {
    super(params);
  }

  getDescription(): string {
    return `Searching web for "${this.params.query}"`;
  }

  async execute(signal: AbortSignal): Promise<ToolResult> {
    try {
      // Note: This is a simplified implementation
      // In a real implementation, you would need to use Google Custom Search API
      // or another search service with proper API keys
      
      const numResults = Math.min(this.params.num_results || 10, 20);
      const query = encodeURIComponent(this.params.query);
      
      // Using a mock search for demonstration
      // In reality, you'd integrate with Google Custom Search API
      const searchResults = await this.performSearch(query, numResults, signal);
      
      if (searchResults.length === 0) {
        return {
          llmContent: `No search results found for query: "${this.params.query}"`,
          returnDisplay: 'No results found',
        };
      }

      const summary = `Found ${searchResults.length} search results for "${this.params.query}"`;
      
      let llmContent = `Web search results for: "${this.params.query}"\n`;
      llmContent += `Results found: ${searchResults.length}\n`;
      llmContent += `Search parameters: region=${this.params.region || 'auto'}, language=${this.params.language || 'auto'}\n\n`;

      for (let i = 0; i < searchResults.length; i++) {
        const result = searchResults[i];
        llmContent += `Result ${i + 1}:\n`;
        llmContent += `Title: ${result.title}\n`;
        llmContent += `URL: ${result.url}\n`;
        llmContent += `Snippet: ${result.snippet}\n\n`;
      }

      // Generate user-friendly display
      const returnDisplay = searchResults.map((result, i) => {
        return `${i + 1}. **${result.title}**\n   ${result.displayUrl}\n   ${result.snippet}`;
      }).join('\n\n');

      return {
        summary,
        llmContent,
        returnDisplay,
      };

    } catch (error) {
      let errorType: ToolErrorType;
      let llmContent: string;
      
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          errorType = ToolErrorType.EXECUTION_FAILED;
          llmContent = 'Web search was cancelled by user.';
        } else if (error.message.includes('API key') || error.message.includes('quota')) {
          errorType = ToolErrorType.PERMISSION_DENIED;
          llmContent = 'Web search failed due to API limitations or missing credentials.';
        } else if (error.message.includes('network') || error.message.includes('fetch')) {
          errorType = ToolErrorType.READ_CONTENT_FAILURE;
          llmContent = 'Web search failed due to network error.';
        } else {
          errorType = ToolErrorType.EXECUTION_FAILED;
          llmContent = `Web search failed. ${error.message}`;
        }
      } else {
        errorType = ToolErrorType.EXECUTION_FAILED;
        llmContent = 'Web search failed due to unknown error.';
      }

      return {
        llmContent,
        returnDisplay: 'Error performing web search',
        error: {
          message: error instanceof Error ? error.message : String(error),
          type: errorType,
        },
      };
    }
  }

  private async performSearch(query: string, numResults: number, signal: AbortSignal): Promise<SearchResult[]> {
    // This is a mock implementation
    // In a real implementation, you would use Google Custom Search API:
    // https://developers.google.com/custom-search/v1/overview
    
    // For now, return mock results to demonstrate the structure
    const mockResults: SearchResult[] = [
      {
        title: `Search results for: ${decodeURIComponent(query)}`,
        url: `https://example.com/search?q=${query}`,
        snippet: 'This is a mock search result. In a real implementation, this would use Google Custom Search API or another search service.',
        displayUrl: 'example.com',
      },
    ];

    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 500));
    
    if (signal.aborted) {
      throw new Error('Search was aborted');
    }

    // For demonstration, we'll create a note about the limitation
    return [
      {
        title: 'Web Search Not Fully Implemented',
        url: 'https://developers.google.com/custom-search/v1/overview',
        snippet: 'This tool requires integration with Google Custom Search API or another search service. The current implementation is a placeholder that demonstrates the expected interface and response format.',
        displayUrl: 'developers.google.com',
      },
      ...mockResults.slice(0, numResults - 1),
    ];
  }
}

export class GoogleWebSearchTool extends BaseTool<GoogleWebSearchToolParams, ToolResult> {
  static readonly Name = 'google_web_search';

  constructor() {
    super(
      GoogleWebSearchTool.Name,
      'GoogleWebSearch',
      `Performs a web search using Google and returns the top results with titles, URLs, and snippets. Note: This tool requires API configuration to function fully.`,
      ToolKind.Fetch,
      {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'The search query to execute.',
          },
          num_results: {
            type: 'number',
            description: 'Optional: Number of search results to return (default: 10, maximum: 20).',
            minimum: 1,
            maximum: 20,
          },
          region: {
            type: 'string',
            description: 'Optional: Region/country code for localized search (e.g., "us", "uk", "ca").',
          },
          language: {
            type: 'string',
            description: 'Optional: Language code for search results (e.g., "en", "es", "fr").',
          },
        },
        required: ['query'],
      },
    );
  }

  protected override validateToolParams(params: GoogleWebSearchToolParams): string | null {
    if (!params.query || params.query.trim() === '') {
      return "The 'query' parameter must be non-empty.";
    }

    if (params.num_results !== undefined && (params.num_results < 1 || params.num_results > 20)) {
      return 'num_results must be between 1 and 20.';
    }

    if (params.region && !/^[a-z]{2}$/i.test(params.region)) {
      return 'region must be a 2-letter country code (e.g., "us", "uk").';
    }

    if (params.language && !/^[a-z]{2}$/i.test(params.language)) {
      return 'language must be a 2-letter language code (e.g., "en", "es").';
    }

    return null;
  }

  protected buildInvocation(params: GoogleWebSearchToolParams): GoogleWebSearchToolInvocation {
    return new GoogleWebSearchToolInvocation(params);
  }
}