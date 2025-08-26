import { customProvider } from 'ai';
import type { ModelsConfig, ModelConfig } from "./types";
import { loadProvider } from './provider-loader';
import { logger } from './logger';

let modelsByMode: any = null;

/**
 * Initialize the global models-by-mode provider
 * Creates a custom provider with 'lite', 'work', and 'think' language models
 */
export async function initializeModelsByMode(
  models: ModelsConfig,
  providerConfig?: string
): Promise<void> {
  // Parse provider configuration JSON if provided
  let config: Record<string, any> = {};

  if (providerConfig) {
    try {
      config = JSON.parse(providerConfig);
      logger.info('Parsed provider configuration', { providers: Object.keys(config) });
    } catch (error) {
      logger.error('Failed to parse provider configuration', { error, providerConfig });
      throw new Error(`Invalid provider configuration JSON: ${error}`);
    }
  }

  // Import YAML config helper to check provider packages
  const { getConfig, getProviderPackage } = await import('./config');
  const yamlConfig = getConfig();

  // Helper function to check if a provider uses openai-compatible package
  const isOpenAICompatible = (providerName: string): boolean => {
    if (!yamlConfig) return false;
    try {
      const packageName = getProviderPackage(providerName, yamlConfig);
      return packageName === '@ai-sdk/openai-compatible';
    } catch {
      return false;
    }
  };

  // Get unique providers needed (excluding openai-compatible which is handled separately)
  const uniqueProviders = new Set([
    models.lite.provider,
    models.work.provider,
    models.think.provider
  ].filter(provider => !isOpenAICompatible(provider)));

  // Load all required providers
  const providers: Record<string, any> = {};
  for (const providerName of uniqueProviders) {
    providers[providerName] = await loadProvider(providerName);
  }

  logger.info('Creating models-by-mode provider', {
    providers: Object.keys(providers),
    models: {
      lite: `${models.lite.provider}:${models.lite.model}`,
      work: `${models.work.provider}:${models.work.model}`,
      think: `${models.think.provider}:${models.think.model}`
    }
  });

  // Create custom provider with mode-based language models
  const languageModels: Record<string, any> = {};
  
  for (const [mode, modelConfig] of Object.entries(models) as [keyof ModelsConfig, ModelConfig][]) {
    if (isOpenAICompatible(modelConfig.provider)) {
      // Special handling for openai-compatible providers
      const { createOpenAICompatible } = await import('@ai-sdk/openai-compatible');
      logger.info(`Creating openai-compatible provider for ${mode}`, { provider: modelConfig.provider, config: modelConfig.config });
      const compatProvider = createOpenAICompatible(modelConfig.config || {});
      languageModels[mode] = compatProvider(modelConfig.model);
    } else {
      // Standard provider handling
      languageModels[mode] = providers[modelConfig.provider](modelConfig.model);
    }
  }

  modelsByMode = customProvider({
    languageModels
  });

  logger.info('Models-by-mode provider initialized successfully');
}

/**
 * Get the global models-by-mode provider
 * Usage: getModelsByMode().languageModel('lite' | 'work' | 'think')
 */
export function getModelsByMode() {
  if (!modelsByMode) {
    throw new Error('Models-by-mode provider not initialized. Call initializeModelsByMode first.');
  }
  return modelsByMode;
}

/**
 * Reset the global provider (useful for testing)
 */
export function resetModelsByMode(): void {
  modelsByMode = null;
}
