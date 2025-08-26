import type { ToolCallPart, ToolResultPart } from 'ai';
import type { InitialFormatterFunction, ResultFormatterFunction } from './types.js';

// Import all formatters
import { formatBashInitial, formatBashResult } from './formatters/bash-formatter.js';
import { formatBashOutputInitial, formatBashOutputResult } from './formatters/bash-output-formatter.js';
import { formatKillBashInitial, formatKillBashResult } from './formatters/kill-bash-formatter.js';
import { formatGrepInitial, formatGrepResult } from './formatters/grep-formatter.js';
import { formatGlobInitial, formatGlobResult } from './formatters/glob-formatter.js';
import { formatReadInitial, formatReadResult } from './formatters/read-formatter.js';
import { formatWriteInitial, formatWriteResult } from './formatters/write-formatter.js';
import { formatEditInitial, formatEditResult } from './formatters/edit-formatter.js';
import { formatLSInitial, formatLSResult } from './formatters/ls-formatter.js';
import { formatTodoWriteInitial, formatTodoWriteResult } from './formatters/todowrite-formatter.js';
import { formatWebFetchInitial, formatWebFetchResult } from './formatters/webfetch-formatter.js';

// Formatter registry
const initialFormatters: Record<string, InitialFormatterFunction> = {
  'Bash': formatBashInitial,
  'BashOutput': formatBashOutputInitial,
  'KillBash': formatKillBashInitial,
  'Grep': formatGrepInitial,
  'Glob': formatGlobInitial,
  'Read': formatReadInitial,
  'Write': formatWriteInitial,
  'Edit': formatEditInitial,
  'LS': formatLSInitial,
  'TodoWrite': formatTodoWriteInitial,
  'WebFetch': formatWebFetchInitial,
};

const resultFormatters: Record<string, ResultFormatterFunction> = {
  'Bash': formatBashResult,
  'BashOutput': formatBashOutputResult,
  'KillBash': formatKillBashResult,
  'Grep': formatGrepResult,
  'Glob': formatGlobResult,
  'Read': formatReadResult,
  'Write': formatWriteResult,
  'Edit': formatEditResult,
  'LS': formatLSResult,
  'TodoWrite': formatTodoWriteResult,
  'WebFetch': formatWebFetchResult,
};

export function formatToolInitial(toolCall: ToolCallPart): string {
  const formatter = initialFormatters[toolCall.toolName];
  if (formatter) {
    return formatter(toolCall);
  }
  
  // Fallback for unknown tools
  return `⠋ ${toolCall.toolName}: ${JSON.stringify(toolCall.args)}`;
}

export function formatToolResult(toolCall: ToolCallPart, result: ToolResultPart): string {
  const formatter = resultFormatters[toolCall.toolName];
  if (formatter) {
    return formatter(toolCall, result);
  }
  
  // Fallback for unknown tools
  const output = result.output;
  let outputText = '';
  
  if (output.type === 'text') {
    outputText = output.value || '';
  } else if (output.type === 'json') {
    outputText = JSON.stringify(output.value, null, 2);
  } else {
    outputText = JSON.stringify(output);
  }
  
  if (outputText.length > 100) {
    outputText = outputText.substring(0, 100) + '...';
  }
  
  return `🔧 ${toolCall.toolName}: ${outputText}`;
}