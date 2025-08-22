import type { SessionConfig } from "./types";
import type { OutputHandler } from "./types";
import { describeModelsConfig } from "./model-utils";

export function displayChatIntro(config: SessionConfig, outputHandler: OutputHandler): void {
  const modelsDescription = describeModelsConfig(config.models);
  outputHandler.publishOutput(`Interactive chat mode with ${modelsDescription}.`);
  outputHandler.publishOutput("Type 'exit', '/exit', or Ctrl+C to quit.");
  outputHandler.publishOutput("Commands: llm-run:tools - list available tools, llm-run:tool-info <name> - show tool details\n");
}