import { extractToolOutput, truncateWithCount, hasError } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';

export const formatGlobInitial: InitialFormatterFunction = (context, toolCall) => {
  return `⠋ Glob: ${toolCall.args.pattern}`;
};

export const formatGlobResult: ResultFormatterFunction = (context, toolCall, result) => {
  const pattern = toolCall.args.pattern;
  const output = extractToolOutput(result);
  
  if (hasError(result)) {
    return `🔧 Glob: No files found for ${pattern}`;
  }
  
  if (!output.trim()) {
    return `🔧 Glob: No files found for ${pattern}`;
  }
  
  // Parse the output to get files
  let files: string[] = [];
  let totalCount = 0;
  
  try {
    // Try to parse as JSON first (in case it's structured output)
    const parsed = JSON.parse(output);
    if (Array.isArray(parsed.files)) {
      files = parsed.files;
      totalCount = parsed.count || files.length;
    } else if (Array.isArray(parsed)) {
      files = parsed;
      totalCount = files.length;
    }
  } catch {
    // Fallback: split by lines
    files = output.trim().split('\n').filter(f => f.trim());
    totalCount = files.length;
  }
  
  if (files.length === 0) {
    return `🔧 Glob: No files found for ${pattern}`;
  }
  
  const displayFiles = files.slice(0, 3);
  if (files.length <= 3) {
    return `🔧 Glob: ${displayFiles.join(', ')} (${totalCount} files)`;
  } else {
    return `🔧 Glob: ${displayFiles.join(', ')}... of total ${totalCount} files`;
  }
};