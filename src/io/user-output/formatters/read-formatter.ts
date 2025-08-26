import { extractToolOutput, truncateWithCount, hasError } from '../utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';

export const formatReadInitial: InitialFormatterFunction = (toolCall) => {
  return `⠋ Read: ${toolCall.args.file_path}`;
};

export const formatReadResult: ResultFormatterFunction = (toolCall, result) => {
  const filePath = toolCall.args.file_path;
  const output = extractToolOutput(result);
  
  if (hasError(result)) {
    return `🔧 Read: ${filePath}\n    ❌ ${output}`;
  }
  
  if (!output.trim()) {
    return `🔧 Read: ${filePath}\n    (empty file)`;
  }
  
  const { text, totalLines } = truncateWithCount(output, 5);
  const offset = toolCall.args.offset || 1;
  const limit = toolCall.args.limit;
  
  let summary = '';
  if (limit) {
    summary = ` (showing lines ${offset}-${offset + limit - 1} of ${totalLines})`;
  } else {
    summary = ` (${totalLines} lines)`;
  }
  
  return `🔧 Read: ${filePath}${summary}\n    ${text.replace(/\n/g, '\n    ')}`;
};