import { generateDiff, hasError, extractToolOutput } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';
import { readFileSync } from 'fs';

export const formatEditInitial: InitialFormatterFunction = (context, toolCall) => {
  return `⠋ Edit: ${toolCall.args.file_path}`;
};

export const formatEditResult: ResultFormatterFunction = (context, toolCall, result) => {
  const filePath = toolCall.args.file_path;
  
  if (hasError(result)) {
    const output = extractToolOutput(result);
    return `🔧 Edit: ${filePath}\n    ❌ ${output}`;
  }
  
  // Try to read the file before and after to show diff
  try {
    // For a real implementation, we'd need to store the before state
    // For now, just show a success message with the change info
    const oldString = toolCall.args.old_string;
    const newString = toolCall.args.new_string;
    const replaceAll = toolCall.args.replace_all;
    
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