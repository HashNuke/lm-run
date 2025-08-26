import { extractToolOutput, hasError, htmlEntityToChar } from '../utils.js';
import type { InitialFormatterFunction, ResultFormatterFunction } from '../types.js';

export const formatTodoWriteInitial: InitialFormatterFunction = (toolCall) => {
  const todos = toolCall.args.todos || [];
  return `⠋ TodoWrite: ${todos.length} tasks`;
};

export const formatTodoWriteResult: ResultFormatterFunction = (toolCall, result) => {
  const todos = toolCall.args.todos || [];
  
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