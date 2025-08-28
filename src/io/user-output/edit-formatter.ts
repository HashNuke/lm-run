import { generateDiff, hasError, extractToolOutput } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from './types.js';
import { readFileSync } from 'fs';

export const formatEditInitial: InitialFormatterFunction = (context, toolCall) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  return `⠋ Edit: ${toolInput.file_path}`;
};

export const formatEditResult: ResultFormatterFunction = (context, toolCall, result) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  const filePath = toolInput.file_path;

  if (hasError(result)) {
    const output = extractToolOutput(result);
    return `🔧 Edit: ${filePath}\n    ❌ ${output}`;
  }

  // Try to read the file before and after to show diff
  try {
    // For a real implementation, we'd need to store the before state
    // For now, just show a success message with the change info
    const oldString = toolInput.old_string;
    const newString = toolInput.new_string;
    const replaceAll = toolInput.replace_all;

    let diffText = '';
    if (oldString && newString) {
      diffText = `\n-   ${oldString}\n+   ${newString}`;
      if (replaceAll) {
        diffText += '\n    (replaced all occurrences)';
      }
    } else {
      diffText = '\n    Changes applied successfully';
    }

    return `🔧 Edit: ${filePath}${diffText}`;
  } catch (error) {
    return `🔧 Edit: ${filePath}\n    ✅ Changes applied`;
  }
};
