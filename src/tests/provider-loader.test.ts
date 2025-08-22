import { describe, test, expect, beforeEach, mock } from 'bun:test';
import { loadProvider, isProviderAvailable, loadProviders, clearProviderCache } from '../provider-loader';

// Mock the models-dev module
const mockGetProviderInfo = mock();
const mockGetProviderInstallationInfo = mock();

mock.module('../models-dev', () => ({
  getProviderInfo: mockGetProviderInfo,
  getProviderInstallationInfo: mockGetProviderInstallationInfo
}));

describe('provider-loader', () => {
  beforeEach(() => {
    clearProviderCache();
    mockGetProviderInfo.mockClear();
    mockGetProviderInstallationInfo.mockClear();
  });

  describe('loadProvider', () => {
    test('should load installed provider successfully', async () => {
      // Mock provider info
      mockGetProviderInfo.mockResolvedValue({
        npm: '@ai-sdk/google',
        env: ['GOOGLE_GENERATIVE_AI_API_KEY']
      });

      // Since @ai-sdk/google is actually installed, this should work
      const provider = await loadProvider('google');
      expect(provider).toBeDefined();
      expect(mockGetProviderInfo).toHaveBeenCalledWith('google');
    });

    test('should cache loaded providers', async () => {
      mockGetProviderInfo.mockResolvedValue({
        npm: '@ai-sdk/google',
        env: ['GOOGLE_GENERATIVE_AI_API_KEY']
      });

      // Load provider twice
      const provider1 = await loadProvider('google');
      const provider2 = await loadProvider('google');

      expect(provider1).toBe(provider2); // Same instance from cache
      expect(mockGetProviderInfo).toHaveBeenCalledTimes(1); // Only called once
    });

    test('should throw helpful error for missing provider', async () => {
      mockGetProviderInfo.mockResolvedValue({
        npm: '@ai-sdk/nonexistent',
        env: []
      });

      try {
        await loadProvider('nonexistent');
        expect(true).toBe(false); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain('Provider \'nonexistent\' is not installed');
        expect(error.message).toContain('Cannot find module');
      }
    });

    test('should throw error for unsupported provider', async () => {
      mockGetProviderInfo.mockRejectedValue(new Error("Provider 'unknown' is not supported"));

      expect(async () => {
        await loadProvider('unknown');
      }).toThrow("Provider 'unknown' is not supported");
    });
  });

  describe('isProviderAvailable', () => {
    test('should return true for available provider', async () => {
      mockGetProviderInfo.mockResolvedValue({
        npm: '@ai-sdk/google',
        env: ['GOOGLE_GENERATIVE_AI_API_KEY']
      });

      const available = await isProviderAvailable('google');
      expect(available).toBe(true);
    });

    test('should return false for unavailable provider', async () => {
      mockGetProviderInfo.mockResolvedValue({
        npm: '@ai-sdk/nonexistent',
        env: []
      });

      const available = await isProviderAvailable('nonexistent');
      expect(available).toBe(false);
    });
  });

  describe('loadProviders', () => {
    test('should load multiple providers', async () => {
      mockGetProviderInfo
        .mockResolvedValueOnce({
          npm: '@ai-sdk/google',
          env: ['GOOGLE_GENERATIVE_AI_API_KEY']
        })
        .mockResolvedValueOnce({
          npm: '@ai-sdk/groq',
          env: ['GROQ_API_KEY']
        });

      const providers = await loadProviders(['google', 'groq']);
      
      expect(providers).toHaveProperty('google');
      expect(providers).toHaveProperty('groq');
      expect(Object.keys(providers)).toHaveLength(2);
    });

    test('should handle partial failures', async () => {
      mockGetProviderInfo
        .mockResolvedValueOnce({
          npm: '@ai-sdk/google',
          env: ['GOOGLE_GENERATIVE_AI_API_KEY']
        })
        .mockResolvedValueOnce({
          npm: '@ai-sdk/nonexistent',
          env: []
        });

      mockGetProviderInstallationInfo.mockResolvedValue({
        installCommand: 'bun add @ai-sdk/nonexistent',
        envVars: [],
        setupInstructions: 'Install instructions'
      });

      const providers = await loadProviders(['google', 'nonexistent']);
      
      // Should successfully load google but fail on nonexistent
      expect(providers).toHaveProperty('google');
      expect(providers).not.toHaveProperty('nonexistent');
      expect(Object.keys(providers)).toHaveLength(1);
    });

    test('should throw error when no providers can be loaded', async () => {
      mockGetProviderInfo.mockResolvedValue({
        npm: '@ai-sdk/nonexistent',
        env: []
      });

      mockGetProviderInstallationInfo.mockResolvedValue({
        installCommand: 'bun add @ai-sdk/nonexistent',
        envVars: [],
        setupInstructions: 'Install instructions'
      });

      expect(async () => {
        await loadProviders(['nonexistent1', 'nonexistent2']);
      }).toThrow('Failed to load any providers');
    });
  });
});