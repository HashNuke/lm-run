import React, { useMemo } from 'react';
import { Box, Text } from 'ink';
import { formatToolInitial, formatToolResult } from '../user-output/index.js';
import type { ToolCallPart, ToolResultPart } from 'ai';
import type { SessionContext } from '../../types';

interface ToolCallDisplayProps {
  call: ToolCallPart;
  result?: ToolResultPart;
  status: 'in-progress' | 'completed' | 'error';
  sessionContext: SessionContext;
}

// Pre-compiled regex for better performance
const ANSI_REGEX = /\x1b\[[0-9;]*m/g;

export const ToolCallDisplay = React.memo<ToolCallDisplayProps>(({
  call,
  result,
  status,
  sessionContext
}) => {
  // Memoize expensive text formatting operations
  const cleanText = useMemo(() => {
    const displayText = result 
      ? formatToolResult(sessionContext, call, result)
      : formatToolInitial(sessionContext, call);

    // Remove ANSI codes for Ink display
    return displayText.replace(ANSI_REGEX, '');
  }, [sessionContext, call, result]);

  return (
    <Box flexDirection="column">
      <Text>{cleanText}</Text>
    </Box>
  );
});