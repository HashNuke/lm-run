#!/usr/bin/env bun

import { groq } from '@ai-sdk/groq';
import { generateText } from 'ai';
import { createInterface } from 'readline';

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
  console.log('🤖 Chat Loop - Interactive Conversation with AI');
  console.log('Type "quit" or "exit" to end the conversation\n');

  if (!process.env.GROQ_API_KEY) {
    console.error('❌ Please set GROQ_API_KEY environment variable');
    process.exit(1);
  }

  let conversationHistory = '';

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

      // Build conversation context
      conversationHistory += `User: ${userInput}\n`;

      const { text } = await generateText({
        model: groq('llama3-8b-8192'),
        prompt: `You are a helpful AI assistant. Here is our conversation so far:\n\n${conversationHistory}\n\nAssistant:`
      });

      console.log(`AI: ${text}\n`);
      
      // Add AI response to conversation history
      conversationHistory += `Assistant: ${text}\n\n`;

    } catch (error) {
      console.error('❌ Error generating response:', error);
    }
  }

  readline.close();
}

main();