import { extractToolOutput, truncateWithCount, hasError } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from './types.js';

export const formatGrepInitial: InitialFormatterFunction = (context, toolCall) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  const pattern = toolInput.pattern;
  const path = toolInput.path || '.';
  return `⠋ Grep: ${pattern} in ${path}`;
};

export const formatGrepResult: ResultFormatterFunction = (context, toolCall, result) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  const pattern = toolInput.pattern;
  const path = toolInput.path || '.';
  const output = extractToolOutput(result);

  if (hasError(result)) {
    return `🔧 Grep: No matches found for "${pattern}" in ${path}`;
  }

  if (!output.trim()) {
    return `🔧 Grep: No matches found for "${pattern}" in ${path}`;
  }

  // Parse the output to get matches
  let matches: string[] = [];
  let totalCount = 0;

  try {
    // Try to parse as JSON first (in case it's structured output)
    const parsed = JSON.parse(output);
    if (Array.isArray(parsed.files)) {
      matches = parsed.files;
      totalCount = parsed.count || matches.length;
    } else if (Array.isArray(parsed)) {
      matches = parsed;
      totalCount = matches.length;
    } else if (parsed.count !== undefined) {
      totalCount = parsed.count;
      matches = parsed.files || [];
    }
  } catch {
    // Fallback: split by lines
    matches = output.trim().split('\n').filter(m => m.trim());
    totalCount = matches.length;
  }

  if (matches.length === 0) {
    return `🔧 Grep: No matches found for "${pattern}" in ${path}`;
  }

  const displayMatches = matches.slice(0, 3);
  if (matches.length <= 3) {
    return `🔧 Grep: ${displayMatches.join(', ')} (${totalCount} matches)`;
  } else {
    return `🔧 Grep: ${displayMatches.join(', ')}... of total ${totalCount} matches`;
  }
};
