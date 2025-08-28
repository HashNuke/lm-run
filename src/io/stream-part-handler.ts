import { terminal as term } from 'terminal-kit';
import { applyColor } from '../theme';
import { formatToolInitial, formatToolResult } from './user-output/index.js';
import { renderSpinnerFrame } from '../spinner';
import type { SessionContext } from '../types';
import type {
  StreamPart,
  StreamAccumulator,
  ReasoningStartPart,
  ReasoningDeltaPart,
  ReasoningEndPart,
  TextStartPart,
  TextDeltaPart,
  TextEndPart,
  ToolCallPart,
  ToolResultPart,
  FinishStepPart,
  FinishPart
} from '../types/stream-parts';

/**
 * Handles streaming parts for reasoning, text, and tools
 * Manages cursor positioning and real-time display updates
 */
export class StreamPartHandler {
  private accumulator: StreamAccumulator;
  private renderStartTime: number;
  private sessionContext: SessionContext;

  constructor(sessionContext: SessionContext) {
    this.sessionContext = sessionContext;
    this.accumulator = {
      reasoningIds: [],
      textPartIds: [],
      toolUseIds: [],
      reasoningItems: {},
      textParts: {},
      toolUseItems: {},
      completedReasoning: new Set(),
      completedText: new Set(),
      cursorSaved: false,
      currentlyDisplaying: null
    };
    this.renderStartTime = Date.now();
  }

  /**
   * Set initial cursor position for the turn
   */
  setInitialCursor(): void {
    this.accumulator.cursorSaved = true;
  }

  /**
   * Process a stream part and update display
   */
  handleStreamPart(part: StreamPart): void {
    switch (part.type) {
      case 'reasoning-start':
        this.handleReasoningStart(part);
        break;
      case 'reasoning-delta':
        this.handleReasoningDelta(part);
        break;
      case 'reasoning-end':
        this.handleReasoningEnd(part);
        break;
      case 'text-start':
        this.handleTextStart(part);
        break;
      case 'text-delta':
        this.handleTextDelta(part);
        break;
      case 'text-end':
        this.handleTextEnd(part);
        break;
      case 'tool-call':
        this.handleToolCall(part);
        break;
      case 'tool-result':
        this.handleToolResult(part);
        break;
      case 'finish-step':
        this.handleFinishStep(part);
        break;
      case 'finish':
        this.handleFinish(part);
        break;
    }
  }

  private handleReasoningStart(part: ReasoningStartPart): void {
    if (!this.accumulator.cursorSaved) {
      term.saveCursor();
      this.accumulator.cursorSaved = true;
    }

    this.accumulator.reasoningIds.push(part.id);
    this.accumulator.reasoningItems[part.id] = '';
    this.accumulator.currentlyDisplaying = 'reasoning';

    this.renderCurrent();
  }

  private handleReasoningDelta(part: ReasoningDeltaPart): void {
    if (this.accumulator.reasoningItems[part.id] !== undefined) {
      this.accumulator.reasoningItems[part.id] += part.text;
      this.renderCurrent();
    }
  }

  private handleReasoningEnd(part: ReasoningEndPart): void {
    this.accumulator.completedReasoning.add(part.id);
    this.renderCurrent();
  }

  private handleTextStart(part: TextStartPart): void {
    if (!this.accumulator.cursorSaved) {
      term.saveCursor();
      this.accumulator.cursorSaved = true;
    }

    this.accumulator.textPartIds.push(part.id);
    this.accumulator.textParts[part.id] = '';
    this.accumulator.currentlyDisplaying = 'text';

    this.renderCurrent();
  }

  private handleTextDelta(part: TextDeltaPart): void {
    if (this.accumulator.textParts[part.id] !== undefined) {
      this.accumulator.textParts[part.id] += part.text;
      this.renderCurrent();
    }
  }

  private handleTextEnd(part: TextEndPart): void {
    this.accumulator.completedText.add(part.id);
    this.renderCurrent();
  }

  private handleToolCall(part: ToolCallPart): void {
    this.accumulator.toolUseIds.push(part.toolCallId);
    this.accumulator.toolUseItems[part.toolCallId] = part;
    this.accumulator.currentlyDisplaying = 'tools';
    this.renderCurrent();
  }

  private handleToolResult(part: ToolResultPart): void {
    // Replace the existing tool call with the result
    const existingToolCall = this.accumulator.toolUseItems[part.toolCallId];
    if (existingToolCall && existingToolCall.type === 'tool-call') {
      // Keep the original tool call but mark it as having a result
      this.accumulator.toolUseItems[part.toolCallId + '_result'] = part;

      // Update display to replace spinner with result
      this.restoreCursorAndUpdate();
    }
  }

  private restoreCursorAndUpdate(): void {
    if (this.accumulator.cursorSaved) {
      term.restoreCursor();
      term.eraseDisplayBelow();

      // Re-render everything from the saved position
      this.renderReasoning();
      this.renderText();
      this.renderTools();
    }
  }

  private handleFinishStep(part: FinishStepPart): void {
    // At finish, restore cursor and re-render everything
    // But save cursor right before tool calls for next turn updates
    if (this.accumulator.cursorSaved) {
      term.restoreCursor();
      term.eraseDisplayBelow();

      // Re-render reasoning and text
      this.renderReasoning();
      this.renderText();

      // Save cursor right before tools for future updates
      if (this.accumulator.toolUseIds.length > 0) {
        term.saveCursor();
        this.accumulator.cursorSaved = true;
      }

      // Render tools
      this.renderTools();
    }
  }

  private handleFinish(part: FinishPart): void {
    this.accumulator.currentlyDisplaying = null;
  }

  /**
   * Re-render the current display state
   */
  private renderCurrent(): void {
    if (this.accumulator.cursorSaved) {
      term.restoreCursor();
      term.eraseDisplayBelow();
    }

    // Render reasoning sections
    this.renderReasoning();

    // Render text sections
    this.renderText();

    // Render tools if any
    this.renderTools();
  }

  private renderReasoning(): void {
    for (const id of this.accumulator.reasoningIds) {
      const text = this.accumulator.reasoningItems[id];
      const isComplete = this.accumulator.completedReasoning.has(id);

      if (isComplete) {
        // Use thinking emoji when reasoning is complete
        process.stdout.write('💭 ');
      } else {
        // Use stateless spinner when still streaming
        renderSpinnerFrame(this.renderStartTime);
        process.stdout.write(' ');
      }

      applyColor.reasoning('Reasoning: ');
      process.stdout.write(text);
      process.stdout.write('\n');
    }
  }

  private renderText(): void {
    for (const id of this.accumulator.textPartIds) {
      const text = this.accumulator.textParts[id];
      const isComplete = this.accumulator.completedText.has(id);

      if (isComplete) {
        // Use robot emoji when text is complete
        process.stdout.write('🤖 ');
        applyColor.assistantLabel('Assistant: ');
      } else {
        // Use stateless spinner when still streaming
        renderSpinnerFrame(this.renderStartTime);
        process.stdout.write(' ');
        applyColor.assistantLabel('Assistant: ');
      }

      process.stdout.write(text);
      process.stdout.write('\n');
    }
  }

  private renderTools(): void {
    // Add newline before tools if we have no text content
    if (this.accumulator.toolUseIds.length > 0 && this.accumulator.textPartIds.length === 0) {
      process.stdout.write('\n');
    }

    for (const toolId of this.accumulator.toolUseIds) {
      const toolCall = this.accumulator.toolUseItems[toolId];
      const toolResult = this.accumulator.toolUseItems[toolId + '_result'];

      if (toolResult && toolResult.type === 'tool-result' && toolCall && toolCall.type === 'tool-call') {
        // Show completed tool result (replaces the pending call)
        const aiToolCall = this.convertToAIToolCall(toolCall);
        const aiToolResult = this.convertToAIToolResult(toolResult);
        process.stdout.write(formatToolResult(this.sessionContext, aiToolCall, aiToolResult));
      } else if (toolCall && toolCall.type === 'tool-call') {
        // Show pending tool call (only if no result yet)
        const aiToolCall = this.convertToAIToolCall(toolCall);
        process.stdout.write(formatToolInitial(this.sessionContext, aiToolCall));
      }

      // Add newline after each tool (pending or completed)
      if (toolCall) {
        process.stdout.write('\n');
      }
    }
  }

  /**
   * Convert StreamPart ToolCallPart to AI SDK ToolCallPart format
   */
  private convertToAIToolCall(streamToolCall: ToolCallPart): any {
    return {
      type: 'tool-call',
      toolCallId: streamToolCall.toolCallId,
      toolName: streamToolCall.toolName,
      args: streamToolCall.input
    };
  }

  /**
   * Convert StreamPart ToolResultPart to AI SDK ToolResultPart format
   */
  private convertToAIToolResult(streamToolResult: ToolResultPart): any {
    return {
      type: 'tool-result',
      toolCallId: streamToolResult.toolCallId,
      toolName: streamToolResult.toolName,
      output: {
        type: 'text',
        value: typeof streamToolResult.output === 'string'
          ? streamToolResult.output
          : JSON.stringify(streamToolResult.output)
      }
    };
  }

  private findToolCall(toolCallId: string): ToolCallPart | null {
    // Look through accumulated tool items to find the original tool call
    for (const item of Object.values(this.accumulator.toolUseItems)) {
      if (item.type === 'tool-call' && item.toolCallId === toolCallId) {
        return item;
      }
    }
    return null;
  }

  private hasActivePendingTools(): boolean {
    return this.accumulator.toolUseIds.some(id => {
      const item = this.accumulator.toolUseItems[id];
      return item.type === 'tool-call';
    });
  }


  /**
   * Clean up and reset state
   */
  reset(): void {
    this.accumulator = {
      reasoningIds: [],
      textPartIds: [],
      toolUseIds: [],
      reasoningItems: {},
      textParts: {},
      toolUseItems: {},
      completedReasoning: new Set(),
      completedText: new Set(),
      cursorSaved: false,
      currentlyDisplaying: null
    };
    this.renderStartTime = Date.now();
  }

  /**
   * Get current accumulated content for debugging
   */
  getState(): StreamAccumulator {
    return { ...this.accumulator };
  }
}
