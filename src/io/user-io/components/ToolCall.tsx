import React from 'react';
import type { ToolCallPart, ToolResultPart } from 'ai';
import type { SessionContext } from '../../../types.js';
import { TodoWrite, Bash, SimpleToolOutput } from './toolcalls/index.js';

interface ToolCallProps {
  toolCall: ToolCallPart;
  result?: ToolResultPart;
}

export const ToolCall: React.FC<ToolCallProps> = ({ toolCall, result }) => {
  // Dispatch to dedicated formatter components
  switch (toolCall.toolName) {
    case 'TodoWrite':
      return <TodoWrite toolCall={toolCall} result={result} />;

    case 'Bash':
    case 'BashOutput':
      return <Bash toolCall={toolCall} result={result} />;

    default:
      return <SimpleToolOutput toolCall={toolCall} result={result} />;
  }
};
