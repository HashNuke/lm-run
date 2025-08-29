import { describe, test, expect } from 'bun:test';
import { extractToolCallsAndResults, type ToolCallsAndResults } from '../src/sessions/turn';

describe('extractToolCallsAndResults', () => {
  test('extracts tool calls and results from steps', () => {
    const steps = [
      {
        content: [
          {
            type: 'tool-call',
            toolCallId: 'call-1',
            toolName: 'read-file',
            input: { path: '/test/file.txt' }
          },
          {
            type: 'tool-result',
            toolCallId: 'call-1',
            toolName: 'read-file',
            output: 'file content'
          }
        ]
      }
    ];

    const result = extractToolCallsAndResults(steps);

    expect(result.toolCalls).toHaveLength(1);
    expect(result.toolResults).toHaveLength(1);
    expect(result.toolCalls[0]).toEqual({
      type: 'tool-call',
      toolCallId: 'call-1',
      toolName: 'read-file',
      input: { path: '/test/file.txt' }
    });
    expect(result.toolResults[0]).toEqual({
      type: 'tool-result',
      toolCallId: 'call-1',
      toolName: 'read-file',
      output: 'file content'
    });
  });

  test('handles multiple steps with mixed content', () => {
    const steps = [
      {
        content: [
          {
            type: 'tool-call',
            toolCallId: 'call-1',
            toolName: 'read-file',
            input: { path: '/test/file1.txt' }
          },
          {
            type: 'other-content',
            data: 'ignored'
          }
        ]
      },
      {
        content: [
          {
            type: 'tool-result',
            toolCallId: 'call-1',
            output: 'content1'
          },
          {
            type: 'tool-call',
            toolCallId: 'call-2',
            toolName: 'write-file',
            input: { path: '/test/file2.txt' }
          }
        ]
      }
    ];

    const result = extractToolCallsAndResults(steps);

    expect(result.toolCalls).toHaveLength(2);
    expect(result.toolResults).toHaveLength(1);
    expect(result.toolCalls[0].toolName).toBe('read-file');
    expect(result.toolCalls[1].toolName).toBe('write-file');
  });

  test('handles empty steps', () => {
    const result = extractToolCallsAndResults([]);
    expect(result.toolCalls).toHaveLength(0);
    expect(result.toolResults).toHaveLength(0);
  });

  test('handles steps without content', () => {
    const steps = [
      { text: 'some text' },
      { finishReason: 'stop' }
    ];

    const result = extractToolCallsAndResults(steps);
    expect(result.toolCalls).toHaveLength(0);
    expect(result.toolResults).toHaveLength(0);
  });

  test('handles steps with empty content arrays', () => {
    const steps = [
      { content: [] },
      { content: [], text: 'some text' }
    ];

    const result = extractToolCallsAndResults(steps);
    expect(result.toolCalls).toHaveLength(0);
    expect(result.toolResults).toHaveLength(0);
  });

  test('ignores unknown content types', () => {
    const steps = [
      {
        content: [
          { type: 'unknown-type', data: 'test' },
          { type: 'tool-call', toolCallId: 'call-1', toolName: 'test-tool' },
          { type: 'another-unknown', value: 123 }
        ]
      }
    ];

    const result = extractToolCallsAndResults(steps);
    expect(result.toolCalls).toHaveLength(1);
    expect(result.toolResults).toHaveLength(0);
  });
});