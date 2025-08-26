import { extractToolOutput, truncateWithCount, hasError } from '../utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';

export const formatBashInitial: InitialFormatterFunction = (toolCall) => {
  return `⠋ Bash: ${toolCall.args.command}`;
};

export const formatBashResult: ResultFormatterFunction = (toolCall, result) => {
  const command = toolCall.args.command;
  const output = extractToolOutput(result);
  
  if (hasError(result)) {
    const { text } = truncateWithCount(output, 5);
    return `🔧 Bash: ${command}\n    ${text}`;
  }
  
  if (!output.trim()) {
    return `🔧 Bash: ${command}\n    (no output)`;
  }
  
  const { text } = truncateWithCount(output, 5);
  return `🔧 Bash: ${command}\n    ${text.replace(/\n/g, '\n    ')}`;
};