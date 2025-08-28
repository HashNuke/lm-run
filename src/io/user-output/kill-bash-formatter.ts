import { extractToolOutput, hasError } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from './types.js';

export const formatKillBashInitial: InitialFormatterFunction = (context, toolCall) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  return `⠋ KillBash: ${toolInput.bash_id}`;
};

export const formatKillBashResult: ResultFormatterFunction = (context, toolCall, result) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  const shellId = toolInput.bash_id;

  if (hasError(result)) {
    const output = extractToolOutput(result);
    return `🔧 KillBash: ${shellId}\n    ❌ ${output}`;
  }

  return `🔧 KillBash: ${shellId}\n    ✅ Process terminated`;
};
