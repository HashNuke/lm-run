import { tool } from "ai";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { globalConfigDir } from "../config";
import type { SessionContext } from "../types";

function getTodoPath(context: SessionContext): string {
  const todoDir = path.join(globalConfigDir(), 'todos');
  return path.join(todoDir, `${context.id}.json`);
}

const TodoItem = z.object({
  content: z.string().min(1).describe("The task description"),
  status: z.enum(["pending", "in_progress", "completed"]).describe("Current status of the task"),
  activeForm: z.string().min(1).describe("The active form of the task description (present continuous)"),
})

const OutputSchema = z.string().describe("The todos formatted as markdown with summary");

export const TodoWrite = (context: SessionContext) => tool({
  description: "Create and manage a structured task list for your current coding session",
  inputSchema: z.object({
    todos: z.array(TodoItem).describe("The updated todo list"),
  }),
  outputSchema: OutputSchema,
  execute: async ({ todos }): Promise<z.infer<typeof OutputSchema>> => {
    try {
      // Get the todo file path for this session
      const todoPath = getTodoPath(context);

      // Ensure the todos directory exists
      await fs.promises.mkdir(path.dirname(todoPath), { recursive: true });

      // Store todos as JSON (same schema as input)
      await fs.promises.writeFile(todoPath, JSON.stringify(todos, null, 2), "utf-8");

      // Format todos as markdown
      const todoMarkdown = todos
        .map((todo) => {
          const checkbox = todo.status === "completed" ? "[x]" : "[ ]";
          return `- ${checkbox} ${todo.content}`;
        })
        .join("\n");

      const summary = {
        pending: todos.filter(t => t.status === "pending").length,
        in_progress: todos.filter(t => t.status === "in_progress").length,
        completed: todos.filter(t => t.status === "completed").length,
      };

      return `Todo list updated with ${todos.length} items (${summary.completed} completed)\n\n${todoMarkdown}`;
    } catch (error) {
      return `Error updating todo list: ${error}`;
    }
  },
});
