import type { ToolCallPart } from 'ai';
import * as fs from 'fs';
import * as path from 'path';
import { extractToolOutput, hasError } from './utils';
import type { InitialFormatterFunction, ResultFormatterFunction } from './types';
import type { SessionContext } from '../../types';
import { globalConfigDir } from '../../config';
import { TodoItem } from '../../tools/todowrite.js';
import { z } from "zod";

function getTodoPath(context: SessionContext): string {
  const todoDir = path.join(globalConfigDir(), 'todos');
  return path.join(todoDir, `${context.id}.json`);
}

function readTodoFile(context: SessionContext): any[] {
  try {
    const todoPath = getTodoPath(context);
    const data = fs.readFileSync(todoPath, 'utf-8');
    return JSON.parse(data);
  } catch {
    return [];
  }
}

export const formatTodoWriteInitial: InitialFormatterFunction = (context: SessionContext, toolCall: ToolCallPart) => {
  // Try to read from session's todo file first, fallback to tool args
  const sessionTodos = readTodoFile(context);
  const toolInput = (toolCall as any).args
  const todos = sessionTodos.length > 0 ? sessionTodos : (toolInput.todos || []);
  return `⠋ TodoWrite: ${todos.length} tasks`;
};

export const formatTodoWriteResult: ResultFormatterFunction = (context, toolCall, result) => {
  const toolInput = (toolCall as any).args
  const todos = toolInput.todos as z.infer<typeof TodoItem>[];

  if (hasError(result)) {
    const output = extractToolOutput(result);
    return `🔧 TodoWrite: ${todos.length} tasks\n    ❌ ${output}`;
  }

  let result_text = `🔧 TodoWrite: ${todos.length} tasks\n`;

  for (const todo of todos) {
    let statusSymbol = '[ ]';
    if (todo.status === 'in_progress') {
      statusSymbol = '[○]';
    } else if (todo.status === 'completed') {
      statusSymbol = '[✓]';
    }

    result_text += `    ${statusSymbol} ${todo.content}\n`;
  }

  return result_text.trim();
};
