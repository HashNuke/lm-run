#!/usr/bin/env bun

import { groq } from '@ai-sdk/groq';
import { generateText } from 'ai';

async function main() {
  console.log('🤖 Hello World - Basic AI Text Generation\n');

  if (!process.env.GROQ_API_KEY) {
    console.error('❌ Please set GROQ_API_KEY environment variable');
    process.exit(1);
  }

  try {
    const { text } = await generateText({
      model: groq('llama3-8b-8192'),
      prompt: 'Explain what an AI coding agent is in one paragraph.'
    });

    console.log('AI Response:');
    console.log(text);
    console.log('\n✅ Successfully generated AI response!');
  } catch (error) {
    console.error('❌ Error generating text:', error);
    process.exit(1);
  }
}

main();