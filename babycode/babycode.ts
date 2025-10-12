#!/usr/bin/env bun

import { groq } from '@ai-sdk/groq';
import { generateText } from 'ai';
import { createInterface } from 'readline';
import { readFile, writeFile, mkdir, access } from 'fs/promises';
import { join } from 'path';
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

interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
  timestamp: string;
}

interface ForkConfig {
  sessionId: string;
  messageCount?: number;
}

class BabyCodeAgent {
  private sessionId: string;
  private transcriptDir: string;
  private transcriptPath: string;
  private messages: Message[] = [];

  constructor(sessionId?: string) {
    this.sessionId = sessionId || this.generateSessionId();
    this.transcriptDir = join(process.cwd(), '.babycode-transcripts');
    this.transcriptPath = join(this.transcriptDir, `${this.sessionId}.json`);
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }

  private async ensureTranscriptDir(): Promise<void> {
    try {
      await access(this.transcriptDir);
    } catch {
      await mkdir(this.transcriptDir, { recursive: true });
    }
  }

  private async loadTranscript(sessionId: string, messageCount?: number): Promise<Message[]> {
    try {
      const transcriptPath = join(this.transcriptDir, `${sessionId}.json`);
      const data = await readFile(transcriptPath, 'utf-8');
      const transcript = JSON.parse(data);
      
      if (messageCount && messageCount > 0) {
        return transcript.messages.slice(0, messageCount + 1); // +1 to include system message
      }
      
      return transcript.messages;
    } catch (error) {
      throw new Error(`Failed to load session ${sessionId}: ${error}`);
    }
  }

  private async saveMessage(message: Message): Promise<void> {
    await this.ensureTranscriptDir();
    
    this.messages.push(message);
    
    const transcript = {
      sessionId: this.sessionId,
      createdAt: this.messages[0]?.timestamp || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: this.messages
    };

    await writeFile(this.transcriptPath, JSON.stringify(transcript, null, 2));
  }

  async initialize(forkConfig?: ForkConfig): Promise<void> {
    const systemMessage: Message = {
      role: 'system',
      content: `You are BabyCode, an advanced AI coding assistant with comprehensive tool access.

Your capabilities:
- Execute bash commands and interact with the system
- Read, write, and edit files with precision
- Manage todo lists and track project progress
- Fetch and analyze web content
- Maintain conversation context across sessions

Session ID: ${this.sessionId}
${forkConfig ? `Forked from: ${forkConfig.sessionId}` : 'New session'}

Always be helpful, precise, and explain your actions clearly.`,
      timestamp: new Date().toISOString()
    };

    if (forkConfig) {
      console.log(`🔀 Forking from session: ${forkConfig.sessionId}`);
      try {
        this.messages = await this.loadTranscript(forkConfig.sessionId, forkConfig.messageCount);
        console.log(`📂 Loaded ${this.messages.length - 1} previous messages`);
        
        // Update system message to reflect fork
        this.messages[0] = systemMessage;
      } catch (error) {
        console.error(`❌ Error loading session: ${error}`);
        console.log('🆕 Starting new session instead');
        this.messages = [systemMessage];
      }
    } else {
      this.messages = [systemMessage];
    }

    await this.saveMessage(systemMessage);
    console.log(`🤖 BabyCode Agent initialized (Session: ${this.sessionId})`);
  }

  private askUser(question: string): Promise<string> {
    return new Promise((resolve) => {
      readline.question(question, (answer) => {
        resolve(answer);
      });
    });
  }

  async run(): Promise<void> {
    console.log('\n🚀 BabyCode - Full Featured AI Coding Agent');
    console.log('Features: Tools, Transcripts, Session Forking');
    console.log('Type "quit" or "exit" to end the conversation\n');

    while (true) {
      try {
        const userInput = await this.askUser('You: ');
        
        if (userInput.toLowerCase() === 'quit' || userInput.toLowerCase() === 'exit') {
          console.log(`\n👋 Goodbye! Session saved as: ${this.sessionId}`);
          console.log(`📁 Transcript: ${this.transcriptPath}`);
          break;
        }

        if (userInput.trim() === '') {
          continue;
        }

        const userMessage: Message = {
          role: 'user',
          content: userInput,
          timestamp: new Date().toISOString()
        };

        await this.saveMessage(userMessage);

        const conversationMessages = this.messages.map(msg => ({
          role: msg.role,
          content: msg.content
        }));

        const startTime = Date.now();

        const { text, toolCalls, toolResults } = await generateText({
          model: groq('llama3-8b-8192'),
          messages: conversationMessages as any,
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

        const duration = Date.now() - startTime;
        console.log(`\nAI: ${text}`);

        if (toolCalls && toolCalls.length > 0) {
          console.log(`\n🔧 Executed ${toolCalls.length} tool call(s) in ${duration}ms`);
        }

        const assistantMessage: Message = {
          role: 'assistant',
          content: text,
          timestamp: new Date().toISOString()
        };

        await this.saveMessage(assistantMessage);

      } catch (error) {
        console.error('\n❌ Error:', error);
      }
    }

    readline.close();
  }
}

function parseArgs(): { forkConfig?: ForkConfig } {
  const args = process.argv.slice(2);
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--fork' && args[i + 1]) {
      const forkArg = args[i + 1];
      const [sessionId, messageCountStr] = forkArg.split('/');
      
      return {
        forkConfig: {
          sessionId,
          messageCount: messageCountStr ? parseInt(messageCountStr, 10) : undefined
        }
      };
    }
  }
  
  return {};
}

async function main() {
  if (!process.env.GROQ_API_KEY) {
    console.error('❌ Please set GROQ_API_KEY environment variable');
    process.exit(1);
  }

  const { forkConfig } = parseArgs();
  const agent = new BabyCodeAgent();
  
  await agent.initialize(forkConfig);
  await agent.run();
}

main();