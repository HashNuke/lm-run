import { logger } from './logger';
import { getProviderInfo, getProviderInstallationInfo } from './models-dev';
import { getConfig, getProviderPackage } from './config';

// Cache for loaded providers to avoid re-importing
const providerCache = new Map<string, any>();

/**
 * Dynamically load a provider using models.dev metadata
 * @param providerName - The provider name (e.g., 'google', 'openai', 'anthropic')
 * @returns The provider instance
 * @throws Error with installation instructions if provider not available
 */
export async function loadProvider(providerName: string): Promise<any> {
  // Check cache first
  if (providerCache.has(providerName)) {
    logger.info(`Using cached provider: ${providerName}`);
    return providerCache.get(providerName);
  }

  try {
    // First try to get package name from YAML config
    let packageName: string;
    try {
      const yamlConfig = getConfig();
      if (yamlConfig) {
        packageName = getProviderPackage(providerName, yamlConfig);
      } else {
        // Fallback to models.dev
        const providerInfo = await getProviderInfo(providerName);
        packageName = providerInfo.npm;
      }
    } catch (yamlError) {
      // Fallback to models.dev if YAML config fails
      const providerInfo = await getProviderInfo(providerName);
      packageName = providerInfo.npm;
    }

    logger.info(`Loading provider: ${providerName} from package: ${packageName}`);

    // Attempt dynamic import
    const module = await import(packageName);
    
    // Extract the provider instance - most AI SDK providers export their main provider
    // with the same name as the provider (e.g., 'google' from @ai-sdk/google)
    let provider = module[providerName];
    
    // Fallback: try common export patterns
    if (!provider) {
      const moduleKeys = Object.keys(module);
      provider = module.default || (moduleKeys.length > 0 ? module[moduleKeys[0]!] : undefined);
    }

    if (!provider) {
      throw new Error(
        `Unable to find provider export in package '${packageName}'. ` +
        `Expected export named '${providerName}' or default export.`
      );
    }

    // Cache the provider
    providerCache.set(providerName, provider);
    logger.info(`Successfully loaded and cached provider: ${providerName}`);

    return provider;
  } catch (error: any) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' || error.message.includes('Cannot find module')) {
      // Provider package not installed - provide installation instructions
      try {
        const installInfo = await getProviderInstallationInfo(providerName);
        throw new Error(
          `Provider '${providerName}' is not installed.\n\n` +
          installInfo.setupInstructions
        );
      } catch (infoError) {
        // Fallback if we can't get installation info
        throw new Error(
          `Provider '${providerName}' is not installed and no installation info available.\n` +
          `Original error: ${error.message}`
        );
      }
    }
    
    // Re-throw other errors (unsupported provider, import errors, etc.)
    throw error;
  }
}

/**
 * Check if a provider is available (installed and can be imported)
 * @param providerName - The provider name
 * @returns true if provider can be loaded, false otherwise
 */
export async function isProviderAvailable(providerName: string): Promise<boolean> {
  try {
    await loadProvider(providerName);
    return true;
  } catch {
    return false;
  }
}

/**
 * Load multiple providers and return a providers object for registry creation
 * @param providerNames - Array of provider names to load
 * @returns Object mapping provider names to provider instances
 */
export async function loadProviders(providerNames: string[]): Promise<Record<string, any>> {
  const providers: Record<string, any> = {};
  const errors: string[] = [];

  for (const providerName of providerNames) {
    try {
      providers[providerName] = await loadProvider(providerName);
      logger.info(`Loaded provider: ${providerName}`);
    } catch (error: any) {
      logger.error(`Failed to load provider: ${providerName}`, { error: error.message });
      errors.push(`${providerName}: ${error.message}`);
    }
  }

  if (Object.keys(providers).length === 0 && errors.length > 0) {
    throw new Error(
      `Failed to load any providers:\n\n${errors.join('\n\n')}`
    );
  }

  if (errors.length > 0) {
    logger.warn(`Some providers failed to load`, { errors });
  }

  return providers;
}

/**
 * Clear the provider cache (useful for testing or forcing re-import)
 */
export function clearProviderCache(): void {
  providerCache.clear();
  logger.info('Provider cache cleared');
}