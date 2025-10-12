#!/usr/bin/env bun

import { groq } from '@ai-sdk/groq';
import { generateText } from 'ai';
import { createInterface } from 'readline';
import { bashTool } from './tools/bash';
import { readTool } from './tools/read';
import { writeTool } from './tools/write';
import { editTool } from './tools/edit';
import { todoWriteTool } from './tools/todowrite';
import { webFetchTool } from './tools/webfetch';

const readline = createInterface({
  input: process.stdin,
  output: process.stdout
});

function askUser(question: string): Promise<string> {
  return new Promise((resolve) => {
    readline.question(question, (answer) => {
      resolve(answer);
    });
  });
}

async function main() {
  console.log('🛠️  AI Agent with Tools - Enhanced Capabilities');
  console.log('Available tools: bash, read, write, edit, todowrite, webfetch');
  console.log('Type "quit" or "exit" to end the conversation\n');

  if (!process.env.GROQ_API_KEY) {
    console.error('❌ Please set GROQ_API_KEY environment variable');
    process.exit(1);
  }

  let conversationHistory = `You are a helpful AI coding assistant with access to tools that allow you to:
- Execute bash commands (bash tool)
- Read file contents with line numbers (read tool)  
- Write new files (write tool)
- Edit existing files by replacing text (edit tool)
- Manage todo lists (todowrite tool)
- Fetch web content (webfetch tool)

Always explain what you're doing and why when using tools.

`;

  while (true) {
    try {
      const userInput = await askUser('You: ');
      
      if (userInput.toLowerCase() === 'quit' || userInput.toLowerCase() === 'exit') {
        console.log('\n👋 Goodbye!');
        break;
      }

      if (userInput.trim() === '') {
        continue;
      }

      conversationHistory += `User: ${userInput}\n\n`;

      const { text, toolCalls, toolResults } = await generateText({
        model: groq('llama3-8b-8192'),
        prompt: conversationHistory + "Assistant:",
        tools: {
          bash: bashTool,
          read: readTool,
          write: writeTool,
          edit: editTool,
          todowrite: todoWriteTool,
          webfetch: webFetchTool
        },
        maxToolRoundtrips: 5
      });

      console.log(`\nAI: ${text}`);

      if (toolCalls && toolCalls.length > 0) {
        console.log('\n🔧 Tool calls executed:');
        toolCalls.forEach((call, index) => {
          console.log(`  ${index + 1}. ${call.toolName}(${JSON.stringify(call.args, null, 2)})`);
        });
      }

      conversationHistory += `Assistant: ${text}\n`;
      
      if (toolResults && toolResults.length > 0) {
        conversationHistory += '\nTool Results:\n';
        toolResults.forEach((result, index) => {
          conversationHistory += `${index + 1}. ${JSON.stringify(result, null, 2)}\n`;
        });
      }
      
      conversationHistory += '\n';

    } catch (error) {
      console.error('\n❌ Error generating response:', error);
    }
  }

  readline.close();
}

main();