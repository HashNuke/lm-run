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