import type { ToolCallPart, TextStreamPart, ToolSet, ToolResultPart } from "ai";

export interface TurnState {
  reasoningIds: string[];
  textPartIds: string[];
  toolUseIds: string[];
  reasoningItems: Record<string, string>;
  textParts: Record<string, string>;
  toolUseItems: Record<string, { call: ToolCallPart; result?: ToolResultPart }>;
  toolStatuses: Record<string, 'in-progress' | 'completed' | 'error'>;
}

export class StreamStateManager {
  private currentTurnState: TurnState = {
    reasoningIds: [],
    textPartIds: [],
    toolUseIds: [],
    reasoningItems: {},
    textParts: {},
    toolUseItems: {},
    toolStatuses: {}
  };
  private reasoningComplete: boolean = false;
  private static readonly MAX_PARTS_PER_TYPE = 50; // Limit to prevent memory issues

  // Exact same logic as user-io.ts
  handleReasoningStart(part: TextStreamPart<ToolSet>): void {
    const partId = (part as any).id;
    this.currentTurnState.reasoningIds.push(partId);
    this.currentTurnState.reasoningItems[partId] = '';
  }

  handleReasoningDelta(part: TextStreamPart<ToolSet>): void {
    const partId = (part as any).id;
    this.currentTurnState.reasoningItems[partId] += (part as any).text;
  }

  handleReasoningEnd(part: TextStreamPart<ToolSet>): void {
    this.reasoningComplete = true;
  }

  handleTextStart(part: TextStreamPart<ToolSet>): void {
    const partId = (part as any).id;
    this.currentTurnState.textPartIds.push(partId);
    this.currentTurnState.textParts[partId] = '';
  }

  handleTextDelta(part: TextStreamPart<ToolSet>): void {
    const partId = (part as any).id;
    this.currentTurnState.textParts[partId] += (part as any).text;
  }

  handleTextEnd(part: TextStreamPart<ToolSet>): void {
    // Text is complete
  }

  handleToolCallStream(part: ToolCallPart): void {
    this.currentTurnState.toolUseIds.push(part.toolCallId);
    this.currentTurnState.toolUseItems[part.toolCallId] = { call: part };
    this.currentTurnState.toolStatuses[part.toolCallId] = 'in-progress';
  }

  handleToolResultStream(part: ToolResultPart): void {
    if (this.currentTurnState.toolUseItems[part.toolCallId]) {
      this.currentTurnState.toolUseItems[part.toolCallId].result = part;
      
      // Determine status based on result
      const hasError = part.output?.type === 'error' || 
                      (typeof part.output === 'object' && 'error' in part.output);
      
      this.currentTurnState.toolStatuses[part.toolCallId] = 
        hasError ? 'error' : 'completed';
    }
  }

  resetStreamingState(): void {
    this.currentTurnState = {
      reasoningIds: [],
      textPartIds: [],
      toolUseIds: [],
      reasoningItems: {},
      textParts: {},
      toolUseItems: {},
      toolStatuses: {}
    };
    this.reasoningComplete = false;
  }

  // Get current state for React
  getCurrentState(): TurnState & { reasoningComplete: boolean } {
    return {
      ...this.currentTurnState,
      reasoningComplete: this.reasoningComplete
    };
  }
}