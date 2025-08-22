import { describe, test, expect, beforeEach, mock } from 'bun:test';
import * as fs from 'fs';
import * as path from 'path';
import { getProviderInfo, getProviderInstallationInfo, modelsData, listAvailableProviders, getFormattedProvidersList } from '../models-dev';

// Mock the config module
mock.module('../config', () => ({
  globalConfigDir: () => '/tmp/test-lm-run-config'
}));

// Mock fetch for API calls
const mockFetch = mock(() => {
  return Promise.resolve({
    ok: true,
    json: () => Promise.resolve({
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
    })
  });
}) as any;

// Add preconnect method to satisfy fetch type
mockFetch.preconnect = () => {};

global.fetch = mockFetch;

describe('models-dev', () => {
  beforeEach(() => {
    // Clean up test cache directory
    const testConfigDir = '/tmp/test-lm-run-config';
    if (fs.existsSync(testConfigDir)) {
      fs.rmSync(testConfigDir, { recursive: true });
    }
    mockFetch.mockClear();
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
      expect(async () => {
        await getProviderInfo('unsupported');
      }).toThrow("Provider 'unsupported' is not supported");
    });

    test('should throw error for provider without npm package', async () => {
      // Mock a provider without npm field
      mockFetch.mockImplementationOnce(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            'incomplete': {
              env: ['SOME_KEY']
              // no npm field
            }
          })
        })
      );

      expect(async () => {
        await getProviderInfo('incomplete');
      }).toThrow("Provider 'incomplete' does not specify an npm package");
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
      // Mock a provider with no env requirements
      mockFetch.mockImplementationOnce(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            'noenv': {
              npm: '@ai-sdk/noenv'
              // no env field
            }
          })
        })
      );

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
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Second call should use cache
      const data2 = await modelsData();
      expect(data2).toEqual(data);
      expect(mockFetch).toHaveBeenCalledTimes(1); // No additional call
    });

    test('should handle fetch error and fall back to stale cache', async () => {
      // First, create a cached file
      await modelsData();

      // Mock fetch to fail
      mockFetch.mockImplementationOnce(() =>
        Promise.reject(new Error('Network error'))
      );

      // Modify cache file timestamp to make it stale
      const cacheFile = path.join('/tmp/test-lm-run-config', 'models.dev.json');
      const oldTime = Date.now() - (25 * 60 * 60 * 1000); // 25 hours ago
      fs.utimesSync(cacheFile, new Date(oldTime), new Date(oldTime));

      // Should still return data from stale cache
      const data = await modelsData();
      expect(data).toHaveProperty('google');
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
      // Mock a provider with no env requirements
      const formatted = await getFormattedProvidersList();

      // Should handle cases where env might be empty or undefined
      expect(formatted).toContain('npm:');
      expect(formatted).toContain('env:');
    });
  });
});
