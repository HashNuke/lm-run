import { tool } from "ai";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { globalConfigDir } from "../config";
import type { SessionConfig } from "../types";
import { describeModelsConfig } from "../model-utils";
import { v7 as uuidv7 } from "uuid";

// Cache for session states to avoid recreating sessions
const sessionStates = new Map<string, { sessionId: string; todoPath: string }>();

function getSessionKey(config: SessionConfig): string {
  // Create a unique key based on session characteristics
  const modelsDescription = describeModelsConfig(config.models);
  return `${config.sessionType}-${modelsDescription}`;
}

async function getOrCreateTodoSession(config: SessionConfig): Promise<{ sessionId: string; todoPath: string }> {
  const sessionKey = getSessionKey(config);

  if (sessionStates.has(sessionKey)) {
    return sessionStates.get(sessionKey)!;
  }

  const todoDir = path.join(globalConfigDir(), 'todos', sessionKey);

  // Ensure todo directory exists
  await fs.promises.mkdir(todoDir, { recursive: true });

  // Generate session ID and filename using only uuidv7
  const sessionId = uuidv7();
  const filename = `${sessionId}.todo.txt`;
  const todoPath = path.join(todoDir, filename);

  const sessionState = { sessionId, todoPath };
  sessionStates.set(sessionKey, sessionState);

  return sessionState;
}

// This would normally be injected or passed from the execution context
// For now, we'll need to create a mock config or find another way to get it
function getMockSessionConfig(): SessionConfig {
  return {
    sessionType: 'chat',
    models: {
      lite: { provider: 'openai', model: 'gpt-4o-mini' },
      work: { provider: 'openai', model: 'gpt-4o' },
      think: { provider: 'openai', model: 'gpt-4o' },
    },
  };
}

export const TodoWrite = tool({
  description: "Create and manage a structured task list for your current coding session",
  inputSchema: z.object({
    todos: z.array(
      z.object({
        content: z.string().min(1).describe("The task description"),
        status: z.enum(["pending", "in_progress", "completed"]).describe("Current status of the task"),
      })
    ).describe("The updated todo list"),
  }),
  execute: async ({ todos }) => {
    try {
      // TODO: Get actual session config from execution context
      const config = getMockSessionConfig();
      const { todoPath } = await getOrCreateTodoSession(config);

      // Format todos as text
      const todoText = todos
        .map((todo, index) => {
          const statusSymbol = {
            pending: "[ ]",
            in_progress: "[~]",
            completed: "[x]",
          }[todo.status];
          return `${index + 1}. ${statusSymbol} ${todo.content}`;
        })
        .join("\n");

      // Write to file
      await fs.promises.writeFile(todoPath, todoText, "utf-8");

      const summary = {
        pending: todos.filter(t => t.status === "pending").length,
        in_progress: todos.filter(t => t.status === "in_progress").length,
        completed: todos.filter(t => t.status === "completed").length,
      };

      return {
        results: `Todo list updated with ${todos.length} items (${summary.completed} completed, ${summary.in_progress} in progress, ${summary.pending} pending)`,
        todoPath,
        summary,
      };
    } catch (error) {
      return {
        results: `Error updating todo list: ${error}`,
      };
    }
  },
});