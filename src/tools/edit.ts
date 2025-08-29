import { tool } from "ai";
import { z } from "zod";
import { readFileSync, writeFileSync } from "fs";
import type { SessionContext } from "../types";

const outputSchema = z.string().describe("The result of the edit operation");
const inputSchema = z.object({
  file_path: z.string().describe("The absolute path to the file to modify"),
  old_string: z
    .string()
    .describe(
      "The text to replace. Must be unique in the file to avoid errors.",
    ),
  new_string: z
    .string()
    .describe(
      "The text to replace it with (must be different from old_string)",
    ),
  replace_all: z
    .boolean()
    .optional()
    .default(false)
    .describe("Replace all occurences of old_string (default false)"),
  description: z
    .string()
    .optional()
    .describe("Description of the goal for this tool call in a few words"),
});

type OutputType = z.infer<typeof outputSchema>;
type InputType = z.infer<typeof inputSchema>;

export const Edit = (context: SessionContext) =>
  tool({
    description: "Performs exact string replacements in files",
    inputSchema: inputSchema,
    outputSchema: outputSchema,
    execute: async ({
      file_path,
      old_string,
      new_string,
      replace_all = false,
    }: InputType): Promise<OutputType> => {
      try {
        if (old_string === new_string) {
          return "Error: old_string and new_string must be different";
        }

        const content = readFileSync(file_path, "utf-8");

        if (!content.includes(old_string)) {
          return `Error: old_string not found in file`;
        }

        let newContent: string;

        if (replace_all) {
          newContent = content.replaceAll(old_string, new_string);
        } else {
          // Check if old_string appears multiple times when replace_all is false
          const occurrences = (
            content.match(
              new RegExp(
                old_string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
                "g",
              ),
            ) || []
          ).length;
          if (occurrences > 1) {
            return `Error: old_string appears ${occurrences} times in file. Use replace_all=true to replace all occurrences, or provide a more specific old_string.`;
          }

          newContent = content.replace(old_string, new_string);
        }

        writeFileSync(file_path, newContent, "utf-8");

        const replacements = replace_all ? "all occurrences" : "1 occurrence";
        return `Successfully replaced ${replacements} in ${file_path}`;
      } catch (error) {
        return `Error editing file: ${error} (tool error)`;
      }
    },
  });
