import { tool } from "ai";
import { z } from "zod";
import { generateObject, generateText } from "ai";
import TurndownService from "turndown";
import { getModelsByMode } from "../models-by-mode";
import type { SessionContext } from "../types";

const turndown = new TurndownService();

const outputSchema = z
  .string()
  .describe("Relevant information extracted from the content");
const inputSchema = z.object({
  url: z.string().describe("URL to fetch content from"),
  prompt: z.string().optional().describe("Prompt to run on the fetched content. If not provided, will infer task from URL"),
  description: z
    .string()
    .optional()
    .describe("Describe the reason for this tool call."),
});

type OutputType = z.infer<typeof outputSchema>;
type InputType = z.infer<typeof inputSchema>;

export const WebFetch = (context: SessionContext) =>
  tool({
    description: "Fetches content from a URL and processes it using AI",
    inputSchema: inputSchema,
    outputSchema: outputSchema,
    execute: async ({ url, prompt }: InputType): Promise<OutputType> => {
      try {
        // Fetch HTML content
        const response = await fetch(url, {
          redirect: "follow",
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; WebFetch/1.0)",
          },
        });

        if (!response.ok) {
          return `Error fetching URL: ${response.status} ${response.statusText}`;
        }

        const html = await response.text();

        // Convert HTML to markdown
        const markdown = turndown.turndown(html);

        const model = getModelsByMode().lite;

        // If no prompt provided, infer the task from the URL
        let finalPrompt = prompt;
        if (!prompt) {
          const taskInference = await generateObject({
            model,
            schema: z.object({
              task_description: z.string().describe("What the user likely wants to do with this URL"),
            }),
            prompt: `Given this URL: ${url}
            
Infer what task the user likely wants to perform. Common tasks include:
- Get latest posts/articles
- Summarize content
- Extract specific information
- Get news headlines
- Find documentation
- Get product/service details

Provide a clear, specific task description that would be appropriate for analyzing the content.`,
          });
          
          finalPrompt = taskInference.object.task_description;
        }

        // Process the content with the final prompt
        const result = await generateText({
          model,
          prompt: `${finalPrompt}\n\nContent to analyze:\n${markdown}`,
        });

        return result.text;
      } catch (error) {
        return `Error processing URL: ${error}`;
      }
    },
  });
