import { extractToolOutput, truncateWithCount, hasError } from '../utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';

export const formatGlobInitial: InitialFormatterFunction = (toolCall) => {
  return `⠋ Glob: ${toolCall.args.pattern}`;
};

export const formatGlobResult: ResultFormatterFunction = (toolCall, result) => {
  const pattern = toolCall.args.pattern;
  const output = extractToolOutput(result);
  
  if (hasError(result)) {
    return `🔧 Glob: ${pattern}\n    ❌ No files found`;
  }
  
  if (!output.trim()) {
    return `🔧 Glob: ${pattern}\n    No files found`;
  }
  
  const { text, totalLines } = truncateWithCount(output, 5);
  
  return `🔧 Glob: ${pattern}\n    ${text.replace(/\n/g, '\n    ')}`;
};