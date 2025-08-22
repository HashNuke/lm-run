import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import { loadProvider, isProviderAvailable, loadProviders, clearProviderCache } from '../src/provider-loader';
import { createProviderLoaderMocks, setupProviderInfoMocks, setupInstallationInfoMocks, clearAllMocks } from './test-helpers';

describe('provider-loader', () => {
  let mockManager: ReturnType<typeof createProviderLoaderMocks>;
  let mockGetProviderInfo: any;
  let mockGetProviderInstallationInfo: any;

  beforeEach(() => {
    // Create isolated mocks for this test suite
    mockManager = createProviderLoaderMocks();
    mockGetProviderInfo = mockManager.mocks.getProviderInfo;
    mockGetProviderInstallationInfo = mockManager.mocks.getProviderInstallationInfo;
    
    clearProviderCache();
    clearAllMocks(mockGetProviderInfo, mockGetProviderInstallationInfo);
    
    // Setup default mock behaviors
    setupProviderInfoMocks(mockGetProviderInfo);
    setupInstallationInfoMocks(mockGetProviderInstallationInfo);
  });

  afterEach(() => {
    // Restore mocks after each test to prevent interference
    if (mockManager) {
      mockManager.restore();
    }
  });

  describe('loadProvider', () => {
    test('should load installed provider successfully', async () => {
      // Since @ai-sdk/google is actually installed, this should work
      const provider = await loadProvider('google');
      expect(provider).toBeDefined();
      expect(mockGetProviderInfo).toHaveBeenCalledWith('google');
    });

    test('should cache loaded providers', async () => {
      // Load provider twice
      const provider1 = await loadProvider('google');
      const provider2 = await loadProvider('google');

      expect(provider1).toBe(provider2); // Same instance from cache
      expect(mockGetProviderInfo).toHaveBeenCalledTimes(1); // Only called once
    });

    test('should throw helpful error for missing provider', async () => {
      try {
        await loadProvider('nonexistent');
        expect(true).toBe(false); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain('Provider \'nonexistent\' is not installed');
        expect(error.message).toContain('Cannot find module');
      }
    });

    test('should throw error for unsupported provider', async () => {
      try {
        await loadProvider('unknown');
        expect(true).toBe(false); // Should not reach here
      } catch (error: any) {
        expect(error.message).toBe("Provider 'unknown' is not supported");
      }
    });
  });

  describe('isProviderAvailable', () => {
    test('should return true for available provider', async () => {
      const available = await isProviderAvailable('google');
      expect(available).toBe(true);
    });

    test('should return false for unavailable provider', async () => {
      const available = await isProviderAvailable('nonexistent');
      expect(available).toBe(false);
    });
  });

  describe('loadProviders', () => {
    test('should load multiple providers', async () => {
      const providers = await loadProviders(['google', 'groq']);

      expect(providers).toHaveProperty('google');
      expect(providers).toHaveProperty('groq');
      expect(Object.keys(providers)).toHaveLength(2);
    });

    test('should handle partial failures', async () => {
      const providers = await loadProviders(['google', 'nonexistent']);

      // Should successfully load google but fail on nonexistent
      expect(providers).toHaveProperty('google');
      expect(providers).not.toHaveProperty('nonexistent');
      expect(Object.keys(providers)).toHaveLength(1);
    });

    test('should throw error when no providers can be loaded', async () => {
      try {
        await loadProviders(['nonexistent1', 'nonexistent2']);
        expect(true).toBe(false); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain('Failed to load any providers');
      }
    });
  });
});
