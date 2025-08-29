import { tool } from "ai";
import { z } from "zod";
import { readFileSync } from "fs";
import type { SessionContext } from "../types";

const inputSchema = z.object({
  file_path: z.string().describe("The absolute path to the file to read"),
  offset: z
    .number()
    .optional()
    .describe(
      "The line number to start reading from. Only provide if the file is too large to read at once",
    ),
  limit: z
    .number()
    .optional()
    .describe(
      "The number of lines to read. Only provide if the file is too large to read at once",
    ),
  description: z
    .string()
    .optional()
    .describe("Description of the goal for this tool call in a few words"),
});

const outputSchema = z.string().describe("The content of the file");

type OutputType = z.infer<typeof outputSchema>;
type InputType = z.infer<typeof inputSchema>;

export const Read = (context: SessionContext) =>
  tool({
    description: "Reads a file from the local filesystem",
    inputSchema: inputSchema,
    outputSchema: outputSchema,
    execute: async ({
      file_path,
      offset,
      limit,
    }: InputType): Promise<OutputType> => {
      try {
        const content = readFileSync(file_path, "utf-8");
        const lines = content.split("\n");

        let resultLines = lines;

        if (offset !== undefined) {
          // Convert to 0-based index (offset is 1-based line number)
          const startIndex = Math.max(0, offset - 1);
          resultLines = resultLines.slice(startIndex);
        }

        if (limit !== undefined) {
          resultLines = resultLines.slice(0, limit);
        }

        // Add line numbers (starting from offset or 1)
        const startLineNum = offset || 1;
        const numberedLines = resultLines.map((line, index) => {
          const lineNum = startLineNum + index;
          return `${lineNum.toString().padStart(5)}→${line}`;
        });

        return numberedLines.join("\n");
      } catch (error) {
        return `Error reading file: ${error}`;
      }
    },
  });
