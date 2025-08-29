import React from 'react';
import { Box, Text } from 'ink';
import { Spinner } from './Spinner.js';
import type { ToolCallPart, ToolResultPart } from 'ai';
import type { SessionContext } from '../../../types.js';

interface ToolCallProps {
  toolCall: ToolCallPart;
  result?: ToolResultPart;
  context: SessionContext;
}

export const ToolCall: React.FC<ToolCallProps> = ({ toolCall, result, context }) => {
  // Format tool input preview
  const formatInputPreview = () => {
    const input = toolCall.input || (toolCall as any).args;

    // Special formatting for common tools
    if (toolCall.toolName === 'Bash') {
      return input.command || JSON.stringify(input);
    } else if (toolCall.toolName === 'Read') {
      return input.file_path || JSON.stringify(input);
    } else if (toolCall.toolName === 'Grep') {
      const pattern = input.pattern || '';
      const glob = input.glob ? ` (${input.glob})` : '';
      return `${pattern}${glob}`;
    } else if (toolCall.toolName === 'Glob') {
      return input.pattern || JSON.stringify(input);
    }

    // Default: stringify input
    const str = JSON.stringify(input);
    return str.length > 50 ? str.substring(0, 50) + '...' : str;
  };

  // Format result output
  const formatResultOutput = () => {
    if (!result) return null;

    const output = result.output;
    let outputText = '';

    if (output.type === 'text') {
      outputText = output.value || '';
    } else if (output.type === 'json') {
      outputText = JSON.stringify(output.value, null, 2);
    } else {
      outputText = JSON.stringify(output);
    }

    // Truncate long outputs
    if (outputText.length > 200) {
      outputText = outputText.substring(0, 200) + '...';
    }

    return outputText;
  };

  if (result) {
    // Tool completed - show result
    const resultText = formatResultOutput();
    return (
      <Box flexDirection="column">
        <Box>
          <Text>🔧 </Text>
          <Text bold color="#fb923c">{toolCall.toolName}:</Text>
          <Text> {formatInputPreview()}</Text>
        </Box>
        {resultText && (
          <Box paddingLeft={4}>
            <Text>{resultText}</Text>
          </Box>
        )}
      </Box>
    );
  } else {
    // Tool in progress - show spinner
    return (
      <Box>
        <Spinner type="tool" />
        <Text>  </Text>
        <Text bold color="#fb923c">{toolCall.toolName}:</Text>
        <Text> {formatInputPreview()}</Text>
      </Box>
    );
  }
};
