# Provider Configuration

## Google (Gemini)

To use Google's Gemini models with llm-run, you need to configure your API key:

1. Get an API key from [Google AI Studio](https://aistudio.google.com/apikey)
2. Set the environment variable:
   ```bash
   export GOOGLE_GENERATIVE_AI_API_KEY="your-api-key-here"
   ```

### Available Models
- `gemini-2.0-flash-exp` (default)
- `gemini-1.5-flash`
- `gemini-1.5-pro`
- `gemini-2.0-flash-thinking`

### Usage
```bash
# Use default model (gemini-2.0-flash-exp)
bun run chat:google

# Specify a different model
bun run llm-run.ts -c --provider google --model gemini-1.5-pro
```

## Groq

To use Groq models with llm-run, you need to configure your API key:

1. Get an API key from [Groq Console](https://console.groq.com/keys)
2. Set the environment variable:
   ```bash
   export GROQ_API_KEY="your-api-key-here"
   ```

### Available Models
- `llama-3.3-70b-versatile`
- `llama-3.2-90b-text-preview`
- `llama-3.2-11b-text-preview`
- `llama-3.2-3b-preview`
- `llama-3.2-1b-preview`
- `llama3-groq-70b-8192-tool-use-preview`
- `llama3-groq-8b-8192-tool-use-preview`
- `mixtral-8x7b-32768`
- `gemma2-9b-it`

### Usage
```bash
# Use configured model (moonshotai/kimi-k2-instruct)
bun run chat:groq

# Specify a different model
bun run llm-run.ts -c --provider groq --model llama-3.3-70b-versatile
```