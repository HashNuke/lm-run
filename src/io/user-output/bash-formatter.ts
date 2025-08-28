import { extractToolOutput, truncateWithCount, hasError } from './utils';
import type { InitialFormatterFunction, ResultFormatterFunction } from './types';
import { getAnsiColor, theme } from '../../theme';
import type { ToolCallPart } from 'ai';

export const formatBashInitial: InitialFormatterFunction = (context, toolCall: ToolCallPart) => {
  // we do this because in toolCall coming as part of StreamResult.toolCalls, we get args.
  // but when using the fullStream, we get input.
  const toolInput = toolCall.input ||(toolCall as any).args
  const toolColor = getAnsiColor(theme.toolName);
  const bold = '\x1b[1m';
  const reset = '\x1b[0m';

  if (toolInput.description) {
    return `⠋ ${bold}${toolColor}Bash: ${toolInput.description}${reset}`;
  }
  return `⠋ ${bold}${toolColor}Bash: ${toolInput.command}${reset}`;
};

export const formatBashResult: ResultFormatterFunction = (context, toolCall, result) => {
  const toolInput = toolCall.input ||(toolCall as any).args
  const command = toolInput.command;
  const description = toolInput.description;
  const toolColor = getAnsiColor(theme.toolName);
  const bold = '\x1b[1m';
  const reset = '\x1b[0m';

  if (hasError(result)) {
    const output = extractToolOutput(result);
    const { text } = truncateWithCount(output, 5);
    const header = description ? `🔧 ${bold}${toolColor}Bash: ${description}${reset}` : `🔧 ${bold}${toolColor}Bash: ${command}${reset}`;
    return `${header}\n    $ ${command}\n    ${text.replace(/\n/g, '\n    ')}`;
  }

  // Parse the JSON output from the Bash tool
  let parsedOutput;
  try {
    const rawOutput = extractToolOutput(result);
    parsedOutput = JSON.parse(rawOutput);
  } catch (e) {
    // Fallback if not JSON
    const output = extractToolOutput(result);
    const { text } = truncateWithCount(output, 5);
    const header = description ? `🔧 ${bold}${toolColor}Bash: ${description}${reset}` : `🔧 ${bold}${toolColor}Bash: ${command}${reset}`;
    return `${header}\n    $ ${command}\n    ${text.replace(/\n/g, '\n    ')}`;
  }

  const header = description ? `🔧 ${bold}${toolColor}Bash: ${description}${reset}` : `🔧 ${bold}${toolColor}Bash: ${command}${reset}`;
  let resultText = `${header}\n    $ ${command}`;

  // Show stderr first if present
  if (parsedOutput.stderr && parsedOutput.stderr.trim()) {
    const { text } = truncateWithCount(parsedOutput.stderr, 5);
    resultText += `\n    stderr: ${text.replace(/\n/g, '\n    ')}`;
  }

  // Show stdout
  if (parsedOutput.stdout && parsedOutput.stdout.trim()) {
    const { text } = truncateWithCount(parsedOutput.stdout, 5);
    resultText += `\n    ${text.replace(/\n/g, '\n    ')}`;
  } else if (!parsedOutput.stderr || !parsedOutput.stderr.trim()) {
    resultText += '\n    (no output)';
  }

  return resultText;
};
