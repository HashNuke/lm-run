import React, { useEffect, useState } from 'react';
import { Box } from 'ink';
import { Reasoning } from './Reasoning.js';
import { AssistantText } from './AssistantText.js';
import { ToolCall } from './ToolCall.js';
import { Spinner } from './Spinner.js';
import type { MessageStore } from '../message-store.js';
import type { SessionContext } from '../../../types.js';

interface MessageProps {
  store: MessageStore;
  context: SessionContext;
}

export const Message: React.FC<MessageProps> = ({ store, context }) => {
  const [state, setState] = useState(store.getState());
  
  useEffect(() => {
    // Subscribe to store changes
    const unsubscribe = store.subscribe(() => {
      setState(store.getState());
    });
    
    return unsubscribe;
  }, [store]);
  
  const {
    reasoningIds,
    reasoningItems,
    reasoningComplete,
    textPartIds,
    textParts,
    textPartsComplete,
    toolUseIds,
    toolUseItems,
    spinnerVisible,
  } = state;
  
  // Combine all reasoning text
  const allReasoningText = reasoningIds
    .map(id => reasoningItems[id] || '')
    .join('');
  
  return (
    <Box flexDirection="column">
      {/* Initial spinner before any content */}
      {spinnerVisible && (
        <Box>
          <Spinner type="dots" />
          <Text> </Text>
          <Text bold color="#f59e0b">Assistant:</Text>
        </Box>
      )}
      
      {/* Reasoning block */}
      {allReasoningText && (
        <Box marginBottom={1}>
          <Reasoning text={allReasoningText} isComplete={reasoningComplete} />
        </Box>
      )}
      
      {/* Text parts */}
      {textPartIds.map((id, index) => {
        const text = textParts[id];
        const isComplete = textPartsComplete[id];
        
        if (!text && isComplete) return null;
        
        return (
          <Box key={id} marginBottom={index < textPartIds.length - 1 ? 1 : 0}>
            <AssistantText 
              text={text || ''} 
              isStreaming={!isComplete}
              showLabel={index === 0 && !spinnerVisible}
            />
          </Box>
        );
      })}
      
      {/* Tool calls */}
      {toolUseIds.length > 0 && (
        <Box flexDirection="column" marginTop={1}>
          {toolUseIds.map((toolId) => {
            const toolItem = toolUseItems[toolId];
            if (!toolItem) return null;
            
            return (
              <Box key={toolId} marginBottom={1}>
                <ToolCall
                  toolCall={toolItem.call}
                  result={toolItem.result}
                  context={context}
                />
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
};

// Missing Text import fix
import { Text } from 'ink';