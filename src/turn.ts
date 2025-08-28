import { generateText, streamText, type StreamTextResult, type ToolSet, type ModelMessage } from "ai";
import { toolRegistry } from "./tools/index.js";
import type { SessionContext } from "./types";
import { createOnStepFinishHandler } from "./step-handlers";
import { logger } from "./logger";
import { checkNextSpeaker } from "./next-speaker";
import { getModelsByMode } from "./models-by-mode";

export function executeTurn(
  context: SessionContext,
  messages: ModelMessage[],
  abortSignal: AbortSignal
): StreamTextResult<ToolSet, never> {
  const hasAllowedTools = toolRegistry.isYoloMode() || toolRegistry.getStats().allowed > 0;
  const modelsByMode = getModelsByMode();
  const model = modelsByMode.languageModel('work');
  const generateConfig: any = {
    model,
    messages,
    maxToolRoundtrips: 5,
    abortSignal: abortSignal
  };

  if (hasAllowedTools) {
    generateConfig.tools = toolRegistry.getAvailableTools();
  }

  logger.info('Starting turn execution', {
    hasTools: hasAllowedTools,
    messageCount: messages.length,
    model: 'work'
  });

  return streamText({
    ...generateConfig,
    onStepFinish: createOnStepFinishHandler(context)
  });
}
