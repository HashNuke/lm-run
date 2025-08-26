import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import * as yaml from 'js-yaml';
import * as Handlebars from 'handlebars';
import type { ModelsConfig, ModelConfig } from './types';
import { parseModelString } from './model-utils';

export function globalConfigDir(): string {
  const envPath = process.env.LMRUN_CONFIG_PATH;
  if (envPath) {
    return envPath;
  }
  return path.join(os.homedir(), '.lm-run');
}

// Configuration file interfaces
export interface ProviderConfigEntry {
  package?: string;
  config?: Record<string, any>;
}

export interface ProfileConfig {
  lite: string; // format: provider/model
  work: string; // format: provider/model
  think: string; // format: provider/model
}

export interface YamlConfig {
  providers?: Record<string, ProviderConfigEntry>;
  profiles?: Record<string, ProfileConfig>;
}

// Global config state
let globalConfig: YamlConfig | null = null;
let configPath: string | null = null;

// Initialize config with custom path (called once from CLI)
export function initializeConfig(customConfigPath?: string): void {
  configPath = customConfigPath || path.join(globalConfigDir(), 'config.yml');
  globalConfig = null; // Reset cache when path changes
}

// Load YAML configuration file (memoized)
export function loadYamlConfig(): YamlConfig | null {
  // Return cached config if available
  if (globalConfig !== null) {
    return globalConfig;
  }

  const currentConfigPath = configPath || path.join(globalConfigDir(), 'config.yml');

  try {
    if (!fs.existsSync(currentConfigPath)) {
      globalConfig = null;
      return null;
    }

    // Load file as Handlebars template
    const templateContent = fs.readFileSync(currentConfigPath, 'utf8');

    // Compile and process the template with environment variables
    const template = Handlebars.compile(templateContent);
    const processedContent = template(process.env);

    // Parse the processed content as YAML
    const config = yaml.load(processedContent) as YamlConfig;

    // Validate structure
    if (typeof config !== 'object' || config === null) {
      throw new Error('Invalid YAML structure: expected object at root');
    }

    // Cache the config
    globalConfig = config;
    return config;
  } catch (error: any) {
    throw new Error(`Failed to load config file (${currentConfigPath}): ${error.message}`);
  }
}

// Get cached config (throws if not loaded)
export function getConfig(): YamlConfig | null {
  return globalConfig;
}

// Get profile configuration
export function getProfileConfig(profileName: string, config: YamlConfig): ProfileConfig {
  const profiles = config.profiles || {};
  const defaultProfile = profiles.default;
  const selectedProfile = profiles[profileName];

  if (!defaultProfile) {
    throw new Error('No "default" profile found in config.yml');
  }

  if (profileName === 'default') {
    return defaultProfile;
  }

  if (!selectedProfile) {
    throw new Error(`Profile "${profileName}" not found in config.yml`);
  }

  // Merge default with selected profile (selected overrides default)
  return {
    lite: selectedProfile.lite || defaultProfile.lite,
    work: selectedProfile.work || defaultProfile.work,
    think: selectedProfile.think || defaultProfile.think,
  };
}

// Convert profile config to ModelsConfig
export function profileToModelsConfig(profile: ProfileConfig, config: YamlConfig): ModelsConfig {
  const createModelConfig = (modelString: string): ModelConfig => {
    const { provider, model } = parseModelString(modelString);

    // Get provider config if available
    const providerConfig = config.providers?.[provider];

    return {
      provider,
      model,
      config: providerConfig?.config
    };
  };

  return {
    lite: createModelConfig(profile.lite),
    work: createModelConfig(profile.work),
    think: createModelConfig(profile.think),
  };
}

// Create ModelsConfig from single model override
export function createSingleModelConfig(modelString: string, config: YamlConfig): ModelsConfig {
  const { provider, model } = parseModelString(modelString);

  // Get provider config if available
  const providerConfig = config.providers?.[provider];

  const modelConfig: ModelConfig = {
    provider,
    model,
    config: providerConfig?.config
  };

  return {
    lite: modelConfig,
    work: modelConfig,
    think: modelConfig,
  };
}

// Get provider package name
export function getProviderPackage(providerName: string, config: YamlConfig): string {
  const providerConfig = config.providers?.[providerName];
  return providerConfig?.package || `@ai-sdk/${providerName}`;
}

// Generate provider configuration JSON for models-by-mode
export function generateProviderConfigJson(modelsConfig: ModelsConfig, yamlConfig: YamlConfig): string | undefined {
  const providerConfigs: Record<string, any> = {};

  // Collect unique providers and their configs
  const uniqueProviders = new Set([
    modelsConfig.lite.provider,
    modelsConfig.work.provider,
    modelsConfig.think.provider
  ]);

  let hasConfig = false;
  for (const provider of uniqueProviders) {
    const config = yamlConfig.providers?.[provider]?.config;
    if (config) {
      providerConfigs[provider] = config;
      hasConfig = true;
    }
  }

  return hasConfig ? JSON.stringify(providerConfigs) : undefined;
}
