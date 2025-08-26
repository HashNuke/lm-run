import type { ToolCallPart, ToolResultPart } from 'ai';

export interface ToolFormatter {
  formatInitial(toolCall: ToolCallPart): string;
  formatResult(toolCall: ToolCallPart, result: ToolResultPart): string;
}

// Standard formatter functions
export type InitialFormatterFunction = (toolCall: ToolCallPart) => string;
export type ResultFormatterFunction = (toolCall: ToolCallPart, result: ToolResultPart) => string;