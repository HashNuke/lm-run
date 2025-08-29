import React from 'react';
import { render, type Instance } from 'ink';
import type { IoHandler, SessionContext } from "../types";
import type { StreamTextResult, ToolSet, TextStreamPart, ModelMessage } from "ai";
import { StreamStateManager, type TurnState } from './stream-state-manager.js';
import { eventBus } from './event-bus.js';
import { ChatApp, type ChatAppHandle } from './components/ChatApp.js';

interface ChatMessage {
  id: string;
  type: 'user' | 'assistant' | 'system' | 'error';
  timestamp: number;
  content?: string;
  turnState?: TurnState; // For assistant messages with full turn structure
}

export class ReactIoHandler implements IoHandler {
  private app: Instance | null = null;
  private chatAppRef: React.RefObject<ChatAppHandle>;
  private streamState = new StreamStateManager();
  private messageHistory: ChatMessage[] = [];
  private messageIdCounter = 0;
  private static readonly MAX_MESSAGE_HISTORY = 1000; // Increased limit - was too aggressive

  constructor() {
    this.chatAppRef = React.createRef();
  }

  intro(context: SessionContext): void {
    // Start React/Ink app
    this.app = render(<ChatApp ref={this.chatAppRef} context={context} />);
  }

  async readInput(): Promise<string | null> {
    const input = await (this.chatAppRef.current?.readInput() ?? null);
    
    // Track user input in message history
    if (input && input.trim()) {
      this.addMessageToHistory({
        id: (this.messageIdCounter++).toString(),
        type: 'user',
        timestamp: Date.now(),
        content: input
      });

      // Send updated message history to React
      eventBus.emit('action', {
        type: 'UPDATE_MESSAGE_HISTORY',
        payload: this.messageHistory
      });
    }
    
    return input;
  }

  handleOutput(message: any): void {
    this.chatAppRef.current?.handleOutput(message);
  }

  handleError(error: any): void {
    this.chatAppRef.current?.handleError(error);
  }

  showGoodbye(): void {
    this.chatAppRef.current?.showGoodbye();
  }

  handleTurnStart(abortController?: AbortController): void {
    // Reset streaming state for new turn
    this.streamState.resetStreamingState();
    
    // Could add abort controller handling here if needed
    // For now, just reset state
  }

  handleTurnEnd(): void {
    // Clean up turn state if needed
  }

  async handleStreamResult(turnResult: StreamTextResult<ToolSet, never>): Promise<void> {
    // Reset state at start
    this.streamState.resetStreamingState();
    
    let updateCount = 0;
    let lastUpdateTime = 0;
    const THROTTLE_UPDATES = 3; // Only emit every 3rd update to reduce flickering
    const MIN_UPDATE_INTERVAL = 50; // Minimum 50ms between updates
    
    // Process each streaming part
    for await (const part of turnResult.fullStream) {
      this.handleStreamPart(part);
      
      // Throttle updates to reduce flickering (both count-based and time-based)
      updateCount++;
      const now = Date.now();
      if (updateCount % THROTTLE_UPDATES === 0 && (now - lastUpdateTime) >= MIN_UPDATE_INTERVAL) {
        eventBus.emit('action', {
          type: 'STREAM_UPDATE',
          payload: this.streamState.getCurrentState()
        });
        lastUpdateTime = now;
      }
    }

    // Final update with complete state
    const finalTurnState = this.streamState.getCurrentState();
    
    // Add to message history
    this.addMessageToHistory({
      id: (this.messageIdCounter++).toString(),
      type: 'assistant',
      timestamp: Date.now(),
      turnState: finalTurnState
    });

    // Send single combined update instead of multiple events
    eventBus.emit('action', {
      type: 'TURN_COMPLETE',
      payload: {
        newMessage: {
          id: (this.messageIdCounter - 1).toString(), // Use the message we just added
          type: 'assistant' as const,
          timestamp: Date.now(),
          turnState: finalTurnState
        },
        clearStream: true
      }
    });

    // Clear streaming state after UI update
    this.streamState.resetStreamingState();
  }

  private handleStreamPart(part: TextStreamPart<ToolSet>): void {
    switch (part.type) {
      case 'reasoning-start':
        this.streamState.handleReasoningStart(part);
        break;
      case 'reasoning-delta':
        this.streamState.handleReasoningDelta(part);
        break;
      case 'reasoning-end':
        this.streamState.handleReasoningEnd(part);
        break;
      case 'text-start':
        this.streamState.handleTextStart(part);
        break;
      case 'text-delta':
        this.streamState.handleTextDelta(part);
        break;
      case 'text-end':
        this.streamState.handleTextEnd(part);
        break;
      case 'tool-call':
        this.streamState.handleToolCallStream(part);
        break;
      case 'tool-result':
        this.streamState.handleToolResultStream(part);
        break;
      case 'finish-step':
        // Stream step finished
        break;
      case 'finish':
        // Stream complete
        break;
    }
  }

  private addMessageToHistory(message: ChatMessage): void {
    this.messageHistory.push(message);
    
    // Trim message history to prevent memory leaks
    if (this.messageHistory.length > ReactIoHandler.MAX_MESSAGE_HISTORY) {
      this.messageHistory = this.messageHistory.slice(-ReactIoHandler.MAX_MESSAGE_HISTORY);
    }
  }

  pauseInput(): void {
    // React/Ink handles input state internally
  }

  resumeInput(): void {
    // React/Ink handles input state internally  
  }

  close(): void {
    // Clean up React app
    if (this.app) {
      this.app.unmount();
      this.app = null;
    }
    
    // Clear event bus
    eventBus.clear();
  }
}