import type { StepResult } from "ai";
import type { SessionContext } from "./types";
import { recordTranscriptStep } from "./transcript";

/**
 * Creates an onStepFinish callback handler for AI SDK stream/generate operations
 * @param context The session context
 * @returns An async callback function for onStepFinish
 */
export function createOnStepFinishHandler(context: SessionContext) {
  return async (stepResult: StepResult<any>) => {
    await recordTranscriptStep(context, stepResult);
  };
}