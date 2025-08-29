import React from 'react';
import { Box, Text } from 'ink';
import { Spinner } from './Spinner.js';

interface ReasoningProps {
  text: string;
  isComplete: boolean;
}

export const Reasoning: React.FC<ReasoningProps> = ({ text, isComplete }) => {
  if (!text) return null;

  return (
    <Box columnGap={1} flexDirection='row'>
      <Box>
        <Text>💭</Text>
      </Box>
      <Box>
        <Text color="#a8a29e">{text}</Text>
        {!isComplete && <Spinner type="dots" />}
      </Box>
    </Box>
  );
};
