import type { SessionConfig } from "./types";
import type { StepData } from "./transcript";
import { recordTranscriptStep } from "./transcript";

/**
 * Creates an onStepFinish callback handler for AI SDK stream/generate operations
 * @param config The session configuration
 * @returns An async callback function for onStepFinish
 */
export function createOnStepFinishHandler(config: SessionConfig) {
  return async (stepResult: any) => {
    const stepData: StepData = {
      stepType: stepResult.stepType,
      finishReason: stepResult.finishReason,
      usage: stepResult.usage,
      text: stepResult.text,
      reasoning: stepResult.reasoning,
      sources: stepResult.sources,
      files: stepResult.files,
      toolCalls: stepResult.toolCalls,
      toolResults: stepResult.toolResults
    };
    
    await recordTranscriptStep(config, stepData);
  };
}