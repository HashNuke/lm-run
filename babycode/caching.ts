#!/usr/bin/env bun

import { groq } from '@ai-sdk/groq';
import { generateText } from 'ai';
import { createInterface } from 'readline';
import { bashTool } from './tools/bash';
import { readTool } from './tools/read';
import { writeTool } from './tools/write';
import { editTool } from './tools/edit';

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
  console.log('🚀 AI Agent with Prompt Caching - Optimized Performance');
  console.log('This example demonstrates prompt caching for better performance');
  console.log('Type "quit" or "exit" to end the conversation\n');

  if (!process.env.GROQ_API_KEY) {
    console.error('❌ Please set GROQ_API_KEY environment variable');
    process.exit(1);
  }

  // System prompt that will be cached
  const systemPrompt = `You are an expert AI coding assistant specialized in helping developers with programming tasks. You have access to several tools that allow you to interact with the file system and execute commands.

Your capabilities include:
- Reading and analyzing code files
- Writing new files and editing existing ones
- Executing bash commands to run tests, build projects, or gather information
- Helping with debugging, code review, and optimization
- Explaining complex programming concepts
- Assisting with project setup and configuration

When working with files, always:
1. Read the file first to understand its current state
2. Make targeted, precise changes
3. Verify your changes when possible
4. Follow existing code style and conventions
5. Consider the impact on the broader codebase

Be thorough but concise in your responses. Always explain your reasoning when making significant changes.`;

  let messages: any[] = [
    {
      role: 'system',
      content: [
        {
          type: 'text',
          text: systemPrompt,
          cache_control: { type: 'ephemeral' } // This enables caching for this content
        }
      ]
    }
  ];

  console.log('🧠 System prompt cached for better performance');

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

      // Add user message to conversation
      messages.push({
        role: 'user',
        content: userInput
      });

      const startTime = Date.now();

      const { text, toolCalls, toolResults } = await generateText({
        model: groq('llama3-8b-8192'),
        messages: messages,
        tools: {
          bash: bashTool,
          read: readTool,
          write: writeTool,
          edit: editTool
        },
        maxToolRoundtrips: 3
      });

      const duration = Date.now() - startTime;

      console.log(`\nAI: ${text}`);
      console.log(`\n⏱️  Response generated in ${duration}ms (with caching optimization)`);

      if (toolCalls && toolCalls.length > 0) {
        console.log('\n🔧 Tool calls executed:');
        toolCalls.forEach((call, index) => {
          console.log(`  ${index + 1}. ${call.toolName}(${JSON.stringify(call.args)})`);
        });
      }

      // Add assistant response to conversation history
      messages.push({
        role: 'assistant',
        content: text
      });

      // Keep conversation history manageable (last 10 messages)
      if (messages.length > 11) { // 1 system + 10 conversation messages
        messages = [messages[0], ...messages.slice(-10)];
      }

    } catch (error) {
      console.error('\n❌ Error generating response:', error);
    }
  }

  readline.close();
}

main();