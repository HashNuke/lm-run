import type { ToolCallPart, ToolResultPart } from 'ai';

export interface MessageState {
  // Reasoning
  reasoningIds: string[];
  reasoningItems: Record<string, string>;
  reasoningComplete: boolean;
  
  // Text parts
  textPartIds: string[];
  textParts: Record<string, string>;
  textPartsComplete: Record<string, boolean>;
  
  // Tool calls
  toolUseIds: string[];
  toolUseItems: Record<string, { call: ToolCallPart; result?: ToolResultPart }>;
  
  // Overall state
  isStreaming: boolean;
  spinnerVisible: boolean;
}

export class MessageStore {
  private state: MessageState;
  private listeners: Set<() => void> = new Set();
  
  constructor() {
    this.state = this.getInitialState();
  }
  
  private getInitialState(): MessageState {
    return {
      reasoningIds: [],
      reasoningItems: {},
      reasoningComplete: false,
      textPartIds: [],
      textParts: {},
      textPartsComplete: {},
      toolUseIds: [],
      toolUseItems: {},
      isStreaming: true,
      spinnerVisible: true,
    };
  }
  
  reset() {
    this.state = this.getInitialState();
    this.notify();
  }
  
  getState(): MessageState {
    return { ...this.state };
  }
  
  // Reasoning methods
  addReasoningPart(id: string) {
    this.state.reasoningIds.push(id);
    this.state.reasoningItems[id] = '';
    this.state.spinnerVisible = false;
    this.notify();
  }
  
  updateReasoningPart(id: string, text: string) {
    this.state.reasoningItems[id] = (this.state.reasoningItems[id] || '') + text;
    this.notify();
  }
  
  completeReasoning() {
    this.state.reasoningComplete = true;
    this.notify();
  }
  
  // Text methods
  addTextPart(id: string) {
    this.state.textPartIds.push(id);
    this.state.textParts[id] = '';
    this.state.textPartsComplete[id] = false;
    this.state.spinnerVisible = false;
    this.notify();
  }
  
  updateTextPart(id: string, text: string) {
    this.state.textParts[id] = (this.state.textParts[id] || '') + text;
    this.notify();
  }
  
  completeTextPart(id: string) {
    this.state.textPartsComplete[id] = true;
    this.notify();
  }
  
  // Tool methods
  addToolCall(toolCall: ToolCallPart) {
    this.state.toolUseIds.push(toolCall.toolCallId);
    this.state.toolUseItems[toolCall.toolCallId] = { call: toolCall };
    this.state.spinnerVisible = false;
    this.notify();
  }
  
  updateToolResult(toolCallId: string, result: ToolResultPart) {
    if (this.state.toolUseItems[toolCallId]) {
      this.state.toolUseItems[toolCallId].result = result;
      this.notify();
    }
  }
  
  // Stream control
  setStreaming(isStreaming: boolean) {
    this.state.isStreaming = isStreaming;
    if (!isStreaming) {
      this.state.spinnerVisible = false;
    }
    this.notify();
  }
  
  hideSpinner() {
    this.state.spinnerVisible = false;
    this.notify();
  }
  
  // Observer pattern
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  
  private notify() {
    this.listeners.forEach(listener => listener());
  }
}