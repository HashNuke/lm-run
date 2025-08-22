import * as fs from 'fs';
import * as path from 'path';
import { globalConfigDir } from './config';
import { logger } from './logger';

interface ProviderInfo {
  npm?: string;
  env?: string[];
  models?: Record<string, any>;
  doc?: string;
}

interface ModelsDevAPI {
  [provider: string]: ProviderInfo;
}

const MODELS_DEV_API_URL = 'https://models.dev/api.json';
const CACHE_FILE = 'models.dev.json';
const CACHE_DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Get the path to the cached models.dev data
 */
function getCacheFilePath(): string {
  return path.join(globalConfigDir(), CACHE_FILE);
}

/**
 * Check if cached data is still valid (less than 24 hours old)
 */
function isCacheValid(filePath: string): boolean {
  try {
    const stats = fs.statSync(filePath);
    const now = Date.now();
    const fileAge = now - stats.mtime.getTime();
    return fileAge < CACHE_DURATION_MS;
  } catch {
    return false;
  }
}

/**
 * Fetch models.dev API data and cache it locally
 * Returns cached data if available and valid, otherwise fetches fresh data
 */
export async function modelsData(): Promise<ModelsDevAPI> {
  const cacheFilePath = getCacheFilePath();
  
  // Check if we have valid cached data
  if (isCacheValid(cacheFilePath)) {
    try {
      const cachedData = fs.readFileSync(cacheFilePath, 'utf-8');
      const parsed = JSON.parse(cachedData);
      logger.info('Using cached models.dev data');
      return parsed;
    } catch (error) {
      logger.warn('Failed to read cached models.dev data', { error });
      // Continue to fetch fresh data
    }
  }
  
  // Fetch fresh data from models.dev API
  try {
    logger.info('Fetching fresh models.dev data');
    const response = await fetch(MODELS_DEV_API_URL);
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const data = await response.json() as ModelsDevAPI;
    
    // Ensure config directory exists
    const configDir = globalConfigDir();
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true });
    }
    
    // Cache the data
    fs.writeFileSync(cacheFilePath, JSON.stringify(data, null, 2));
    logger.info('Cached fresh models.dev data');
    
    return data;
  } catch (error) {
    logger.error('Failed to fetch models.dev data', { error });
    
    // Try to use stale cache as fallback
    if (fs.existsSync(cacheFilePath)) {
      try {
        const staleData = fs.readFileSync(cacheFilePath, 'utf-8');
        const parsed = JSON.parse(staleData);
        logger.warn('Using stale cached models.dev data as fallback');
        return parsed;
      } catch (staleError) {
        logger.error('Failed to read stale cache', { error: staleError });
      }
    }
    
    throw new Error(`Failed to fetch models.dev data: ${error}`);
  }
}

/**
 * Get provider information including npm package and environment variables
 * @param provider - The provider name (e.g., 'google', 'openai', 'anthropic')
 * @returns Provider information with npm package and env vars
 * @throws Error if provider is not supported
 */
export async function getProviderInfo(provider: string): Promise<{
  npm: string;
  env: string[];
  models?: Record<string, any>;
}> {
  const apiData = await modelsData();
  
  const providerData = apiData[provider];
  if (!providerData) {
    const availableProviders = Object.keys(apiData).sort();
    throw new Error(
      `Provider '${provider}' is not supported.\n` +
      `Available providers: ${availableProviders.join(', ')}`
    );
  }
  
  if (!providerData.npm) {
    throw new Error(
      `Provider '${provider}' does not specify an npm package. ` +
      `This provider may not be available via npm.`
    );
  }
  
  return {
    npm: providerData.npm,
    env: providerData.env || [],
    models: providerData.models
  };
}

/**
 * Get installation instructions for a provider
 */
export async function getProviderInstallationInfo(provider: string): Promise<{
  installCommand: string;
  envVars: string[];
  setupInstructions: string;
}> {
  const info = await getProviderInfo(provider);
  
  const installCommand = `bun add ${info.npm}`;
  const envVars = info.env;
  
  let setupInstructions = `To use the '${provider}' provider:\n\n`;
  setupInstructions += `1. Install the package:\n   ${installCommand}\n\n`;
  
  if (envVars.length > 0) {
    setupInstructions += `2. Set the required environment variables:\n`;
    for (const envVar of envVars) {
      setupInstructions += `   export ${envVar}=your_${envVar.toLowerCase()}_here\n`;
    }
  } else {
    setupInstructions += `2. No environment variables required.`;
  }
  
  return {
    installCommand,
    envVars,
    setupInstructions
  };
}

/**
 * Check if all required environment variables are set for a provider
 */
export async function checkProviderEnvironment(provider: string): Promise<{
  isValid: boolean;
  missingVars: string[];
}> {
  const info = await getProviderInfo(provider);
  const missingVars: string[] = [];
  
  for (const envVar of info.env) {
    if (!process.env[envVar]) {
      missingVars.push(envVar);
    }
  }
  
  return {
    isValid: missingVars.length === 0,
    missingVars
  };
}

/**
 * List all available providers from models.dev
 */
export async function listAvailableProviders(): Promise<string[]> {
  const apiData = await modelsData();
  return Object.keys(apiData).sort();
}

/**
 * Get formatted provider information for display
 */
export async function getFormattedProvidersList(): Promise<string> {
  const apiData = await modelsData();
  const providers = Object.keys(apiData).sort();
  
  let output = '';
  
  for (const provider of providers) {
    const info = apiData[provider];
    
    output += `${provider}\n`;
    
    if (info?.npm) {
      output += ` npm: ${info.npm}\n`;
    } else {
      output += ` npm: (not available)\n`;
    }
    
    if (info?.env && info.env.length > 0) {
      output += ` env: ${info.env.join(',')}\n`;
    } else {
      output += ` env: (none required)\n`;
    }
    
    if (info?.doc) {
      output += ` doc: ${info.doc}\n`;
    } else {
      output += ` doc: (no documentation link)\n`;
    }
    
    output += '\n'; // Empty line between providers
  }
  
  return output.trim(); // Remove trailing newline
}