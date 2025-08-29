import { tool } from "ai";
import { z } from "zod";
import { exec } from "child_process";
import { promisify } from "util";
import type { SessionContext } from "../types";

const execAsync = promisify(exec);

const outputSchema = z.string().describe("Results of ls command");
const inputSchema = z.object({
  path: z
    .string()
    .describe(
      "The absolute path to the directory to list (MUST be absolute; not relative path)",
    ),
  ignore: z
    .array(z.string())
    .optional()
    .describe("List of glob patterns to ignore"),
  description: z
    .string()
    .optional()
    .describe("Description of the goal for this tool call."),
});

type InputType = z.infer<typeof inputSchema>;
type OutputType = z.infer<typeof outputSchema>;

export const Ls = (context: SessionContext) =>
  tool({
    description: "Lists files and directories in a given path",
    inputSchema: inputSchema,
    execute: async ({ path, ignore = [] }: InputType): Promise<OutputType> => {
      try {
        let cmd = `ls -1a "${path}"`;

        const { stdout } = await execAsync(cmd);

        if (ignore.length === 0) {
          return stdout;
        }

        // Filter out ignored patterns
        const lines = stdout.split("\n");
        const filteredLines = lines.filter((line) => {
          const filename = line.split(/\s+/).pop();
          if (!filename) return true;

          return !ignore.some((pattern) => {
            // Convert glob pattern to regex
            const regex = new RegExp(
              pattern
                .replace(/\./g, "\\.")
                .replace(/\*/g, ".*")
                .replace(/\?/g, "."),
            );
            return regex.test(filename);
          });
        });

        return filteredLines.join("\n");
      } catch (error) {
        return `Error listing files in directory: ${error}`;
      }
    },
  });
