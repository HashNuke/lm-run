import { extractToolOutput, truncateWithCount, hasError } from '../utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';

export const formatReadInitial: InitialFormatterFunction = (toolCall) => {
  return `⠋ Read: ${toolCall.args.file_path}`;
};

export const formatReadResult: ResultFormatterFunction = (toolCall, result) => {
  const filePath = toolCall.args.file_path;
  
  if (hasError(result)) {
    return `🔧 Read: File read failed - ${filePath}`;
  }
  
  return `🔧 Read: File read ${filePath}`;
};