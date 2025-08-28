import type { ToolCallPart, ToolResultPart } from 'ai';
import type { InitialFormatterFunction, ResultFormatterFunction } from './types.js';
import type { SessionContext } from '../../types';

// Import all formatters
import { formatBashInitial, formatBashResult } from './bash-formatter.js';
import { formatBashOutputInitial, formatBashOutputResult } from './bash-output-formatter.js';
import { formatKillBashInitial, formatKillBashResult } from './kill-bash-formatter.js';
import { formatGrepInitial, formatGrepResult } from './grep-formatter.js';
import { formatGlobInitial, formatGlobResult } from './glob-formatter.js';
import { formatReadInitial, formatReadResult } from './read-formatter.js';
import { formatWriteInitial, formatWriteResult } from './write-formatter.js';
import { formatEditInitial, formatEditResult } from './edit-formatter.js';
import { formatLSInitial, formatLSResult } from './ls-formatter.js';
import { formatTodoWriteInitial, formatTodoWriteResult } from './todowrite-formatter.js';
import { formatWebFetchInitial, formatWebFetchResult } from './webfetch-formatter.js';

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

export function formatToolInitial(context: SessionContext, toolCall: ToolCallPart): string {
  const formatter = initialFormatters[toolCall.toolName];
  if (formatter) {
    return formatter(context, toolCall);
  }

  // Fallback for unknown tools
  const toolInput = toolCall.input ||(toolCall as any).args
  return `⠋ ${toolCall.toolName}: ${JSON.stringify(toolInput)}`;
}

export function formatToolResult(context: SessionContext, toolCall: ToolCallPart, result: ToolResultPart): string {
  const formatter = resultFormatters[toolCall.toolName];
  if (formatter) {
    return formatter(context, toolCall, result);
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
