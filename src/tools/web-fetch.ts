/**
 * Web fetch tool implementation for llm-run
 * Based on Gemini CLI web_fetch tool
 */

import { BaseTool, BaseToolInvocation, ToolResult, ToolKind, ToolErrorType } from './types.js';

export interface WebFetchToolParams {
  /**
   * The URL to fetch content from
   */
  url: string;

  /**
   * Optional prompt describing what information to extract
   */
  prompt?: string;

  /**
   * Optional timeout in milliseconds
   */
  timeout?: number;
}

class WebFetchToolInvocation extends BaseToolInvocation<WebFetchToolParams, ToolResult> {
  constructor(params: WebFetchToolParams) {
    super(params);
  }

  getDescription(): string {
    const domain = this.extractDomain(this.params.url);
    return `Fetching content from ${domain}`;
  }

  async execute(signal: AbortSignal): Promise<ToolResult> {
    try {
      const url = this.normalizeUrl(this.params.url);
      const timeout = this.params.timeout || 30000; // 30 second default

      // Create timeout signal
      const timeoutController = new AbortController();
      const timeoutId = setTimeout(() => timeoutController.abort(), timeout);

      // Combine user abort signal with timeout
      const combinedSignal = AbortSignal.any([signal, timeoutController.signal]);

      try {
        const response = await fetch(url, {
          signal: combinedSignal,
          headers: {
            'User-Agent': 'llm-run/1.0 (AI Assistant)',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
            'Accept-Language': 'en-US,en;q=0.5',
            'Accept-Encoding': 'gzip, deflate',
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1',
          },
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          return {
            llmContent: `Failed to fetch URL. HTTP ${response.status}: ${response.statusText}`,
            returnDisplay: `Error: HTTP ${response.status}`,
            error: {
              message: `HTTP ${response.status}: ${response.statusText}`,
              type: ToolErrorType.READ_CONTENT_FAILURE,
            },
          };
        }

        // Check content type
        const contentType = response.headers.get('content-type') || '';
        
        if (!contentType.includes('text/') && !contentType.includes('application/json') && 
            !contentType.includes('application/xml') && !contentType.includes('application/xhtml')) {
          return {
            llmContent: `URL returned non-text content type: ${contentType}. Cannot process binary or non-text content.`,
            returnDisplay: 'Error: Non-text content',
            error: {
              message: `Non-text content type: ${contentType}`,
              type: ToolErrorType.READ_CONTENT_FAILURE,
            },
          };
        }

        const content = await response.text();
        
        // Basic content processing
        let processedContent = content;
        
        if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
          // Basic HTML to text conversion
          processedContent = this.htmlToText(content);
        }

        // Truncate if too large
        const maxLength = 50000; // 50KB limit
        const isTruncated = processedContent.length > maxLength;
        
        if (isTruncated) {
          processedContent = processedContent.substring(0, maxLength) + '\n\n[Content truncated due to size limit]';
        }

        const domain = this.extractDomain(url);
        const title = this.extractTitle(content);
        const wordCount = processedContent.split(/\s+/).length;
        
        const summary = `Fetched ${wordCount} words from ${domain}`;

        let llmContent = `Web content fetched from: ${url}\n`;
        if (title) {
          llmContent += `Title: ${title}\n`;
        }
        llmContent += `Content-Type: ${contentType}\n`;
        llmContent += `Size: ${content.length} characters\n`;
        if (isTruncated) {
          llmContent += `Note: Content was truncated at ${maxLength} characters\n`;
        }
        llmContent += '\n--- CONTENT ---\n';
        llmContent += processedContent;

        return {
          summary,
          llmContent,
          returnDisplay: processedContent,
        };

      } finally {
        clearTimeout(timeoutId);
      }

    } catch (error) {
      let errorType: ToolErrorType;
      let llmContent: string;
      
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          if (signal.aborted) {
            errorType = ToolErrorType.EXECUTION_FAILED;
            llmContent = 'Web fetch was cancelled by user.';
          } else {
            errorType = ToolErrorType.TIMEOUT;
            llmContent = `Web fetch timed out after ${this.params.timeout || 30000}ms.`;
          }
        } else if (error.message.includes('Failed to fetch') || error.message.includes('ENOTFOUND')) {
          errorType = ToolErrorType.READ_CONTENT_FAILURE;
          llmContent = 'Could not reach the specified URL. Please check the URL and your internet connection.';
        } else if (error.message.includes('ECONNREFUSED')) {
          errorType = ToolErrorType.READ_CONTENT_FAILURE;
          llmContent = 'Connection refused by the server.';
        } else {
          errorType = ToolErrorType.READ_CONTENT_FAILURE;
          llmContent = `Could not fetch web content. ${error.message}`;
        }
      } else {
        errorType = ToolErrorType.READ_CONTENT_FAILURE;
        llmContent = 'Could not fetch web content due to unknown error.';
      }

      return {
        llmContent,
        returnDisplay: 'Error fetching web content',
        error: {
          message: error instanceof Error ? error.message : String(error),
          type: errorType,
        },
      };
    }
  }

  private normalizeUrl(url: string): string {
    // Add protocol if missing
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      return `https://${url}`;
    }
    return url;
  }

  private extractDomain(url: string): string {
    try {
      const parsed = new URL(url);
      return parsed.hostname;
    } catch {
      return url;
    }
  }

  private extractTitle(html: string): string {
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    if (titleMatch && titleMatch[1]) {
      return titleMatch[1].trim();
    }
    return '';
  }

  private htmlToText(html: string): string {
    // Very basic HTML to text conversion
    return html
      // Remove script and style elements
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      // Remove HTML tags
      .replace(/<[^>]*>/g, '')
      // Decode common HTML entities
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      // Clean up whitespace
      .replace(/\s+/g, ' ')
      .trim();
  }
}

export class WebFetchTool extends BaseTool<WebFetchToolParams, ToolResult> {
  static readonly Name = 'web_fetch';

  constructor() {
    super(
      WebFetchTool.Name,
      'WebFetch',
      `Fetches content from a specified URL and returns the text content. Supports HTML, plain text, JSON, and XML content. Binary content is not supported.`,
      ToolKind.Fetch,
      {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'The URL to fetch content from. Protocol (http/https) is optional and will default to https.',
          },
          prompt: {
            type: 'string',
            description: 'Optional: Description of what information you want to extract from the page.',
          },
          timeout: {
            type: 'number',
            description: 'Optional: Timeout in milliseconds (default: 30000ms).',
            minimum: 1000,
            maximum: 120000,
          },
        },
        required: ['url'],
      },
    );
  }

  protected override validateToolParams(params: WebFetchToolParams): string | null {
    if (!params.url || params.url.trim() === '') {
      return "The 'url' parameter must be non-empty.";
    }

    // Basic URL validation
    const url = params.url.trim();
    
    // Check for valid URL format
    try {
      new URL(url.startsWith('http') ? url : `https://${url}`);
    } catch {
      return 'Invalid URL format.';
    }

    // Security checks
    const normalizedUrl = url.toLowerCase();
    if (normalizedUrl.includes('localhost') || 
        normalizedUrl.includes('127.0.0.1') || 
        normalizedUrl.includes('0.0.0.0') ||
        normalizedUrl.match(/192\.168\.\d+\.\d+/) ||
        normalizedUrl.match(/10\.\d+\.\d+\.\d+/) ||
        normalizedUrl.match(/172\.(1[6-9]|2\d|3[01])\.\d+\.\d+/)) {
      return 'Cannot fetch from local or private network addresses.';
    }

    if (params.timeout !== undefined && (params.timeout < 1000 || params.timeout > 120000)) {
      return 'Timeout must be between 1000ms and 120000ms (2 minutes).';
    }

    return null;
  }

  protected buildInvocation(params: WebFetchToolParams): WebFetchToolInvocation {
    return new WebFetchToolInvocation(params);
  }
}