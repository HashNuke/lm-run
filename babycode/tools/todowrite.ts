import { tool } from 'ai';
import { z } from 'zod';

const TodoItemSchema = z.object({
  status: z.enum(['TODO', 'PARTIAL', 'DONE']).describe('Status of the todo item'),
  description: z.string().describe('Description of the todo item')
});

export const todoWriteTool = tool({
  description: 'Manage a list of todo items with status tracking',
  parameters: z.object({
    todos: z.array(TodoItemSchema).describe('Array of todo items to manage')
  }),
  execute: async ({ todos }) => {
    try {
      console.log('\n📝 Todo List:');
      console.log('='.repeat(50));
      
      todos.forEach((todo, index) => {
        const statusIcon = {
          'TODO': '⏳',
          'PARTIAL': '🔄', 
          'DONE': '✅'
        }[todo.status];
        
        console.log(`${index + 1}. ${statusIcon} [${todo.status}] ${todo.description}`);
      });
      
      console.log('='.repeat(50));
      
      const summary = {
        total: todos.length,
        todo: todos.filter(t => t.status === 'TODO').length,
        partial: todos.filter(t => t.status === 'PARTIAL').length,
        done: todos.filter(t => t.status === 'DONE').length
      };
      
      return {
        success: true,
        message: `Updated todo list with ${todos.length} items`,
        summary
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message
      };
    }
  }
});