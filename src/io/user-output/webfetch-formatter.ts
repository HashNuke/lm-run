import { extractToolOutput, truncateWithCount, hasError } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from './types.js';

export const formatWebFetchInitial: InitialFormatterFunction = (context, toolCall) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  return `⠋ WebFetch: ${toolInput.url}`;
};

export const formatWebFetchResult: ResultFormatterFunction = (context, toolCall, result) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  const url = toolInput.url;
  const output = extractToolOutput(result);

  if (hasError(result)) {
    return `🔧 WebFetch: ${url}\n    ❌ ${output}`;
  }

  if (!output.trim()) {
    return `🔧 WebFetch: ${url}\n    (no content extracted)`;
  }

  const { text } = truncateWithCount(output, 3);
  const size = output.length;

  return `🔧 WebFetch: ${url}\n    Content extracted (${size} chars)\n    ${text.replace(/\n/g, '\n    ')}`;
};
