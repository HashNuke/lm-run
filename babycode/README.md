# BabyCode: Build Your Own AI Coding Agent

A step-by-step tutorial for creating an AI coding agent using the AI SDK. Each example builds upon the previous one, gradually adding more sophisticated functionality.

## Prerequisites

Install the required dependencies:

```bash
bun add ai @ai-sdk/groq
```

You'll need a Groq API key. Set it as an environment variable:

```bash
export GROQ_API_KEY=your_api_key_here
```

## Tutorial Steps

### 1. Hello World (`hello.ts`)
Introduction to `generateText()` - the foundation of AI text generation.
- Basic AI text generation
- Setting up the Groq provider
- Simple prompt and response

### 2. Chat Loop (`chatloop.ts`)
Interactive conversation with the AI using readline.
- User input handling with readline
- Conversation loop
- Basic chat functionality

### 3. Tools Support (`with-tools.ts`)
Adding tools to enable AI to interact with the system.
- Bash tool for running commands
- Read tool for file contents
- Write tool for creating files
- Edit tool for modifying files
- TodoWrite tool for task management
- WebFetch tool for web content

### 4. Prompt Caching (`caching.ts`)
Optimizing performance with prompt caching.
- Cache configuration
- Performance improvements
- Best practices

### 5. Full Agent (`babycode.ts`)
Complete coding agent with advanced features.
- Fork support for branching conversations (`--fork <sessionid>` or `--fork <sessionid>/<count>`)
- Transcript logging
- Message persistence
- Advanced tool orchestration

## File Structure

```
babycode/
├── README.md           # This tutorial guide
├── hello.ts           # Step 1: Basic generateText
├── chatloop.ts        # Step 2: Interactive chat
├── with-tools.ts      # Step 3: Tools integration
├── caching.ts         # Step 4: Prompt caching
├── babycode.ts        # Step 5: Full agent
└── tools/             # Tool implementations
    ├── bash.ts        # Command execution
    ├── read.ts        # File reading
    ├── write.ts       # File writing
    ├── edit.ts        # File editing
    ├── todowrite.ts   # Task management
    └── webfetch.ts    # Web content fetching
```

## Running the Examples

Each step can be run independently:

```bash
# Step 1: Hello World
bun run babycode/hello.ts

# Step 2: Chat Loop
bun run babycode/chatloop.ts

# Step 3: With Tools
bun run babycode/with-tools.ts

# Step 4: Caching
bun run babycode/caching.ts

# Step 5: Full Agent
bun run babycode/babycode.ts

# Or fork from existing session
bun run babycode/babycode.ts --fork <sessionid>
bun run babycode/babycode.ts --fork <sessionid>/15
```

## Learning Path

1. **Start Simple**: Begin with `hello.ts` to understand basic AI text generation
2. **Add Interaction**: Move to `chatloop.ts` for user interaction
3. **Enable Actions**: Use `with-tools.ts` to let AI perform system actions
4. **Optimize**: Implement caching with `caching.ts`
5. **Scale Up**: Build the full agent with `babycode.ts`

Each step introduces new concepts while building on the foundation of the previous steps. By the end, you'll have a fully functional AI coding agent similar to sophisticated tools like Claude Code.

## Key Concepts

- **Tool Calling**: How AI can execute functions and interact with systems
- **Conversation Management**: Maintaining context across multiple exchanges
- **Error Handling**: Gracefully managing tool failures and edge cases
- **Performance**: Using caching and optimization techniques
- **User Experience**: Creating intuitive interfaces for AI interaction

Start with Step 1 and work your way through each example to build your understanding progressively.