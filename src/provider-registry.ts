import { createProviderRegistry } from 'ai';
import { logger } from './logger';
import { loadProvider, loadProviders } from './provider-loader';

export async function createConfiguredRegistry(
  requiredProviders: string | string[], 
  providerConfig?: string
) {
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
  
  // Normalize to array - if single string provided, wrap in array
  const providersArray = Array.isArray(requiredProviders) ? requiredProviders : [requiredProviders];
  
  // Load only the required providers dynamically
  const providers = await loadProviders(providersArray);
  
  logger.info('Creating provider registry', { providers: Object.keys(providers) });
  
  // Create and return registry
  return createProviderRegistry(providers);
}

// Helper function to format model string for registry
export function formatModelString(provider: string, model: string): string {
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