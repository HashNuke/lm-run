import { extractToolOutput, truncateWithCount, hasError } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';

export const formatLSInitial: InitialFormatterFunction = (context, toolCall) => {
  return `⠋ LS: ${toolCall.args.path}`;
};

export const formatLSResult: ResultFormatterFunction = (context, toolCall, result) => {
  const path = toolCall.args.path;
  const output = extractToolOutput(result);
  
  if (hasError(result)) {
    return `🔧 LS: ${path}\n    ❌ ${output}`;
  }
  
  if (!output.trim()) {
    return `🔧 LS: ${path}\n    (empty directory)`;
  }
  
  const { text, totalLines } = truncateWithCount(output, 3);
  
  return `🔧 LS: ${path}\n    ${text.replace(/\n/g, '\n    ')}`;
};