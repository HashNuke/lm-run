import type { ToolResultPart } from 'ai';

export function truncateWithCount(content: string, maxLines: number): {
  text: string;
  truncated: boolean;
  totalLines: number;
} {
  const lines = content.split('\n');
  const totalLines = lines.length;
  
  if (lines.length <= maxLines) {
    return {
      text: content,
      truncated: false,
      totalLines
    };
  }
  
  const truncatedLines = lines.slice(0, maxLines);
  const remainingCount = totalLines - maxLines;
  
  return {
    text: truncatedLines.join('\n') + `\n    ... (${remainingCount} more lines)`,
    truncated: true,
    totalLines
  };
}

export function formatSuccess(message: string): string {
  return `✅ ${message}`;
}

export function formatError(message: string): string {
  return `❌ ${message}`;
}

export function countLines(content: string): number {
  if (!content) return 0;
  return content.split('\n').length;
}

export function generateDiff(beforeContent: string, afterContent: string): string {
  // Simple diff implementation - in a real implementation you'd use a proper diff library
  const beforeLines = beforeContent.split('\n');
  const afterLines = afterContent.split('\n');
  
  const result: string[] = [];
  const maxLines = Math.max(beforeLines.length, afterLines.length);
  
  for (let i = 0; i < maxLines; i++) {
    const beforeLine = beforeLines[i];
    const afterLine = afterLines[i];
    
    if (beforeLine !== afterLine) {
      if (beforeLine && !afterLine) {
        result.push(`-   ${beforeLine}`);
      } else if (!beforeLine && afterLine) {
        result.push(`+   ${afterLine}`);
      } else if (beforeLine && afterLine) {
        result.push(`-   ${beforeLine}`);
        result.push(`+   ${afterLine}`);
      }
    } else if (beforeLine) {
      result.push(`    ${beforeLine}`);
    }
  }
  
  return result.join('\n');
}

export function htmlEntityToChar(entity: string): string {
  const entities: Record<string, string> = {
    '&#9744;': '☐', // empty checkbox
    '&#9203;': '⌛', // in progress  
    '&#9745;': '☑'  // completed
  };
  return entities[entity] || entity;
}

export function extractToolOutput(result: ToolResultPart): string {
  const output = result.output;
  
  if (output.type === 'text') {
    return output.value || '';
  } else if (output.type === 'json') {
    return JSON.stringify(output.value, null, 2);
  } else if (output.type === 'error-text') {
    return `ERROR: ${output.value}`;
  } else if (output.type === 'error-json') {
    return `ERROR: ${JSON.stringify(output.value)}`;
  } else if (output.type === 'content') {
    // Handle content array
    const contentParts = output.value || [];
    return contentParts
      .filter(part => part.type === 'text')
      .map(part => part.text)
      .join(' ');
  } else {
    return JSON.stringify(output);
  }
}

export function hasError(result: ToolResultPart): boolean {
  return result.output.type === 'error-text' || result.output.type === 'error-json';
}