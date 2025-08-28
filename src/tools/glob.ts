import { tool } from "ai";
import { z } from "zod";
import { exec } from "child_process";
import { promisify } from "util";
import type { SessionContext } from '../types';

const execAsync = promisify(exec);

export const Glob = (context: SessionContext) => tool({
  description: "Search files by file name patterns",
  inputSchema: z.object({
    pattern: z.string().describe("glob pattern to match files against"),
    path: z
      .string()
      .optional()
      .describe(
        `The directory to search in. If not specified, the current working directory will be used. IMPORTANT: Omit this field to use the default directory.
        DO NOT enter "undefined" or "null" - simply omit it for the default behavior.
        Must be a valid directory path if provided.`,
      ),
  }),
  execute: async ({ pattern, path = "." }) => {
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

      return {
        files,
        count: files.length,
        results:
          files.length > 0
            ? files.join("\n")
            : "No files found matching pattern",
      };
    } catch (error) {
      return {
        files: [],
        count: 0,
        results: "No files found matching pattern",
      };
    }
  },
});
