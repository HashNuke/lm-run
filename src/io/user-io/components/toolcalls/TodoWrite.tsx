import React from 'react';
import { Box, Text } from 'ink';
import { Spinner } from '../Spinner.js';
import type { ToolCallPart, ToolResultPart } from 'ai';
import type { SessionContext } from '../../../../types.js';

interface TodoWriteProps {
  toolCall: ToolCallPart;
  result?: ToolResultPart;
}

export const TodoWrite: React.FC<TodoWriteProps> = ({ toolCall, result }) => {
  const input = toolCall.input || (toolCall as any).args;
  const todos = input.todos || [];

  // Check for errors
  const hasError = result && result.output.type === 'text' &&
    (result.output.value?.includes('error') || result.output.value?.includes('Error'));

  if (result) {
    // Tool completed
    const statusSymbol = hasError ? '✕' : '✓';
    const completed = todos.filter((t: any) => t.status === 'completed').length;

    return (
      <Box flexDirection="column">
        <Box>
          <Text>{statusSymbol} </Text>
          <Text bold color="#fb923c">TodoWrite:</Text>
          <Text> {completed}/{todos.length} completed</Text>
        </Box>
        {!hasError && todos.length > 0 && (
          <Box flexDirection="column" paddingLeft={4}>
            {todos.map((todo: any, index: number) => {
              let symbol = '[ ]';
              let color = 'gray';
              if (todo.status === 'in_progress') {
                symbol = '[○]';
                color = 'yellow';
              } else if (todo.status === 'completed') {
                symbol = '[✓]';
                color = 'green';
              }
              return (
                <Text key={index} color={color}>
                  {symbol} {todo.content}
                </Text>
              );
            })}
          </Box>
        )}
        {hasError && (
          <Box paddingLeft={4}>
            <Text color="red">{result.output.type === 'text' ? result.output.value : JSON.stringify(result.output)}</Text>
          </Box>
        )}
      </Box>
    );
  } else {
    // Tool in progress
    return (
      <Box>
        <Spinner type="tool" />
        <Text> </Text>
        <Text bold color="#fb923c">TodoWrite:</Text>
        <Text> {todos.length} tasks</Text>
      </Box>
    );
  }
};
