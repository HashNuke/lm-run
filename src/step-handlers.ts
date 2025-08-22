import type { StepResult } from "ai";
import type { SessionConfig } from "./types";
import { recordTranscriptStep } from "./transcript";

/**
 * Creates an onStepFinish callback handler for AI SDK stream/generate operations
 * @param config The session configuration
 * @returns An async callback function for onStepFinish
 */
export function createOnStepFinishHandler(config: SessionConfig) {
  return async (stepResult: StepResult<any>) => {
    await recordTranscriptStep(config, stepResult);
  };
}