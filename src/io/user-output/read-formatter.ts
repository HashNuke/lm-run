import { extractToolOutput, truncateWithCount, hasError } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from './types.js';

export const formatReadInitial: InitialFormatterFunction = (context, toolCall) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  return `⠋ Read: ${toolInput.file_path}`;
};

export const formatReadResult: ResultFormatterFunction = (context, toolCall, result) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  const filePath = toolInput.file_path;

  if (hasError(result)) {
    return `🔧 Read: File read failed - ${filePath}`;
  }

  return `🔧 Read: File read ${filePath}`;
};
