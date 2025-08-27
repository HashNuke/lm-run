import type { SessionConfig } from "./types";
import type { OutputHandler } from "./types";
import { describeModelsConfig } from "./model-utils";

export function displayChatIntro(config: SessionConfig, outputHandler: OutputHandler): void {
  const modelsDescription = describeModelsConfig(config.models);
  outputHandler.handleOutput(`👋 Interactive chat mode with ${modelsDescription}.`);
  outputHandler.handleOutput("🚪 Type 'exit', '/exit', or Ctrl+C to quit.");
  outputHandler.handleOutput("🛟 Utility commands: /help\n");
}
