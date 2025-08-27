# Format V2: Streaming Parts Implementation Plan

## Overview

This document outlines the implementation plan for the new streaming format that handles reasoning, text, and tool calls as separate streaming parts. This allows for better real-time display and user experience with cursor positioning and spinners.

## Current State Analysis

### Existing Architecture
- `UserOutputHandler` - handles formatted output for interactive users
- `StreamOutputHandler` - handles JSON stream output
- `BaseOutputHandler` - base class with common functionality
- Theme system in `src/theme.ts` with colors and ANSI helpers
- Individual tool formatters in `src/io/user-output/formatters/`

### Current Flow
1. Turn starts with `handleTurnStart()` 
2. Spinner shows while waiting
3. Text streams via `streamOutput()` method
4. Tool calls display with `displayToolCalls()`
5. Tool results update via `updateToolCallResult()`

## New Streaming Parts Structure

### Stream Part Types

```typescript
type StreamPart = 
  | ReasoningStartPart
  | ReasoningDeltaPart  
  | ReasoningEndPart
  | TextStartPart
  | TextDeltaPart
  | TextEndPart
  | ToolCallPart
  | ToolResultPart
  | FinishPart
  | FinishStepPart;

interface ReasoningStartPart {
  type: "reasoning-start";
  id: string;
}

interface ReasoningDeltaPart {
  type: "reasoning-delta";
  id: string;
  text: string;
}

interface ReasoningEndPart {
  type: "reasoning-end";
  id: string;
}

interface TextStartPart {
  type: "text-start";
  id: string;
}

interface TextDeltaPart {
  type: "text-delta";  
  id: string;
  text: string;
}

interface TextEndPart {
  type: "text-end";
  id: string;
}

interface ToolCallPart {
  type: "tool-call";
  toolCallId: string;
  toolName: string;
  input: any;
}

interface ToolResultPart {
  type: "tool-result";
  toolCallId: string;
  toolName: string;
  input: any;
  output: any;
}

interface FinishPart {
  type: "finish";
  finishReason: string;
  totalUsage: Usage;
}

interface FinishStepPart {
  type: "finish-step";
  finishReason: string;
  usage: Usage;
  response: any;
}
```

## State Management Structure

### Accumulator State
```typescript
interface StreamAccumulator {
  // Order tracking
  reasoningIds: string[];
  textPartIds: string[];
  toolUseIds: string[];
  
  // Content storage
  reasoningItems: Record<string, string>; // Accumulated text strings
  textParts: Record<string, string>;     // Accumulated text strings
  toolUseItems: Record<string, ToolCallPart | ToolResultPart>;
  
  // Display state
  cursorSaved: boolean;
  currentlyDisplaying: 'reasoning' | 'text' | 'tools' | null;
}
```

## Display Flow

### 1. Step Start
```
When receiving first part of any type:
1. Save cursor position with term.saveCursor()
2. Set currentlyDisplaying state
```

### 2. Reasoning Display
```
Reasoning: <accumulated reasoning text><spinner>
Reasoning: <accumulated reasoning text><spinner>
...
```

### 3. Text Display  
```
Assistant: <accumulated assistant text><spinner>
Assistant: <accumulated assistant text><spinner>
...
```

### 4. Tool Display (after finish-step)
```
<save cursor again>
{{Tool1 formatted output}}
{{Tool2 formatted output}}  
{{Tool3 formatted output}}
```

## Implementation Plan

### Phase 1: Core Stream Handler
- [ ] Create `StreamPartHandler` class to manage stream parts
- [ ] Implement `StreamAccumulator` state management  
- [ ] Add stream part type definitions
- [ ] Create cursor management utilities

### Phase 2: Display Logic
- [ ] Implement reasoning display with gray color theme
- [ ] Update text streaming to use new part structure
- [ ] Add spinner management for incomplete parts
- [ ] Handle cursor save/restore properly

### Phase 3: Tool Integration  
- [ ] Update tool call handling for new structure
- [ ] Implement tool result accumulation
- [ ] Update existing tool formatters to work with new flow
- [ ] Handle mixed tool calls and results

### Phase 4: Theme Updates
- [ ] Add reasoning color to theme (`#a8a29e`)
- [ ] Update spinner colors and behavior
- [ ] Ensure proper color reset after each section

### Phase 5: Integration
- [ ] Update `UserOutputHandler` to use new system
- [ ] Maintain backward compatibility 
- [ ] Add configuration options for new vs old format
- [ ] Update tests

## Color Scheme

### New Theme Addition
```typescript
export const theme = {
  // ... existing colors ...
  reasoning: '#a8a29e',        // Gray for reasoning text
  // ... rest of colors ...
};
```

## Example Implementation Snippets

### StreamPartHandler Core
```typescript
export class StreamPartHandler {
  private accumulator: StreamAccumulator = {
    reasoningIds: [],
    textPartIds: [],
    toolUseIds: [],
    reasoningItems: {},
    textParts: {},
    toolUseItems: {},
    cursorSaved: false,
    currentlyDisplaying: null
  };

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
      // ... other cases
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

  private renderCurrent(): void {
    if (this.accumulator.cursorSaved) {
      term.restoreCursor();
      term.eraseDisplayBelow();
    }

    // Render reasoning sections
    this.renderReasoning();
    
    // Render text sections  
    this.renderText();
    
    // Tools are rendered separately after finish-step
  }
}
```

### Display Methods
```typescript
private renderReasoning(): void {
  for (const id of this.accumulator.reasoningIds) {
    const text = this.accumulator.reasoningItems[id];
    const isComplete = !this.hasIncompleteReasoning(id);
    
    applyColor.reasoning('Reasoning: ');
    process.stdout.write(text);
    
    if (!isComplete) {
      this.showSpinner();
    }
    process.stdout.write('\n');
  }
}

private renderText(): void {
  for (const id of this.accumulator.textPartIds) {
    const text = this.accumulator.textParts[id];
    const isComplete = !this.hasIncompleteText(id);
    
    process.stdout.write('🤖 ');
    applyColor.assistantLabel('Assistant: ');
    process.stdout.write(text);
    
    if (!isComplete) {
      this.showSpinner();
    }
    process.stdout.write('\n');
  }
}
```

## Testing Strategy

### Test Cases
1. **Reasoning-only responses** - Verify reasoning displays with spinner
2. **Text-only responses** - Verify normal assistant text flow
3. **Tool-only responses** - Verify tool calls display properly  
4. **Mixed responses** - Reasoning + Text + Tools in sequence
5. **Multiple reasoning blocks** - Multiple reasoning sections
6. **Multiple text blocks** - Multiple assistant text sections
7. **Interleaved content** - Complex ordering scenarios

### Mock Data Examples
```typescript
const mockReasoningFlow = [
  { type: "reasoning-start", id: "r1" },
  { type: "reasoning-delta", id: "r1", text: "I need to " },
  { type: "reasoning-delta", id: "r1", text: "search for files" },
  { type: "reasoning-end", id: "r1" },
  { type: "text-start", id: "t1" },
  { type: "text-delta", id: "t1", text: "Let me search" },
  { type: "text-end", id: "t1" },
  { type: "finish-step", finishReason: "tool-calls" },
  { type: "tool-call", toolCallId: "tc1", toolName: "Grep", input: {...} }
];
```

## Migration Strategy

### Backward Compatibility
- Keep existing `handleStreamResult()` method
- Add feature flag for new vs old format
- Gradual rollout with fallback support

### Configuration
```typescript
interface OutputConfig {
  useStreamParts: boolean; // Enable new streaming parts
  showReasoning: boolean;  // Show/hide reasoning sections  
  spinnerStyle: 'dots' | 'classic'; // Spinner animation style
}
```

## Performance Considerations

### Optimization Areas
- Minimize cursor save/restore operations
- Buffer small text deltas before rendering
- Efficient string accumulation
- Throttle rapid updates to prevent flicker

### Memory Management  
- Clear completed sections from accumulator
- Limit reasoning text length display
- Clean up on turn completion

## Success Metrics

### User Experience
- Smooth real-time updates without flicker
- Clear visual separation between reasoning/text/tools
- Proper spinner behavior and termination
- Correct cursor positioning throughout

### Technical  
- No memory leaks in accumulator state
- Proper error handling for malformed parts
- Backward compatibility maintained
- Performance parity with existing system

## Future Enhancements

### Potential Features
- Collapsible reasoning sections
- Reasoning/text filtering options
- Custom color themes per section type
- Advanced spinner animations
- Section timestamps
- Export capability for debugging

---

## Detailed Examples

### Example 1: Simple Reasoning + Text Response

**Input Stream:**
```json
{"type": "reasoning-start", "id": "reasoning-0"}
{"type": "reasoning-delta", "id": "reasoning-0", "text": "I need to"}
{"type": "reasoning-delta", "id": "reasoning-0", "text": " check the"}
{"type": "reasoning-delta", "id": "reasoning-0", "text": " current directory"}
{"type": "reasoning-end", "id": "reasoning-0"}
{"type": "text-start", "id": "text-0"}
{"type": "text-delta", "id": "text-0", "text": "Let me list"}
{"type": "text-delta", "id": "text-0", "text": " the files"}
{"type": "text-end", "id": "text-0"}
{"type": "finish-step", "finishReason": "tool-calls"}
{"type": "tool-call", "toolCallId": "tc1", "toolName": "LS", "input": {"path": "."}}
```

**Display Sequence:**

*Step 1: After reasoning-start (cursor saved)*
```
Reasoning: ∙∙∙
```

*Step 2: After reasoning-delta chunks*
```
Reasoning: I need to check the current directory∙∙∙
```

*Step 3: After reasoning-end*
```
Reasoning: I need to check the current directory
```

*Step 4: After text-start*
```
Reasoning: I need to check the current directory
Assistant: ∙∙∙
```

*Step 5: After text-delta chunks*
```
Reasoning: I need to check the current directory  
Assistant: Let me list the files∙∙∙
```

*Step 6: After text-end*
```
Reasoning: I need to check the current directory
Assistant: Let me list the files
```

*Step 7: After finish-step (cursor saved again, tools displayed)*
```
Reasoning: I need to check the current directory
Assistant: Let me list the files

{{LS tool formatted output with spinner}}
```

### Example 2: Multiple Reasoning Blocks + Text + Tools

**Input Stream:**
```json
{"type": "reasoning-start", "id": "r1"}
{"type": "reasoning-delta", "id": "r1", "text": "First, I'll search for the function"}
{"type": "reasoning-end", "id": "r1"}
{"type": "reasoning-start", "id": "r2"}  
{"type": "reasoning-delta", "id": "r2", "text": "Then I'll analyze the code"}
{"type": "reasoning-end", "id": "r2"}
{"type": "text-start", "id": "t1"}
{"type": "text-delta", "id": "t1", "text": "I'll help you find that function."}
{"type": "text-end", "id": "t1"}
{"type": "finish-step", "finishReason": "tool-calls"}
{"type": "tool-call", "toolCallId": "tc1", "toolName": "Grep", "input": {...}}
{"type": "tool-call", "toolCallId": "tc2", "toolName": "Read", "input": {...}}
```

**Final Display:**
```
Reasoning: First, I'll search for the function
Reasoning: Then I'll analyze the code
Assistant: I'll help you find that function.

{{Grep tool formatted output with spinner}}

{{Read tool formatted output with spinner}}
```

### Example 3: Text-Only Response (No Reasoning)

**Input Stream:**
```json
{"type": "text-start", "id": "text-0"}
{"type": "text-delta", "id": "text-0", "text": "The file contains"}
{"type": "text-delta", "id": "text-0", "text": " 150 lines of code."}
{"type": "text-end", "id": "text-0"}
{"type": "finish", "finishReason": "stop"}
```

**Display:**
```
Assistant: The file contains 150 lines of code.
```

### Example 4: Complex Multi-Part Response

**Input Stream:**
```json
{"type": "reasoning-start", "id": "r1"}
{"type": "reasoning-delta", "id": "r1", "text": "Let me analyze the error first"}
{"type": "reasoning-end", "id": "r1"}
{"type": "text-start", "id": "t1"}
{"type": "text-delta", "id": "t1", "text": "I see there's a TypeScript error."}
{"type": "text-end", "id": "t1"}
{"type": "reasoning-start", "id": "r2"}
{"type": "reasoning-delta", "id": "r2", "text": "I need to check the type definitions"}
{"type": "reasoning-end", "id": "r2"}
{"type": "text-start", "id": "t2"}
{"type": "text-delta", "id": "t2", "text": "Let me read the type file:"}
{"type": "text-end", "id": "t2"}
{"type": "finish-step", "finishReason": "tool-calls"}
{"type": "tool-call", "toolCallId": "tc1", "toolName": "Read", "input": {"file_path": "/types.ts"}}
{"type": "tool-result", "toolCallId": "tc1", "toolName": "Read", "output": "..."}
{"type": "text-start", "id": "t3"}
{"type": "text-delta", "id": "t3", "text": "Now I can fix the issue:"}
{"type": "text-end", "id": "t3"}
{"type": "finish-step", "finishReason": "tool-calls"}
{"type": "tool-call", "toolCallId": "tc2", "toolName": "Edit", "input": {...}}
```

**Display Progression:**

*Mid-stream (after first reasoning + text):*
```
Reasoning: Let me analyze the error first
Assistant: I see there's a TypeScript error.
Reasoning: I need to check the type definitions∙∙∙
```

*After second text:*
```
Reasoning: Let me analyze the error first
Assistant: I see there's a TypeScript error.
Reasoning: I need to check the type definitions  
Assistant: Let me read the type file:
```

*Final result with tools:*
```
Reasoning: Let me analyze the error first
Assistant: I see there's a TypeScript error.
Reasoning: I need to check the type definitions
Assistant: Let me read the type file:

{{Read tool formatted output with result}}

## Key Insights from User Feedback

Based on your feedback, I understand these important points:

### Cursor Management Strategy
- **Save cursor at finish-step**: This is because tool results come in the next turn/response cycle
- Tool results will be written from the saved cursor position
- This allows seamless continuation of the display flow

### Tool Formatting Integration  
- **Reuse existing formatters**: The current tool formatting in `src/io/user-output/formatters/` is working well
- No need to rebuild tool display logic
- Can directly call existing `formatToolInitial()` and `formatToolResult()` functions

## Revised Implementation Notes

### Stream Handler Integration
```typescript
class StreamPartHandler {
  // ... state management ...

  private handleFinishStep(): void {
    // Save cursor BEFORE displaying tools
    term.saveCursor(); 
    this.accumulator.cursorSaved = true;
    
    // Tools will be displayed from this position when results arrive
  }

  private displayPendingTools(): void {
    // Use existing formatters
    this.toolCalls.forEach(toolCall => {
      process.stdout.write(formatToolInitial(toolCall));
    });
  }

  private updateToolResult(result: ToolResultPart): void {
    // Move to saved position and update display
    term.restoreCursor();
    
    // Re-render all tools with updated results using existing formatters
    this.renderAllTools();
  }
}
```

### Display Flow Correction
1. **Reasoning + Text streaming**: Continuous updates with cursor management
2. **finish-step received**: Save cursor position
3. **Tool calls display**: Show initial tool calls with spinners using existing formatters
4. **Tool results arrive** (next turn): Restore cursor, update display with results

This approach leverages your existing tool formatting infrastructure while adding the new streaming parts capability for reasoning and text content.

---

This completes the comprehensive plan for implementing the streaming parts format v2, taking into account the existing tool formatting system and proper cursor management strategy.