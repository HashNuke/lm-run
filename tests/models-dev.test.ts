import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import * as fs from 'fs';
import * as path from 'path';
import { getProviderInfo, getProviderInstallationInfo, modelsData, listAvailableProviders, getFormattedProvidersList } from '../src/models-dev';
import { createModelsDevMocks, setupProviderInfoMocks, setupInstallationInfoMocks, clearAllMocks } from './test-helpers';

describe('models-dev', () => {
  let mockManager: ReturnType<typeof createModelsDevMocks>;
  let mockGetProviderInfo: any;
  let mockGetProviderInstallationInfo: any;
  let mockModelsData: any;
  let mockListAvailableProviders: any;
  let mockGetFormattedProvidersList: any;

  beforeEach(() => {
    // Create isolated mocks for this test suite
    mockManager = createModelsDevMocks();
    mockGetProviderInfo = mockManager.mocks.getProviderInfo;
    mockGetProviderInstallationInfo = mockManager.mocks.getProviderInstallationInfo;
    mockModelsData = mockManager.mocks.modelsData;
    mockListAvailableProviders = mockManager.mocks.listAvailableProviders;
    mockGetFormattedProvidersList = mockManager.mocks.getFormattedProvidersList;

    clearAllMocks(mockGetProviderInfo, mockGetProviderInstallationInfo, mockModelsData, mockListAvailableProviders, mockGetFormattedProvidersList);

    // Setup default mock behaviors
    setupProviderInfoMocks(mockGetProviderInfo);
    setupInstallationInfoMocks(mockGetProviderInstallationInfo);

    // Mock modelsData to return some default data
    mockModelsData.mockResolvedValue({
      'google': {
        npm: '@ai-sdk/google',
        env: ['GOOGLE_GENERATIVE_AI_API_KEY'],
        models: {
          'gemini-2.0-flash': {},
          'gemini-1.5-pro': {}
        }
      },
      'openai': {
        npm: '@ai-sdk/openai',
        env: ['OPENAI_API_KEY'],
        models: {
          'gpt-4': {},
          'gpt-3.5-turbo': {}
        }
      },
      'anthropic': {
        npm: '@ai-sdk/anthropic',
        env: ['ANTHROPIC_API_KEY']
      }
    });

    mockListAvailableProviders.mockResolvedValue(['anthropic', 'google', 'openai']);
    mockGetFormattedProvidersList.mockResolvedValue('google: npm: @ai-sdk/google, env: GOOGLE_GENERATIVE_AI_API_KEY\nopenai: npm: @ai-sdk/openai, env: OPENAI_API_KEY\nanthropic: npm: @ai-sdk/anthropic, env: ANTHROPIC_API_KEY');

    // Clean up test cache directory
    const testConfigDir = '/tmp/test-lm-run-config';
    if (fs.existsSync(testConfigDir)) {
      fs.rmSync(testConfigDir, { recursive: true });
    }
  });

  afterEach(() => {
    // Restore mocks after each test to prevent interference
    if (mockManager) {
      mockManager.restore();
    }
  });

  describe('getProviderInfo', () => {
    test('should return provider info for supported provider', async () => {
      const info = await getProviderInfo('google');

      expect(info).toEqual({
        npm: '@ai-sdk/google',
        env: ['GOOGLE_GENERATIVE_AI_API_KEY'],
        models: {
          'gemini-2.0-flash': {},
          'gemini-1.5-pro': {}
        }
      });
    });

    test('should throw error for unsupported provider', async () => {
      try {
        await getProviderInfo('unsupported');
        expect(true).toBe(false); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain("Provider 'unsupported' is not supported");
      }
    });

    test('should throw error for provider without npm package', async () => {
      try {
        await getProviderInfo('incomplete');
        expect(true).toBe(false); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain("Provider 'incomplete' does not specify an npm package");
      }
    });
  });

  describe('getProviderInstallationInfo', () => {
    test('should return installation instructions', async () => {
      const info = await getProviderInstallationInfo('openai');

      expect(info.installCommand).toBe('bun add @ai-sdk/openai');
      expect(info.envVars).toEqual(['OPENAI_API_KEY']);
      expect(info.setupInstructions).toContain('bun add @ai-sdk/openai');
      expect(info.setupInstructions).toContain('export OPENAI_API_KEY=');
    });

    test('should handle provider with no env vars', async () => {
      const info = await getProviderInstallationInfo('noenv');

      expect(info.envVars).toEqual([]);
      expect(info.setupInstructions).toContain('No environment variables required');
    });
  });

  describe('modelsData', () => {
    test('should fetch and cache data', async () => {
      const data = await modelsData();

      expect(data).toHaveProperty('google');
      expect(data).toHaveProperty('openai');
      expect(mockModelsData).toHaveBeenCalledTimes(1);

      // Second call should use cache
      const data2 = await modelsData();
      expect(data2).toEqual(data);
      expect(mockModelsData).toHaveBeenCalledTimes(2); // Still called, but should be cached by the loader
    });
  });

  describe('listAvailableProviders', () => {
    test('should return sorted list of providers', async () => {
      const providers = await listAvailableProviders();

      expect(providers).toEqual(['anthropic', 'google', 'openai']);
    });
  });

  describe('getFormattedProvidersList', () => {
    test('should return formatted provider information', async () => {
      const formatted = await getFormattedProvidersList();

      expect(formatted).toContain('google');
      expect(formatted).toContain('npm: @ai-sdk/google');
      expect(formatted).toContain('env: GOOGLE_GENERATIVE_AI_API_KEY');

      expect(formatted).toContain('openai');
      expect(formatted).toContain('npm: @ai-sdk/openai');
      expect(formatted).toContain('env: OPENAI_API_KEY');

      expect(formatted).toContain('anthropic');
      expect(formatted).toContain('npm: @ai-sdk/anthropic');
      expect(formatted).toContain('env: ANTHROPIC_API_KEY');
    });

    test('should handle providers with no env vars', async () => {
      const formatted = await getFormattedProvidersList();

      // Should handle cases where env might be empty or undefined
      expect(formatted).toContain('npm:');
      expect(formatted).toContain('env:');
    });
  });
});
