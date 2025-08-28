import { tool } from "ai";
import { z } from "zod";
import { generateObject } from "ai";
import TurndownService from "turndown";
import { getModelsByMode } from "../models-by-mode";
import type { SessionContext } from '../types';

const turndown = new TurndownService();

export const WebFetch = (context: SessionContext) => tool({
  description: "Fetches content from a URL and processes it using AI",
  inputSchema: z.object({
    url: z.string().describe("URL to fetch content from"),
    prompt: z.string().describe("Prompt to run on the fetched content"),
  }),
  execute: async ({ url, prompt }) => {
    try {
      // Fetch HTML content
      const response = await fetch(url, {
        redirect: "follow",
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; WebFetch/1.0)",
        },
      });

      if (!response.ok) {
        return {
          results: `Error fetching URL: ${response.status} ${response.statusText}`,
        };
      }

      const html = await response.text();

      // Convert HTML to markdown
      const markdown = turndown.turndown(html);

      // Use AI SDK to process the content
      const model = getModelsByMode().lite;

      const result = await generateObject({
        model,
        schema: z.object({
          content: z
            .string()
            .describe("Relevant information extracted from the content"),
        }),
        prompt: `${prompt}\n\nContent to analyze:\n${markdown}`,
      });

      return {
        results: result.object.content,
      };
    } catch (error) {
      return {
        results: `Error processing URL: ${error}`,
      };
    }
  },
});
