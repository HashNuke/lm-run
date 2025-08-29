import React from 'react';
import { Box, Text } from 'ink';
import { Spinner } from '../Spinner.js';
import type { ToolCallPart, ToolResultPart } from 'ai';

interface SimpleToolOutputProps {
  toolCall: ToolCallPart;
  result?: ToolResultPart;
}

export const SimpleToolOutput: React.FC<SimpleToolOutputProps> = ({ toolCall, result }) => {
  const input = toolCall.input || (toolCall as any).args;

  // Format input preview for header
  const formatInputPreview = () => {
    if (toolCall.toolName === 'Read') {
      return input.file_path;
    } else if (toolCall.toolName === 'Grep') {
      const pattern = input.pattern || '';
      const glob = input.glob ? ` (${input.glob})` : '';
      return `${pattern}${glob}`;
    } else if (toolCall.toolName === 'Glob') {
      return input.pattern;
    } else if (toolCall.toolName === 'WebFetch') {
      return input.url;
    } else if (toolCall.toolName === 'Edit' || toolCall.toolName === 'MultiEdit') {
      return input.file_path;
    } else if (toolCall.toolName === 'Write') {
      return input.file_path;
    } else if (toolCall.toolName === 'KillBash') {
      return input.shell_id;
    } else if ((toolCall as any).input.description) {
      return (toolCall as any).input.description;
    }
    // Default fallback
    const str = JSON.stringify(input);
    return str.length > 50 ? str.substring(0, 50) + '...' : str;
  };

  if (result) {
    // Tool completed
    const getOutputText = () => {
      const output = result.output;
      if (output.type === 'text') {
        return output.value || '';
      } else if (output.type === 'json') {
        return JSON.stringify(output.value, null, 2);
      }
      return JSON.stringify(output);
    };

    const outputText = getOutputText();
    const hasError = outputText.includes('error') || outputText.includes('Error') || outputText.includes('ERROR');
    const statusSymbol = hasError ? '✕' : '✓';

    return (
      <Box flexDirection="column">
        <Box>
          <Text>{statusSymbol} </Text>
          <Text bold color="#fb923c">{toolCall.toolName}:</Text>
          <Text> {formatInputPreview()}</Text>
        </Box>
        <Box paddingLeft={4}>
          {['WebFetch', 'Glob', 'LS', 'Grep'].includes(toolCall.toolName) ? (
            // List-style tools with truncation
            (() => {
              const lines = outputText.split('\n');
              if (lines.length > 10) {
                const truncated = lines.slice(0, 5).join('\n');
                return (
                  <Box flexDirection="column">
                    <Text color="gray">{truncated}</Text>
                    <Text color="gray">... ({lines.length - 5} more results)</Text>
                  </Box>
                );
              }
              return <Text color="gray">{outputText}</Text>;
            })()
          ) : (
            // Simple output for other tools - display actual tool output
            <Text color={hasError ? 'red' : 'gray'}>
              {outputText.length > 200 ? outputText.substring(0, 200) + '...' : outputText}
            </Text>
          )}
        </Box>
      </Box>
    );
  } else {
    // Tool in progress
    return (
      <Box columnGap={1} flexDirection='row'>
        <Text> </Text>
        <Spinner type="tool" />
        <Text bold color="#fb923c">{toolCall.toolName}:</Text>
        <Text>{formatInputPreview()}</Text>
      </Box>
    );
  }
};
