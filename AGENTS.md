# lm-run

lm-run is an AI agent for coding. This project is in typescript. This project uses bun and MUST use bun commands.

Instead of "npm run", use "bun run".
Instead of "npm install", use "bun add"
Instead of "npx <anything>" use "bunx <anything>"

```
# to build the project
bun run build

# to run tests
bun test
```

Maintain a todo.md in this directory that is a checklist of features/functionality we support. Use a markdown checklist. All checklist items must be a maximum of one-line description. We should be able to refer to this file when we want to see currently supported functionality. When new funtionality is implemented, update the todo.md file. The checklist we maintain in the todo.md file should be for features we support. Not for internal refactoring or internal changes that doesn't impact/introduce new functionality.

Whenever we support/implement a new provider, we should add a short note in docs/providers.md (current directory docs dir) about how we should configure the credentials for the provider.

# Testing
- For one-off command testing, you can use any of the models specified in package.json scripts.
- For automated-tests, follow docs here - https://ai-sdk.dev/docs/ai-sdk-core/testing
- Use mock language model when necessary - https://github.com/vercel/ai/blob/v5/packages/provider/src/language-model/v2/language-model-v2.ts

# Tool schemas

For tools defined in src/tools, the tool schemas should be Zod schemas. Not JSON schemas.

# References:

- This is a reference for ai-sdk - https://ai-sdk.dev/llms.txt
- Model Context Protocol - https://modelcontextprotocol.io/llms.txt - our program would be an mcp client because it would call or interact with other mcp servers.

## Task Tool

The `Task` tool allows you to run an independent AI session with a given prompt. It returns the final AI message as output.
