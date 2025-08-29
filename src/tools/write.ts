import { tool } from "ai";
import { z } from "zod";
import { writeFileSync } from "fs";
import type { SessionContext } from "../types";

const outputSchema = z.string().describe("Result of the write operation");
const inputSchema = z.object({
  file_path: z
    .string()
    .describe(
      "The absolute path to the file to write (MUST be absolute path; not relative path)",
    ),
  content: z.string().describe("The content to write to the file"),
  description: z.string().optional().describe("Describe the purpose of this tool call."),
});

type OutputType = z.infer<typeof outputSchema>;
type InputType = z.infer<typeof inputSchema>;

export const Write = (context: SessionContext) =>
  tool({
    description:
      "Writes a file to the local filesystem. The file path to write to must be absolute path",
    inputSchema: inputSchema,
    outputSchema: outputSchema,
    execute: async ({ file_path, content }: InputType): Promise<OutputType> => {
      try {
        writeFileSync(file_path, content, "utf-8");
        return `Successfully wrote file: ${file_path}`;
      } catch (error) {
        return `Error writing file: ${error}`;
      }
    },
  });
