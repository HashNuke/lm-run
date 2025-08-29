import React from 'react';
import { Box, Text } from 'ink';
import { Spinner } from '../Spinner.js';
import type { ToolCallPart, ToolResultPart } from 'ai';
import type { SessionContext } from '../../../../types.js';

interface BashProps {
  toolCall: ToolCallPart;
  result?: ToolResultPart;
}

const truncateToLines = (text: string, maxLines: number) => {
  const lines = text.split('\n');
  if (lines.length <= maxLines) return text;
  return lines.slice(0, maxLines).join('\n') + `\n... (${lines.length - maxLines} more lines)`;
};

export const Bash: React.FC<BashProps> = ({ toolCall, result }) => {
  const input = toolCall.input || (toolCall as any).args;
  const command = input.command;
  const description = input.description;

  // Check for errors
  const hasError = result && result.output.type === 'text' &&
    (result.output.value?.includes('error') || result.output.value?.includes('Error'));

  if (result) {
    // Tool completed
    const statusSymbol = hasError ? '✕' : '✓';
    const headerText = description || command;

    const getOutputText = () => {
      const output = result.output;
      if (output.type === 'text') {
        return output.value || '';
      }
      return JSON.stringify(output);
    };

    let parsedOutput;
    try {
      parsedOutput = JSON.parse(getOutputText());
    } catch {
      // Fallback for non-JSON output
      const outputText = getOutputText();
      return (
        <Box flexDirection="column">
          <Box>
            <Text>{statusSymbol}   </Text>
            <Text bold color="#fb923c">Bash:</Text>
            <Text> {headerText}</Text>
          </Box>
          <Box flexDirection="column" paddingLeft={4}>
            <Text color="gray">$ {command}</Text>
            <Text color="gray">{truncateToLines(outputText, 3)}</Text>
          </Box>
        </Box>
      );
    }

    return (
      <Box flexDirection="column">
        <Box>
          <Text>{statusSymbol} </Text>
          <Text bold color="#fb923c">Bash:</Text>
          <Text> {headerText}</Text>
        </Box>
        <Box flexDirection="column" paddingLeft={4}>
          <Text color="gray">$ {command}</Text>
          {parsedOutput.stderr && parsedOutput.stderr.trim() && (
            <Text color="red">stderr: {truncateToLines(parsedOutput.stderr, 5)}</Text>
          )}
          {parsedOutput.stdout && parsedOutput.stdout.trim() && (
            <Text color="gray">{truncateToLines(parsedOutput.stdout, 3)}</Text>
          )}
          {(!parsedOutput.stdout || !parsedOutput.stdout.trim()) && (!parsedOutput.stderr || !parsedOutput.stderr.trim()) && (
            <Text color="gray">(no output)</Text>
          )}
        </Box>
      </Box>
    );
  } else {
    // Tool in progress
    const headerText = description || command;
    return (
      <Box>
        <Spinner type="tool" />
        <Text> </Text>
        <Text bold color="#fb923c">Bash:</Text>
        <Text> {headerText}</Text>
      </Box>
    );
  }
};
