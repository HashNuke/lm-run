import { tool } from "ai";
import { z } from "zod";
import { exec } from "child_process";
import { promisify } from "util";
import type { SessionContext } from "../types";

const execAsync = promisify(exec);

const inputSchema = z.object({
  pattern: z.string().describe("glob pattern to match files against"),
  path: z
    .string()
    .optional()
    .describe(
      `The directory to search in. If not specified, the current working directory will be used. IMPORTANT: Omit this field to use the default directory.
      DO NOT enter "undefined" or "null". Simply omit it for the default behavior.
      Must be a valid directory path if provided.`,
    ),
  description: z
    .string()
    .optional()
    .describe("Description of the goal for this tool call in a few words"),
});

const outputSchema = z.string().describe("List of files matching the pattern");

type OutputType = z.infer<typeof outputSchema>;
type InputType = z.infer<typeof inputSchema>;

export const Glob = (context: SessionContext) =>
  tool({
    description:
      "Search files by file name patterns. If you want to just list files or directories in a specific directory without a pattern, use the LS tool instead",
    inputSchema: inputSchema,
    outputSchema: outputSchema,
    execute: async ({
      pattern,
      path = ".",
    }: InputType): Promise<OutputType> => {
      try {
        let cmd = "rg --files";

        // Add glob pattern
        cmd += ` --glob "${pattern}"`;

        // Add path if not current directory
        if (path !== ".") {
          cmd += ` "${path}"`;
        }

        const { stdout } = await execAsync(cmd);
        const files = stdout
          .trim()
          .split("\n")
          .filter((line) => line.length > 0);

        if (files.length == 0) {
          return `No files found matching pattern ${pattern}`;
        }

        return files.join("\n");
      } catch (error) {
        return `No files found matching pattern ${pattern} (tool error)`;
      }
    },
  });
