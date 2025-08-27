# Provider Configuration

lm-run supports dynamic provider loading through integration with [models.dev](https://models.dev). This means you can use any AI provider without it being bundled with lm-run.

## How Dynamic Provider Loading Works

1. **On-demand Installation**: When you specify a provider that isn't installed, lm-run will tell you exactly how to install it
2. **Automatic Detection**: lm-run uses the [models.dev](https://models.dev) API to get the latest provider information
3. **Environment Setup**: You'll get instructions for required environment variables

## Built-in Providers

These providers are currently included with lm-run:

### Google (Gemini)

To use Google's Gemini models with lm-run, you need to configure your API key:

1. Get an API key from [Google AI Studio](https://aistudio.google.com/apikey)
2. Set the environment variable:
   ```bash
   export GOOGLE_GENERATIVE_AI_API_KEY="your-api-key-here"
   ```

#### Available Models
- `gemini-2.0-flash-exp` (default)
- `gemini-1.5-flash`
- `gemini-1.5-pro`
- `gemini-2.0-flash-thinking`

#### Usage
```bash
# Use default model (gemini-2.0-flash-exp)
bun run chat:google

# Specify a different model
lm-run --provider google --model gemini-1.5-pro
```

### Groq

To use Groq models with lm-run, you need to configure your API key:

1. Get an API key from [Groq Console](https://console.groq.com/keys)
2. Set the environment variable:
   ```bash
   export GROQ_API_KEY="your-api-key-here"
   ```

#### Available Models
- `llama-3.3-70b-versatile`
- `llama-3.2-90b-text-preview`
- `llama-3.2-11b-text-preview`
- `llama-3.2-3b-preview`
- `llama-3.2-1b-preview`
- `llama3-groq-70b-8192-tool-use-preview`
- `llama3-groq-8b-8192-tool-use-preview`
- `mixtral-8x7b-32768`
- `gemma2-9b-it`

#### Usage
```bash
# Use configured model
bun run chat:groq

# Specify a different model
lm-run --provider groq --model moonshot/kimi-k2-instruct
```

## Adding New Providers

To use a provider that isn't built-in (like OpenAI, Anthropic, etc.):

1. Try using the provider:
   ```bash
   lm-run --provider openai --model gpt-4
   ```

2. lm-run will show you installation instructions:
   ```
   Provider 'openai' is not installed.

   To use the 'openai' provider:

   1. Install the package:
      bun add @ai-sdk/openai

   2. Set the required environment variables:
      export OPENAI_API_KEY=your_openai_api_key_here
   ```

3. Follow the instructions and try again

## Supported Providers

All providers from the [AI SDK](https://ai-sdk.dev) are supported through dynamic loading. Some examples:

- **OpenAI**: `@ai-sdk/openai` - Requires `OPENAI_API_KEY`
- **Anthropic**: `@ai-sdk/anthropic` - Requires `ANTHROPIC_API_KEY`
- **Azure OpenAI**: `@ai-sdk/azure` - Requires Azure configuration
- **Cohere**: `@ai-sdk/cohere` - Requires `COHERE_API_KEY`
- **Mistral**: `@ai-sdk/mistral` - Requires `MISTRAL_API_KEY`

For the most up-to-date list and requirements, visit [models.dev](https://models.dev).

### Anthropic

To use Anthropic models with lm-run, configure your API key:

1. Obtain an API key from the [Anthropic console](https://console.anthropic.com/settings/keys).
2. Set the environment variable:
   ```bash
   export ANTHROPIC_API_KEY="your-anthropic-api-key"
   ```

#### Usage Example
```bash
# Run with default Anthropic model
bun run chat:anthropic

# Specify a specific model
lm-run --provider anthropic --model claude-3-opus-20240229
```