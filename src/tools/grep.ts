import { tool } from "ai";
import { z } from "zod";
import { exec } from "child_process";
import { promisify } from "util";
import type { SessionContext } from "../types";

const execAsync = promisify(exec);

const outputSchema = z.string().describe("Results for grep");
let inputSchema = z.object({
  pattern: z.string().describe("regex pattern to search. This"),
  path: z
    .string()
    .optional()
    .describe("Directory or file to search (defaults to current directory)"),
  glob: z
    .string()
    .optional()
    .describe('File pattern to filter (e.g., "*.py", "*.{htm,html}")'),
  output_mode: z
    .enum(["content", "files_with_matches", "count"])
    .optional()
    .describe(
      'What to output: "content" (matching lines), "files_with_matches" (file paths), or "count" (match counts). Defaults to "files_with_matches"',
    ),
  "-B": z
    .number()
    .optional()
    .describe("Lines to show before each match (content mode only)"),
  "-A": z
    .number()
    .optional()
    .describe("Lines to show after each match (content mode only)"),
  "-C": z
    .number()
    .optional()
    .describe("Lines to show before and after each match (content mode only)"),
  "-n": z
    .boolean()
    .optional()
    .describe("Show line numbers (content mode only)"),
  "-i": z.boolean().optional().describe("Case insensitive search"),
  type: z
    .string()
    .optional()
    .describe("File type filter (js, py, rust, go, java, etc.)"),
  head_limit: z.number().optional().describe("Limit output to first N results"),
  multiline: z
    .boolean()
    .optional()
    .describe(
      "Enable multiline patterns (allows . to match newlines). Defaults to false",
    ),
  description: z
    .string()
    .optional()
    .describe("Description of the goal for this tool call in a few words"),
});

type OutputType = z.infer<typeof outputSchema>;
type InputType = z.infer<typeof inputSchema>;

export const Grep = (context: SessionContext) =>
  tool({
    description: "Fast file search and file pattern matching tool",
    inputSchema: inputSchema,
    outputSchema: outputSchema,
    execute: async ({
      pattern,
      path = ".",
      glob,
      output_mode = "files_with_matches",
      "-B": beforeContext,
      "-A": afterContext,
      "-C": context,
      "-n": showLineNumbers,
      "-i": caseInsensitive,
      type,
      head_limit,
      multiline = false,
    }: InputType): Promise<OutputType> => {
      try {
        let cmd = "rg";

        // Add flags
        if (caseInsensitive) cmd += " -i";
        if (showLineNumbers && output_mode === "content") cmd += " -n";
        if (multiline) cmd += " -U --multiline-dotall";

        // Add context flags (only for content mode)
        if (output_mode === "content") {
          if (context !== undefined) cmd += ` -C ${context}`;
          else {
            if (beforeContext !== undefined) cmd += ` -B ${beforeContext}`;
            if (afterContext !== undefined) cmd += ` -A ${afterContext}`;
          }
        }

        // Add output mode flags
        if (output_mode === "files_with_matches") {
          cmd += " -l";
        } else if (output_mode === "count") {
          cmd += " -c";
        }

        // Add file type filter
        if (type) cmd += ` --type ${type}`;

        // Add glob pattern
        if (glob) cmd += ` --glob "${glob}"`;

        // Add pattern and path
        cmd += ` "${pattern}" "${path}"`;

        // Apply head limit if specified
        if (head_limit) cmd += ` | head -${head_limit}`;

        const { stdout } = await execAsync(cmd);
        if (stdout.split("\n").length == 0) {
          return "No matches found";
        }
        return stdout;
      } catch (error) {
        return "No matches found (tool error)";
      }
    },
  });
