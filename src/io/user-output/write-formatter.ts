import { countLines, hasError, extractToolOutput } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';

export const formatWriteInitial: InitialFormatterFunction = (context, toolCall) => {
  return `⠋ Write: ${toolCall.args.file_path}`;
};

export const formatWriteResult: ResultFormatterFunction = (context, toolCall, result) => {
  const filePath = toolCall.args.file_path;
  
  if (hasError(result)) {
    const output = extractToolOutput(result);
    return `🔧 Write: ${filePath}\n\t❌ ${output}`;
  }
  
  const lineCount = countLines(toolCall.args.content);
  return `🔧 Write: ${filePath}\n\t${lineCount} lines written`;
};