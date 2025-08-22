import type { ModelConfig, ModelsConfig, ModelMode } from "./types";

// Helper function to format model string for registry
export function formatModelString(provider: string, model: string): `${string}:${string}` {
  return `${provider}:${model}`;
}

// Helper to parse model string
export function parseModelString(modelString: string): { provider: string; model: string } {
  const [provider, ...modelParts] = modelString.split(':');
  const model = modelParts.join(':'); // Handle models with colons in their names

  if (!provider || !model) {
    throw new Error(`Invalid model string format: ${modelString}. Expected format: provider:model`);
  }

  return { provider, model };
}

/**
 * Check if the models config is a multi-mode configuration
 */
export function isMultiModeConfig(models: ModelsConfig): models is {
  lite: ModelConfig;
  work: ModelConfig;
  think: ModelConfig;
} {
  return typeof models === 'object' &&
         'lite' in models &&
         'work' in models &&
         'think' in models;
}

/**
 * Get the appropriate model configuration for a given mode
 * @param models - The models configuration (single or multi-mode)
 * @param mode - The mode to get the model for (defaults to 'work')
 * @returns The model configuration for the specified mode
 */
export function getModelForMode(
  models: ModelsConfig,
  mode: ModelMode = 'work'
): ModelConfig {
  if (isMultiModeConfig(models)) {
    return models[mode];
  }
  // Single model config - use for all modes
  return models;
}

/**
 * Create a models configuration from CLI arguments
 * Creates a single model configuration for all modes
 *
 * @param provider - Provider name (e.g., 'google', 'groq')
 * @param model - Model name (e.g., 'gemini-2.0-flash')
 * @returns ModelsConfig object
 */
export function createModelsConfig(
  provider: string,
  model: string
): ModelsConfig {
  return {
    provider,
    model
  };
}

/**
 * Get a description of the models configuration for logging/display
 */
export function describeModelsConfig(models: ModelsConfig): string {
  if (isMultiModeConfig(models)) {
    return `Multi-mode: lite=${models.lite.provider}/${models.lite.model}, ` +
           `work=${models.work.provider}/${models.work.model}, ` +
           `think=${models.think.provider}/${models.think.model}`;
  }
  return `Single: ${models.provider}:${models.model}`;
}
