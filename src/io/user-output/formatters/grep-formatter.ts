import { extractToolOutput, truncateWithCount, hasError } from '../utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';

export const formatGrepInitial: InitialFormatterFunction = (toolCall) => {
  const pattern = toolCall.args.pattern;
  const path = toolCall.args.path || '.';
  return `⠋ Grep: ${pattern} in ${path}`;
};

export const formatGrepResult: ResultFormatterFunction = (toolCall, result) => {
  const pattern = toolCall.args.pattern;
  const path = toolCall.args.path || '.';
  const output = extractToolOutput(result);
  
  if (hasError(result)) {
    return `🔧 Grep: ${pattern} in ${path}\n    ❌ No matches found`;
  }
  
  if (!output.trim()) {
    return `🔧 Grep: ${pattern} in ${path}\n    No matches found`;
  }
  
  const { text, totalLines } = truncateWithCount(output, 5);
  const matchCount = totalLines;
  
  return `🔧 Grep: ${pattern} in ${path}\n    ${text.replace(/\n/g, '\n    ')}`;
};