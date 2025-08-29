import React from 'react';
import { Box, Text } from 'ink';
import { Spinner } from './Spinner.js';

interface AssistantTextProps {
  text: string;
  isStreaming: boolean;
  showLabel?: boolean;
}

export const AssistantText: React.FC<AssistantTextProps> = ({
  text,
  isStreaming,
  showLabel = true
}) => {
  if (!text && !isStreaming) return null;

  return (
    <Box flexDirection='column' flexShrink={0}>
      {showLabel && (
        <Box flexDirection='row' flexShrink={0}>
          <Text>🤖 </Text>
          <Text bold color="#f59e0b"> Assistant:</Text>
          <Text> </Text>
        </Box>
      )}
      <Text>{text}</Text>
      {isStreaming && !text && <Spinner type="dots" />}
    </Box>
  );
};
