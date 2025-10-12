import { tool } from 'ai';
import { z } from 'zod';

export const webFetchTool = tool({
  description: 'Fetch content from a web URL',
  parameters: z.object({
    url: z.string().describe('The URL to fetch content from'),
    prompt: z.string().optional().describe('Optional prompt to process the content')
  }),
  execute: async ({ url, prompt }) => {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'BabyCode AI Agent'
        }
      });

      if (!response.ok) {
        return {
          success: false,
          error: `HTTP ${response.status}: ${response.statusText}`,
          url
        };
      }

      const contentType = response.headers.get('content-type') || '';
      
      if (contentType.includes('text/html')) {
        const html = await response.text();
        // Simple HTML to text conversion
        const text = html
          .replace(/<script[^>]*>.*?<\/script>/gis, '')
          .replace(/<style[^>]*>.*?<\/style>/gis, '')
          .replace(/<[^>]*>/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        
        return {
          success: true,
          url,
          content: text.slice(0, 5000), // Limit content size
          contentType: 'text/html',
          prompt: prompt || 'No specific prompt provided'
        };
      } else if (contentType.includes('application/json')) {
        const json = await response.json();
        return {
          success: true,
          url,
          content: JSON.stringify(json, null, 2),
          contentType: 'application/json',
          prompt: prompt || 'No specific prompt provided'
        };
      } else {
        const text = await response.text();
        return {
          success: true,
          url,
          content: text.slice(0, 5000), // Limit content size
          contentType,
          prompt: prompt || 'No specific prompt provided'
        };
      }
    } catch (error: any) {
      return {
        success: false,
        error: error.message,
        url
      };
    }
  }
});