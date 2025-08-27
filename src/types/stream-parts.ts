/**
 * Stream part types for the new streaming format
 * These parts are received as the AI generates a response
 */

export interface ReasoningStartPart {
  type: "reasoning-start";
  id: string;
}

export interface ReasoningDeltaPart {
  type: "reasoning-delta";
  id: string;
  text: string;
}

export interface ReasoningEndPart {
  type: "reasoning-end";
  id: string;
}

export interface TextStartPart {
  type: "text-start";
  id: string;
}

export interface TextDeltaPart {
  type: "text-delta";
  id: string;
  text: string;
}

export interface TextEndPart {
  type: "text-end";
  id: string;
}

export interface ToolCallPart {
  type: "tool-call";
  toolCallId: string;
  toolName: string;
  input: any;
}

export interface ToolResultPart {
  type: "tool-result";
  toolCallId: string;
  toolName: string;
  input: any;
  output: any;
}

export interface FinishPart {
  type: "finish";
  finishReason: string;
  totalUsage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    reasoningTokens?: number;
    cachedInputTokens?: number;
  };
}

export interface FinishStepPart {
  type: "finish-step";
  finishReason: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
  providerMetadata?: any;
  response?: any;
}

export type StreamPart = 
  | ReasoningStartPart
  | ReasoningDeltaPart  
  | ReasoningEndPart
  | TextStartPart
  | TextDeltaPart
  | TextEndPart
  | ToolCallPart
  | ToolResultPart
  | FinishPart
  | FinishStepPart;

/**
 * State management for accumulating stream parts
 */
export interface StreamAccumulator {
  // Order tracking
  reasoningIds: string[];
  textPartIds: string[];
  toolUseIds: string[];
  
  // Content storage
  reasoningItems: Record<string, string>; // Accumulated text strings
  textParts: Record<string, string>;     // Accumulated text strings
  toolUseItems: Record<string, ToolCallPart | ToolResultPart>;
  
  // Completion tracking
  completedReasoning: Set<string>;
  completedText: Set<string>;
  
  // Display state
  cursorSaved: boolean;
  currentlyDisplaying: 'reasoning' | 'text' | 'tools' | null;
}