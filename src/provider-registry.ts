import { createProviderRegistry } from 'ai';
import { logger } from './logger';
import { loadProviders } from './provider-loader';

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
