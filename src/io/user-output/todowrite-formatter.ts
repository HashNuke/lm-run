import { extractToolOutput, hasError, htmlEntityToChar } from './utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';
import type { SessionContext } from '../../types';
import * as fs from 'fs';
import * as path from 'path';
import { globalConfigDir } from '../../config';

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

export const formatTodoWriteInitial: InitialFormatterFunction = (context, toolCall) => {
  // Try to read from session's todo file first, fallback to tool args
  const sessionTodos = readTodoFile(context);
  const todos = sessionTodos.length > 0 ? sessionTodos : (toolCall.args.todos || []);
  return `⠋ TodoWrite: ${todos.length} tasks`;
};

export const formatTodoWriteResult: ResultFormatterFunction = (context, toolCall, result) => {
  // Try to read from session's todo file first, fallback to tool args
  const sessionTodos = readTodoFile(context);
  const todos = sessionTodos.length > 0 ? sessionTodos : (toolCall.args.todos || []);
  
  if (hasError(result)) {
    const output = extractToolOutput(result);
    return `🔧 TodoWrite: ${todos.length} tasks\n    ❌ ${output}`;
  }
  
  const completed = todos.filter(t => t.status === 'completed').length;
  const inProgress = todos.filter(t => t.status === 'in_progress').length;
  const pending = todos.filter(t => t.status === 'pending').length;
  
  let result_text = `🔧 TodoWrite: ${todos.length} tasks\n`;
  
  for (const todo of todos) {
    let statusSymbol = '☐';
    if (todo.status === 'in_progress') {
      statusSymbol = '⌛';
    } else if (todo.status === 'completed') {
      statusSymbol = '☑';
    }
    
    result_text += `    ${statusSymbol} ${todo.content}\n`;
  }
  
  return result_text.trim();
};