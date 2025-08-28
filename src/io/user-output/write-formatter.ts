import { countLines, hasError, extractToolOutput } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from './types.js';

export const formatWriteInitial: InitialFormatterFunction = (context, toolCall) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  return `⠋ Write: ${toolInput.file_path}`;
};

export const formatWriteResult: ResultFormatterFunction = (context, toolCall, result) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  const filePath = toolInput.file_path;

  if (hasError(result)) {
    const output = extractToolOutput(result);
    return `🔧 Write: ${filePath}\n\t❌ ${output}`;
  }

  const lineCount = countLines(toolInput.content);
  return `🔧 Write: ${filePath}\n\t${lineCount} lines written`;
};
