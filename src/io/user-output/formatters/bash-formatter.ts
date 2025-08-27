import { extractToolOutput, truncateWithCount, hasError } from '../utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';
import { getAnsiColor, theme } from '../../../theme.js';

export const formatBashInitial: InitialFormatterFunction = (toolCall) => {
  const description = toolCall.args.description;
  const toolColor = getAnsiColor(theme.toolName);
  const bold = '\x1b[1m';
  const reset = '\x1b[0m';
  
  if (description) {
    return `⠋ ${bold}${toolColor}Bash: ${description}${reset}`;
  }
  return `⠋ ${bold}${toolColor}Bash: ${toolCall.args.command}${reset}`;
};

export const formatBashResult: ResultFormatterFunction = (toolCall, result) => {
  const command = toolCall.args.command;
  const description = toolCall.args.description;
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