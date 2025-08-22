import { mock } from 'bun:test';

export interface MockManager {
  restore: () => void;
}

/**
 * Creates an isolated mock for a module that can be restored after the test
 */
export function createModuleMock(modulePath: string, mockImplementation: any): MockManager {
  const mockRestore = mock.module(modulePath, () => mockImplementation);
  
  return {
    restore: () => {
      if (mockRestore && typeof mockRestore === 'function') {
        mockRestore();
      } else if (mockRestore && typeof mockRestore.restore === 'function') {
        mockRestore.restore();
      }
    }
  };
}

/**
 * Creates mock functions for the models-dev module specifically
 */
export function createModelsDevMocks() {
  const mockGetProviderInfo = mock();
  const mockGetProviderInstallationInfo = mock();
  const mockModelsData = mock();
  const mockListAvailableProviders = mock();
  const mockGetFormattedProvidersList = mock();

  const mockManager = createModuleMock('../src/models-dev', {
    getProviderInfo: mockGetProviderInfo,
    getProviderInstallationInfo: mockGetProviderInstallationInfo,
    modelsData: mockModelsData,
    listAvailableProviders: mockListAvailableProviders,
    getFormattedProvidersList: mockGetFormattedProvidersList
  });

  return {
    mocks: {
      getProviderInfo: mockGetProviderInfo,
      getProviderInstallationInfo: mockGetProviderInstallationInfo,
      modelsData: mockModelsData,
      listAvailableProviders: mockListAvailableProviders,
      getFormattedProvidersList: mockGetFormattedProvidersList
    },
    restore: mockManager.restore
  };
}

/**
 * Creates isolated mocks for provider-loader tests
 */
export function createProviderLoaderMocks() {
  const mockGetProviderInfo = mock();
  const mockGetProviderInstallationInfo = mock();

  const mockManager = createModuleMock('../src/models-dev', {
    getProviderInfo: mockGetProviderInfo,
    getProviderInstallationInfo: mockGetProviderInstallationInfo
  });

  return {
    mocks: {
      getProviderInfo: mockGetProviderInfo,
      getProviderInstallationInfo: mockGetProviderInstallationInfo
    },
    restore: mockManager.restore
  };
}

/**
 * Helper to setup common provider info mock responses
 */
export function setupProviderInfoMocks(mockGetProviderInfo: any) {
  mockGetProviderInfo
    .mockImplementation((provider: string) => {
      switch (provider) {
        case 'google':
          return Promise.resolve({
            npm: '@ai-sdk/google',
            env: ['GOOGLE_GENERATIVE_AI_API_KEY'],
            models: {
              'gemini-2.0-flash': {},
              'gemini-1.5-pro': {}
            }
          });
        case 'openai':
          return Promise.resolve({
            npm: '@ai-sdk/openai',
            env: ['OPENAI_API_KEY'],
            models: {
              'gpt-4': {},
              'gpt-3.5-turbo': {}
            }
          });
        case 'groq':
          return Promise.resolve({
            npm: '@ai-sdk/groq',
            env: ['GROQ_API_KEY']
          });
        case 'nonexistent':
          return Promise.resolve({
            npm: '@ai-sdk/nonexistent',
            env: []
          });
        case 'incomplete':
          return Promise.reject(new Error("Provider 'incomplete' does not specify an npm package"));
        case 'noenv':
          return Promise.resolve({
            npm: '@ai-sdk/noenv'
            // no env field
          });
        default:
          return Promise.reject(new Error(`Provider '${provider}' is not supported`));
      }
    });
}

/**
 * Helper to setup installation info mock responses
 */
export function setupInstallationInfoMocks(mockGetProviderInstallationInfo: any) {
  mockGetProviderInstallationInfo
    .mockImplementation((provider: string) => {
      switch (provider) {
        case 'openai':
          return Promise.resolve({
            installCommand: 'bun add @ai-sdk/openai',
            envVars: ['OPENAI_API_KEY'],
            setupInstructions: `To use the 'openai' provider:\n\n1. Install the package:\n   bun add @ai-sdk/openai\n\n2. Set the required environment variables:\n   export OPENAI_API_KEY=your_openai_api_key_here\n`
          });
        case 'noenv':
          return Promise.resolve({
            installCommand: 'bun add @ai-sdk/noenv',
            envVars: [],
            setupInstructions: `To use the 'noenv' provider:\n\n1. Install the package:\n   bun add @ai-sdk/noenv\n\n2. No environment variables required.`
          });
        case 'nonexistent':
          return Promise.resolve({
            installCommand: 'bun add @ai-sdk/nonexistent',
            envVars: [],
            setupInstructions: 'Install instructions'
          });
        default:
          return Promise.reject(new Error(`Provider '${provider}' installation info not available`));
      }
    });
}

/**
 * Utility to clear all mocks
 */
export function clearAllMocks(...mocks: any[]) {
  mocks.forEach(mock => {
    if (mock && typeof mock.mockClear === 'function') {
      mock.mockClear();
    }
  });
}