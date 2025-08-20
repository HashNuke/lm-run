interface ModelInfo {
  id: string;
  name: string;
  provider: string;
  capabilities?: string[];
}

interface ModelsAPIResponse {
  models?: Array<{
    id: string;
    name: string;
    provider: string;
    capabilities?: string[];
  }>;
}

let cachedModels: ModelInfo[] | null = null;
let cacheExpiry: number = 0;

const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours
const MODELS_API_URL = "https://models.dev/api.json";

export async function fetchModels(): Promise<ModelInfo[]> {
  const now = Date.now();
  
  if (cachedModels && cacheExpiry > now) {
    return cachedModels;
  }

  try {
    const response = await fetch(MODELS_API_URL);
    if (!response.ok) {
      throw new Error(`Failed to fetch models: ${response.statusText}`);
    }
    
    const data = await response.json() as ModelsAPIResponse;
    cachedModels = data.models || [];
    cacheExpiry = now + CACHE_TTL;
    
    return cachedModels;
  } catch (error) {
    console.warn("Failed to fetch models from API, using empty cache");
    return [];
  }
}

export async function validateModel(provider: string, modelId: string): Promise<boolean> {
  const models = await fetchModels();
  const exists = models.some(
    model => model.provider === provider && model.id === modelId
  );
  
  if (!exists) {
    console.warn(`Warning: Model '${modelId}' is not in our known models list and may not exist. Proceeding anyway...`);
  }
  
  return true;
}

export async function getAvailableProviders(): Promise<string[]> {
  const models = await fetchModels();
  const providers = new Set(models.map(model => model.provider));
  return Array.from(providers);
}

export async function getModelsForProvider(provider: string): Promise<string[]> {
  const models = await fetchModels();
  return models
    .filter(model => model.provider === provider)
    .map(model => model.id);
}