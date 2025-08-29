import React from 'react';
import { Box, Text } from 'ink';
import type { MessageState } from '../message-store';
import { Reasoning } from './Reasoning';
import { ToolCall } from './ToolCall';

interface StaticMessageProps {
  messageState: MessageState;
}

export function StaticMessage({ messageState }: StaticMessageProps) {
  return (
    <Box flexDirection="column" padding={1} width={120}>
      {/* Reasoning section */}
      {messageState.reasoningIds.length > 0 && (
        <Reasoning
          key="reasoning"
          reasoningIds={messageState.reasoningIds}
          reasoningItems={messageState.reasoningItems}
          reasoningComplete={messageState.reasoningComplete}
        />
      )}

      {/* Text content */}
      {messageState.textPartIds.map(id => (
        <Box key={id} flexDirection='column'>
          <Text color="#f59e0b">🤖 Assistant: </Text>
          <Text>{messageState.textParts[id]}</Text>
        </Box>
      ))}

      {/* Tool calls */}
      {messageState.toolUseIds.map(id => {
        const toolItem = messageState.toolUseItems[id];
        if (!toolItem) return null;

        return (
          <ToolCall
            key={id}
            toolCall={toolItem.call}
            result={toolItem.result}
          />
        );
      })}
    </Box>
  );
}
