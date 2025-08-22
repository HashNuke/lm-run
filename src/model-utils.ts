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
 * Get the appropriate model configuration for a given mode
 * @param models - The models configuration
 * @param mode - The mode to get the model for (defaults to 'work')
 * @returns The model configuration for the specified mode
 */
export function getModelForMode(
  models: ModelsConfig,
  mode: ModelMode = 'work'
): ModelConfig {
  return models[mode];
}

/**
 * Create a models configuration from CLI arguments
 * Uses the same model for all modes (lite, work, think)
 *
 * @param provider - Provider name (e.g., 'google', 'groq')
 * @param model - Model name (e.g., 'gemini-2.0-flash')
 * @returns ModelsConfig object
 */
export function createModelsConfig(
  provider: string,
  model: string
): ModelsConfig {
  const modelConfig = { provider, model };
  return {
    lite: modelConfig,
    work: modelConfig,
    think: modelConfig
  };
}

/**
 * Get a description of the models configuration for logging/display
 */
export function describeModelsConfig(models: ModelsConfig): string {
  // Check if all modes use the same model
  const { lite, work, think } = models;
  if (lite.provider === work.provider && lite.model === work.model &&
      work.provider === think.provider && work.model === think.model) {
    return `Single: ${lite.provider}:${lite.model}`;
  }
  return `Models: ${lite.provider}/${lite.model}, ${work.provider}/${work.model}, ${think.provider}/${think.model}`;
}
