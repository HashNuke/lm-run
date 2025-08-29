import React, { useState, useEffect, useImperativeHandle, forwardRef, useMemo, useCallback } from 'react';
import { Box, Text, useInput } from 'ink';
import { eventBus } from '../event-bus.js';
import type { SessionContext } from '../../types';
import type { TurnState } from '../stream-state-manager.js';
import { ToolCallDisplay } from './ToolCallDisplay.js';

interface ChatMessage {
  id: string;
  type: 'user' | 'assistant' | 'system' | 'error';
  timestamp: number;
  content?: string;
  turnState?: TurnState; // For assistant messages with full turn structure
}

export interface ChatAppHandle {
  readInput(): Promise<string | null>;
  handleOutput(message: any): void;
  handleError(error: any): void;
  showGoodbye(): void;
}

interface ChatAppProps {
  context: SessionContext;
}

export const ChatApp = forwardRef<ChatAppHandle, ChatAppProps>(({ context }, ref) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamState, setStreamState] = useState<TurnState & { reasoningComplete: boolean }>({
    reasoningIds: [],
    textPartIds: [],
    toolUseIds: [],
    reasoningItems: {},
    textParts: {},
    toolUseItems: {},
    toolStatuses: {},
    reasoningComplete: false
  });
  const [inputMode, setInputMode] = useState<'waiting' | 'reading'>('waiting');
  const [currentInput, setCurrentInput] = useState('');
  const [inputResolver, setInputResolver] = useState<((value: string | null) => void) | null>(null);

  const handleAction = useCallback((action: any) => {
    switch (action.type) {
      case 'STREAM_UPDATE':
        setStreamState(action.payload);
        break;
      case 'TURN_COMPLETE':
        // Add new assistant message instead of replacing entire history
        if (action.payload.newMessage) {
          setMessages(prev => [...prev, action.payload.newMessage]);
        }
        if (action.payload.clearStream) {
          setStreamState({
            reasoningIds: [],
            textPartIds: [],
            toolUseIds: [],
            reasoningItems: {},
            textParts: {},
            toolUseItems: {},
            toolStatuses: {},
            reasoningComplete: false
          });
        }
        break;
      case 'SHOW_INPUT_PROMPT':
        setInputMode('reading');
        break;
      case 'UPDATE_MESSAGE_HISTORY':
        setMessages(action.payload);
        break;
      case 'ADD_MESSAGE':
        setMessages(prev => [...prev, action.payload]);
        break;
      case 'SHOW_GOODBYE':
        setMessages(prev => [...prev, { 
          id: Date.now().toString(), 
          content: 'Goodbye!', 
          type: 'system', 
          timestamp: Date.now() 
        }]);
        break;
      case 'SHOW_ERROR':
        setMessages(prev => [...prev, { 
          id: Date.now().toString(), 
          content: `Error: ${action.payload.message || action.payload}`, 
          type: 'error',
          timestamp: Date.now()
        }]);
        break;
    }
  }, []);

  useEffect(() => {
    eventBus.on('action', handleAction);
    return () => eventBus.off('action', handleAction);
  }, [handleAction]);

  // Handle input when in reading mode
  useInput((input, key) => {
    if (inputMode !== 'reading') return;

    if (key.return) {
      // Submit input
      const finalInput = currentInput.trim();
      setCurrentInput('');
      setInputMode('waiting');
      
      if (inputResolver) {
        if (finalInput.toLowerCase() === 'exit' || finalInput === '/exit') {
          inputResolver(null);
        } else if (finalInput === '') {
          // Skip empty inputs - stay in reading mode
          setInputMode('reading');
          return;
        } else {
          inputResolver(finalInput);
        }
        setInputResolver(null);
      }
    } else if (key.ctrl && input === 'c') {
      // Handle Ctrl+C
      if (inputResolver) {
        inputResolver(null);
        setInputResolver(null);
      }
      setInputMode('waiting');
    } else if (key.backspace || key.delete) {
      // Handle backspace
      setCurrentInput(prev => prev.slice(0, -1));
    } else if (input) {
      // Add character
      setCurrentInput(prev => prev + input);
    }
  });

  useImperativeHandle(ref, () => ({
    async readInput(): Promise<string | null> {
      return new Promise((resolve) => {
        setInputResolver(() => resolve);
        eventBus.emit('action', { type: 'SHOW_INPUT_PROMPT' });
      });
    },
    
    handleOutput(message: any): void {
      if (typeof message === 'string') {
        eventBus.emit('action', { 
          type: 'ADD_MESSAGE', 
          payload: { id: Date.now().toString(), content: message, type: 'system' } 
        });
      }
    },

    handleError(error: any): void {
      eventBus.emit('action', { type: 'SHOW_ERROR', payload: error });
    },

    showGoodbye(): void {
      eventBus.emit('action', { type: 'SHOW_GOODBYE' });
    }
  }));

  const introLines = useMemo(() => {
    const lines = [];
    
    if (context.models) {
      lines.push(`🤖 Models: ${context.models}`);
    }

    if (context.mcpStatus) {
      if (context.mcpStatus.connected.length > 0) {
        lines.push(`✅ Connected to MCP servers: ${context.mcpStatus.connected.join(', ')}`);
      }
      if (context.mcpStatus.failed.length > 0) {
        lines.push(`⚠️ Failed to connect to MCP servers: ${context.mcpStatus.failed.join(', ')}`);
      }
      if (context.mcpStatus.initializationError) {
        lines.push(`⚠️ MCP initialization failed: ${context.mcpStatus.initializationError}`);
      }
    }

    if (context.toolConfig) {
      const { total, allowed, yoloMode, allowedTools, validation } = context.toolConfig;

      if (validation) {
        if (validation.invalid.length > 0) {
          lines.push(`⚠️ Invalid tools: ${validation.invalid.join(', ')}`);
          validation.errors.forEach(error => {
            lines.push(`   - ${error}`);
          });
        }
        validation.warnings.forEach(warning => {
          lines.push(`ℹ️ ${warning}`);
        });
      }

      const toolMessage = `🛠️ Tools available: ${total} - ${yoloMode ? 'all allowed' : `${allowed} allowed`}`;
      lines.push(toolMessage);

      if (yoloMode) {
        lines.push("🚀 YOLO mode enabled - all tools are allowed!");
      } else if (allowed > 0) {
        lines.push(`✅ Tools enabled: ${allowedTools?.join(', ') || 'none'}`);
        lines.push("✅ Function calling is enabled for the model.");
      } else {
        lines.push("⚠️ No tools are currently allowed");
      }
    }

    if (context.sessionType === 'chat') {
      lines.push(`👋 Interactive chat mode.`);
      lines.push("🚪 Type 'exit', '/exit', or Ctrl+C to quit.");
      lines.push("🛟 Utility commands: /help");
    }

    if (context.transcriptPaths) {
      lines.push(`Transcript (HTML): ${context.transcriptPaths.htmlPath}`);
      lines.push(`Transcript (JSONL): ${context.transcriptPaths.jsonlPath}`);
    }

    return lines;
  }, [context]);

  // Memoized turn state renderer to reduce re-renders
  const TurnStateRenderer = useMemo(() => {
    const Component = React.memo(({ turnState, defaultStatus = 'completed' }: { 
      turnState: TurnState, 
      defaultStatus?: 'in-progress' | 'completed' | 'error' 
    }) => {
      const { reasoningIds, textPartIds, toolUseIds, reasoningItems, textParts, toolUseItems, toolStatuses } = turnState;

      return (
        <Box flexDirection="column">
          {/* Reasoning blocks */}
          {useMemo(() => {
            if (reasoningIds.length === 0) return null;
            
            const allReasoning = reasoningIds.map(id => reasoningItems[id] || '').join('');
            if (!allReasoning) return null;
            
            return (
              <Box key="reasoning">
                <Text>💭 </Text>
                <Text color="blue">{allReasoning}</Text>
              </Box>
            );
          }, [reasoningIds, reasoningItems])}

          {/* Text parts */}
          {useMemo(() => 
            textPartIds.map((id) => {
              const textPart = textParts[id];
              if (!textPart) return null;
              
              return (
                <Box key={`text-${id}`}>
                  <Text>🤖 </Text>
                  <Text color="green">Assistant:</Text>
                  <Text> {textPart}</Text>
                </Box>
              );
            }), [textPartIds, textParts]
          )}

          {/* Tool calls */}
          {useMemo(() => 
            toolUseIds.map((toolId) => {
              const toolItem = toolUseItems[toolId];
              const status = toolStatuses[toolId] || defaultStatus;
              
              if (!toolItem) return null;

              return (
                <Box key={`tool-${toolId}`}>
                  <ToolCallDisplay 
                    call={toolItem.call}
                    result={toolItem.result}
                    status={status}
                    sessionContext={context}
                  />
                </Box>
              );
            }), [toolUseIds, toolUseItems, toolStatuses, defaultStatus, context]
          )}
        </Box>
      );
    });
    
    return Component;
  }, [context]);

  // Determine if we should show streaming content
  const showStreamingContent = useMemo(() => {
    return streamState.reasoningIds.length > 0 || 
           streamState.textPartIds.length > 0 || 
           streamState.toolUseIds.length > 0;
  }, [streamState.reasoningIds.length, streamState.textPartIds.length, streamState.toolUseIds.length]);

  return (
    <Box flexDirection="column">
      {/* Intro messages */}
      {introLines.map((line, index) => (
        <Text key={index}>{line}</Text>
      ))}
      
      <Text>{""}</Text>

      {/* Message history - Memoized for performance */}
      {useMemo(() => 
        messages.map((message) => (
          <Box key={`msg-${message.id}-${message.type}`} flexDirection="column">
            {message.type === 'user' && (
              <Box>
                <Text color="cyan">&gt;&gt; </Text>
                <Text>{message.content}</Text>
              </Box>
            )}
            {message.type === 'assistant' && message.turnState && (
              <TurnStateRenderer turnState={message.turnState} defaultStatus="completed" />
            )}
            {(message.type === 'system' || message.type === 'error') && (
              <Text color={message.type === 'error' ? 'red' : undefined}>
                {message.content}
              </Text>
            )}
          </Box>
        )), [messages, TurnStateRenderer]
      )}

      {/* Current streaming content (only show if actively streaming) */}
      {showStreamingContent && (
        <TurnStateRenderer turnState={streamState} defaultStatus="in-progress" />
      )}

      {/* Input prompt */}
      {inputMode === 'reading' && (
        <Box>
          <Text color="cyan">&gt;&gt; </Text>
          <Text>{currentInput}</Text>
          <Text>▊</Text>
        </Box>
      )}
    </Box>
  );
});