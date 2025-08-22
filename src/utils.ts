import type { SessionConfig } from "./types";
import type { OutputHandler } from "./types";

export function displayChatIntro(config: SessionConfig, outputHandler: OutputHandler): void {
  outputHandler.publishOutput(`Interactive chat mode with ${config.provider}/${config.model}.`);
  outputHandler.publishOutput("Type 'exit', '/exit', or Ctrl+C to quit.");
  outputHandler.publishOutput("Commands: llm-run:tools - list available tools, llm-run:tool-info <name> - show tool details\n");
}