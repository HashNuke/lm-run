import { generateText, type GenerateTextResult, type ToolSet, type ModelMessage } from "ai";
import { toolRegistry } from "./tools/index.js";
import type { SessionConfig } from "./types";
import { createOnStepFinishHandler } from "./step-handlers";
import { logger } from "./logger";
import { checkNextSpeaker } from "./next-speaker";
import { getModelForMode } from "./model-utils";
import { getModelsByMode } from "./models-by-mode";

export async function executeTurn(
  config: SessionConfig,
  messages: ModelMessage[]
): Promise<GenerateTextResult<ToolSet, never>> {
  const hasAllowedTools = toolRegistry.isYoloMode() || toolRegistry.getStats().allowed > 0;
  const modelsByMode = getModelsByMode();
  const model = modelsByMode.languageModel('work');
  const modelConfig = getModelForMode(config.models, 'work');
  const generateConfig: any = {
    model,
    messages,
    maxToolRoundtrips: 5,
  };

  if (hasAllowedTools) {
    generateConfig.tools = toolRegistry.getAvailableTools();
  }

  logger.info('Starting turn execution', {
    hasTools: hasAllowedTools,
    messageCount: messages.length,
    provider: modelConfig.provider,
    model: modelConfig.model
  });

  return generateText({
    ...generateConfig,
    onStepFinish: createOnStepFinishHandler(config)
  });
}
