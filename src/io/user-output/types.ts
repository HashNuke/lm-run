import type { ToolCallPart, ToolResultPart } from 'ai';
import type { SessionContext } from '../../types';

export interface ToolFormatter {
  formatInitial(context: SessionContext, toolCall: ToolCallPart): string;
  formatResult(context: SessionContext, toolCall: ToolCallPart, result: ToolResultPart): string;
}

// Standard formatter functions
export type InitialFormatterFunction = (context: SessionContext, toolCall: ToolCallPart) => string;
export type ResultFormatterFunction = (context: SessionContext, toolCall: ToolCallPart, result: ToolResultPart) => string;