import { extractToolOutput, hasError } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';

export const formatKillBashInitial: InitialFormatterFunction = (context, toolCall) => {
  return `⠋ KillBash: ${toolCall.args.shell_id}`;
};

export const formatKillBashResult: ResultFormatterFunction = (context, toolCall, result) => {
  const shellId = toolCall.args.shell_id;
  
  if (hasError(result)) {
    const output = extractToolOutput(result);
    return `🔧 KillBash: ${shellId}\n    ❌ ${output}`;
  }
  
  return `🔧 KillBash: ${shellId}\n    ✅ Process terminated`;
};