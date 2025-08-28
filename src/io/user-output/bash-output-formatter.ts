import { extractToolOutput, truncateWithCount, hasError } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from './types.js';

export const formatBashOutputInitial: InitialFormatterFunction = (context, toolCall) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  return `⠋ BashOutput: ${toolInput.bash_id}`;
};

export const formatBashOutputResult: ResultFormatterFunction = (context, toolCall, result) => {
  const toolInput = toolCall.input || (toolCall as any).args;
  const bashId = toolInput.bash_id;
  const output = extractToolOutput(result);

  if (hasError(result)) {
    return `🔧 BashOutput: ${bashId}\n    ❌ ${output}`;
  }

  if (!output.trim()) {
    return `🔧 BashOutput: ${bashId}\n    (no output)`;
  }

  const { text } = truncateWithCount(output, 5);
  return `🔧 BashOutput: ${bashId}\n    ${text.replace(/\n/g, '\n    ')}`;
};
