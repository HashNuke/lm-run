# Tool Call and Result Formatting Specification

## Current State

The current implementation in `src/io/user-output.ts` displays:
- Tool calls: `🔧 Tool Calls:` followed by basic parameter display in `displayAssistantMessage()`
- Tool results: `✅ Tool Results:` followed by truncated output (100 chars max) in `displayToolMessage()`

### Current Message Flow:
1. AI SDK generates assistant messages with `content` array containing `tool-call` parts
2. Tools execute and create `tool` role messages with results
3. `chat.ts` filters messages to avoid duplicates when streaming is used
4. `UserOutputHandler.publishOutput()` routes to `displaySingleMessage()`
5. Tool calls shown in `displayAssistantMessage()`, results in `displayToolMessage()`

## Problem

- Tool calls and results are displayed separately, making it hard to correlate them
- Output truncation is too aggressive (100 chars)
- No visual separation between different tools
- Generic formatting doesn't account for tool-specific output patterns
- No indication of success/failure status for individual tools
- No proper handling of multi-line outputs

## Proposed Solution

Display tool calls with real-time result updates using cursor positioning.

### Flow:
1. **Assistant message appears**: Show text content
2. **Tool calls display**: Show each tool call with individual spinner and input preview
3. **Real-time updates**: Replace each spinner line with multi-line result as tools complete

### Display States:

#### Initial Tool Call Display:
```
⠋ {ToolName}: {input_preview}
⠋ {ToolName2}: {input_preview2}
```

#### After Results (Updated In-Place):
```
🔧 {ToolName}: {summary}
    {actual_tool_output_lines}
    ... (truncated if needed)
⠋ {ToolName2}: {input_preview2}  [still running]
```

### Tool-Specific Formatting

#### 1. Bash
**Initial:** `⠋ Bash: {command}`  
**Result:** 
```
🔧 Bash: {command}
    {first_5_lines_of_stdout}
    ... (truncated, {total_lines} lines)
```

#### 2. BashOutput
**Initial:** `⠋ BashOutput: {bash_id}`  
**Result:** 
```
🔧 BashOutput: {bash_id}
    {first_5_lines_of_output}
    ... ({remaining_lines} more lines)
```

#### 3. KillBash  
**Initial:** `⠋ KillBash: {shell_id}`  
**Result:** 
```
🔧 KillBash: {shell_id}
    ✅ Process terminated
```

#### 4. Grep
**Initial:** `⠋ Grep: {pattern} in {path}`  
**Result:** 
```
🔧 Grep: {pattern} in {path}
    {first_5_matching_lines}
    ... ({remaining_count} more matches)
```

#### 5. Glob
**Initial:** `⠋ Glob: {pattern}`  
**Result:** 
```
🔧 Glob: {pattern}
    {first_5_file_paths}
    ... ({remaining_count} more files)
```

#### 6. Read
**Initial:** `⠋ Read: {file_path}`  
**Result:** 
```
🔧 Read: {file_path}
    {first_5_lines}
    ... (showing lines {start}-{end} of {total})
```

#### 7. Write
**Initial:** `⠋ Write: {file_path}`  
**Result:** 
```
🔧 Write: {file_path}
	{line_count} lines written
```

#### 8. Edit
**Initial:** `⠋ Edit: {file_path}`  
**Result:** 
```
🔧 Edit: {file_path}
- {removed_lines_in_red}
+ {added_lines_in_green}  
  {unchanged_context_lines_in_gray}
```

#### 9. LS
**Initial:** `⠋ LS: {path}`  
**Result:** 
```
🔧 LS: {path}
    {first_5_items}
    ... ({remaining_count} more items)
```

#### 10. TodoWrite
**Initial:** `⠋ TodoWrite: {task_count} tasks`  
**Result:** 
```
🔧 TodoWrite: {task_count} tasks
    &#9744; {pending_task_text}
    &#9203; {in_progress_task_text}
    &#9745; {completed_task_text}
```

#### 11. WebFetch
**Initial:** `⠋ WebFetch: {url}`  
**Result:** 
```
🔧 WebFetch: {url}
    {first_3_lines_of_response}
    ... (content truncated)
```


### Formatting Rules

1. **Line Limits**: Show max 5 lines of output content, then truncate with count
   - **Exception**: Edit tool shows full diff without truncation
2. **Character Limits**: 
   - Tool descriptions: 60 chars max
   - Parameter displays: 80 chars max per line
   - Output lines: 100 chars max per line
3. **Colors**:
   - Success indicator (✅): default/green
   - Error indicator (❌): red
   - Error messages: red text
   - Continuation indicators: dim/gray
   - **Edit tool diff colors**:
     - Removed lines: red (`-` prefix)
     - Added lines: green (`+` prefix)  
     - Unchanged context: gray (2 spaces prefix)
4. **Indentation**: 
   - Use 2-4 spaces for parameter and result indentation
   - **Exception**: Write tool uses tab character for line count
5. **Continuation**: Use `...` with count when content is truncated

### Special Tool Behaviors

- **Edit**: Reads file before/after edit to generate and display full diff
- **Write**: Counts lines in written content and displays with tab indentation
- **All others**: Follow standard truncation rules

### Key Implementation Considerations

1. **Real-time Updates**: Re-render entire tool calls block on each update
   - Save cursor position before initial tool calls display
   - On each tool result: restore cursor, clear block, re-render all tool calls
   - Each re-render shows latest state (completed tools with results, pending with spinners)

2. **Cursor Control Sequences**:
   - `\x1b[s` - Save cursor position (before tool calls block)
   - `\x1b[u` - Restore cursor position (to start of tool calls block)
   - `\x1b[0J` - Clear from cursor to end of screen

3. **Tool Call State Tracking**: Need to track:
   - Tool call results as they complete (Map<toolCallId, result>)
   - Original tool calls array (for consistent order)
   - Which tools are still pending vs completed

4. **AI SDK Data Structures**:
   - **ToolCallPart**: `{ type: 'tool-call', toolCallId: string, toolName: string, args: unknown }`
   - **ToolResultPart**: `{ type: 'tool-result', toolCallId: string, toolName: string, output: LanguageModelV2ToolResultOutput }`
   - **Tool Results** come with `output` property containing:
     - `type`: 'text', 'json', 'error-text', 'error-json', 'content'
     - `value`: The actual result data

5. **Individual Status Indicators**: Each tool call shows ⠋ (spinner) initially, then 🔧 (completed)

### Implementation Changes

#### New Directory Structure:
Create `src/io/user-output/` directory with individual formatting functions:

```
src/io/user-output/
├── formatters/
│   ├── bash-formatter.ts
│   ├── bash-output-formatter.ts
│   ├── kill-bash-formatter.ts
│   ├── grep-formatter.ts
│   ├── glob-formatter.ts
│   ├── read-formatter.ts
│   ├── write-formatter.ts
│   ├── edit-formatter.ts
│   ├── ls-formatter.ts
│   ├── todowrite-formatter.ts
│   └── webfetch-formatter.ts
├── types.ts
├── utils.ts
└── index.ts
```

#### Files to Modify:
- `src/io/user-output.ts`: 
  - Update `displayAssistantMessage()` to show tool calls with initial previews
  - Update `displayToolMessage()` to update existing tool call lines in-place
  - Add cursor manipulation and state tracking
- Create new formatter modules in `src/io/user-output/formatters/`

#### Core Changes to UserOutputHandler:
```typescript
import type { ToolCallPart, ToolResultPart } from 'ai';

class UserOutputHandler {
  private activeToolCalls: ToolCallPart[] = [];
  private toolCallResults: Map<string, ToolResultPart> = new Map();
  private toolCallsStarted: boolean = false;
  
  // Show initial tool calls with spinners (called from displayAssistantMessage)
  private displayToolCalls(toolCalls: ToolCallPart[]): void {
    this.activeToolCalls = toolCalls;
    this.toolCallResults.clear();
    
    // Save cursor position before tool calls block
    process.stdout.write('\x1b[s');
    this.toolCallsStarted = true;
    
    // Render all tool calls with spinners
    this.renderToolCallsBlock();
  }
  
  // Update when tool result comes in (called from displayToolMessage)
  private updateToolCallResult(toolResult: ToolResultPart): void {
    this.toolCallResults.set(toolResult.toolCallId, toolResult);
    
    // Re-render entire block
    if (this.toolCallsStarted) {
      // Restore cursor to start of tool calls block
      process.stdout.write('\x1b[u');
      // Clear from cursor to end of screen
      process.stdout.write('\x1b[0J');
      // Re-render with updated results
      this.renderToolCallsBlock();
    }
  }
  
  private renderToolCallsBlock(): void {
    // For each tool call, show spinner or result
    for (const toolCall of this.activeToolCalls) {
      const result = this.toolCallResults.get(toolCall.toolCallId);
      if (result) {
        // Show completed tool with multi-line result
        console.log(this.formatToolResult(toolCall, result));
      } else {
        // Show spinner with input preview
        console.log(this.formatToolInitial(toolCall));
      }
    }
  }
}

#### Standardized Formatter Interface:
```typescript
// src/io/user-output/types.ts
import type { ToolCallPart, ToolResultPart } from 'ai';

export interface ToolFormatter {
  formatInitial(toolCall: ToolCallPart): string;
  formatResult(toolCall: ToolCallPart, result: ToolResultPart): string;
}

// Standard formatter functions
export type InitialFormatterFunction = (toolCall: ToolCallPart) => string;
export type ResultFormatterFunction = (toolCall: ToolCallPart, result: ToolResultPart) => string;
```

#### Utility Functions:
```typescript
// src/io/user-output/utils.ts
export function truncateWithCount(content: string, maxLines: number): {
  text: string;
  truncated: boolean;
  totalLines: number;
}

export function formatToolHeader(toolName: string, description: string): string

export function formatSuccess(message: string): string

export function formatError(message: string): string

export function countLines(content: string): number

export function generateDiff(beforeContent: string, afterContent: string): string

export function htmlEntityToChar(entity: string): string
```

#### Example Formatter:
```typescript
// src/io/user-output/formatters/write-formatter.ts
import { countLines } from '../utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';

export const formatWriteInitial: InitialFormatterFunction = (toolCall) => {
  return `⠋ Write: ${toolCall.args.file_path}`;
};

export const formatWriteResult: ResultFormatterFunction = (toolCall, result) => {
  const filePath = toolCall.args.file_path;
  
  if (result.output.type === 'error-text' || result.output.type === 'error-json') {
    return `🔧 Write: ${filePath}\n\t❌ ${result.output.value}`;
  }
  
  const lineCount = countLines(toolCall.args.content);
  return `🔧 Write: ${filePath}\n\t${lineCount} lines written`;
};
```

#### Complete Tool List (11 total from src/tools):
1. **Bash** - Execute shell commands
2. **BashOutput** - Get background process output  
3. **KillBash** - Terminate background processes
4. **Grep** - Search files with patterns
5. **Glob** - Find files by name patterns
6. **Read** - Read file contents
7. **Write** - Write file contents
8. **Edit** - Replace text in files
9. **LS** - List directory contents
10. **TodoWrite** - Manage task lists
11. **WebFetch** - Fetch and process web content

### Benefits

1. **Better UX**: Tool calls and results are visually connected
2. **Tool-aware**: Each tool gets appropriate formatting for its output type
3. **Scannable**: Consistent format makes it easy to quickly review tool usage
4. **Informative**: Shows both what was requested and what was achieved
5. **Compact**: Balances detail with brevity using smart truncation