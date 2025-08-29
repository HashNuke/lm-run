import React from 'react';
import type { ToolCallPart, ToolResultPart } from 'ai';
import type { SessionContext } from '../../../types.js';
import { TodoWrite, Bash, SimpleToolOutput } from './toolcalls/index.js';

interface ToolCallProps {
  toolCall: ToolCallPart;
  result?: ToolResultPart;
  context: SessionContext;
}

export const ToolCall: React.FC<ToolCallProps> = ({ toolCall, result, context }) => {
  // Dispatch to dedicated formatter components
  switch (toolCall.toolName) {
    case 'TodoWrite':
      return <TodoWrite toolCall={toolCall} result={result} context={context} />;
      
    case 'Bash':
    case 'BashOutput':
      return <Bash toolCall={toolCall} result={result} context={context} />;
      
    default:
      return <SimpleToolOutput toolCall={toolCall} result={result} context={context} />;
  }
};