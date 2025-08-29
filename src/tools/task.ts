// src/tools/task.ts

import { tool, type ToolCallOptions, type ModelMessage } from "ai";
import { z } from "zod";
import type { SessionContext, SessionConfig, IoHandler } from "../types";
import { setup } from "../setup";
import { runAiTurns } from "../sessions/ai-turns";
import { createInitMessages, callHandlers } from "../sessions/utils";
import { LogHandler } from "../io/log-handler";

const outputSchema = z.string().describe("Output from the task.");

const inputSchema = z.object({
  prompt: z.string().describe("The prompt to send to the AI session."),
  description: z
    .string()
    .optional()
    .describe("Description of the goal for this tool call in a few words."),
});

type OutputType = z.infer<typeof outputSchema>;
type InputType = z.infer<typeof inputSchema>;

class TaskOutputHandler implements IoHandler {
  private output: string[] = [];

  async handleStreamResult(turnResult: any): Promise<void> {
    const text = await turnResult.text;
    if (text) {
      this.output.push(text);
    }
  }

  getOutput(): string {
    return this.output.join("");
  }
}

export const Task = (context: SessionContext) =>
  tool({
    description:
      "Runs a task with a given prompt and returns the final output.",
    inputSchema: inputSchema,
    outputSchema: outputSchema,
    execute: async (
      { prompt }: InputType,
      toolCallOptions: ToolCallOptions,
    ): Promise<OutputType> => {
      try {
        // Create a new session config based on the current context
        const taskConfig: SessionConfig = {
          ...context.config,
          sessionType: "run",
          initialPrompt: prompt
        };

        // Initialize a new, independent AI session
        const taskContext = await setup(taskConfig);

        // Create minimal handlers - just output collection and logging
        const outputHandler = new TaskOutputHandler();
        const handlers: IoHandler[] = [
          outputHandler,
          new LogHandler(taskContext.id),
        ];

        // Initialize conversation with system messages
        const messages = createInitMessages(taskConfig);

        // Add user message to conversation
        const userMessage: ModelMessage = { role: "user", content: prompt };
        messages.push(userMessage);

        // Run AI turns to get the response
        await runAiTurns(taskContext, handlers, messages);

        // Extract the final output
        const finalOutput = outputHandler.getOutput();

        // If no output was captured, extract from final message
        if (!finalOutput && messages.length > 0) {
          const lastMessage = messages[messages.length - 1];
          if (
            lastMessage.role === "assistant" &&
            typeof lastMessage.content === "string"
          ) {
            return lastMessage.content;
          }
        }

        return finalOutput || "Task completed successfully";
      } catch (error: any) {
        console.error("Error running task:", error);
        return `Error: Task failed to execute. ${error.message}`;
      }
    },
  });
