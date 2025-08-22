import { describe, test, expect, beforeEach, mock, afterEach } from "bun:test";
import {
  initializeModelsByMode,
  getModelsByMode,
  resetModelsByMode
} from "../src/models-by-mode";
import type { ModelsConfig } from "../src/types";

// Mock the provider-loader module  
const mockLoadProvider = mock();

mock.module('../src/provider-loader', () => ({
  loadProvider: mockLoadProvider
}));

describe("models-by-mode", () => {
  beforeEach(() => {
    mockLoadProvider.mockClear();
    resetModelsByMode();
    
    // Create mock provider functions that match AI SDK provider interface
    const mockGoogleProvider = (model: string) => ({ 
      model: `google:${model}`, 
      provider: 'google' 
    });
    
    const mockGroqProvider = (model: string) => ({ 
      model: `groq:${model}`, 
      provider: 'groq' 
    });
    
    // Mock loadProvider to return appropriate provider based on input
    mockLoadProvider.mockImplementation(async (providerName: string) => {
      if (providerName === 'google') {
        return mockGoogleProvider;
      } else if (providerName === 'groq') {
        return mockGroqProvider;
      } else {
        throw new Error(`Provider '${providerName}' is not supported`);
      }
    });
  });

  describe("initializeModelsByMode", () => {
    test("should create models-by-mode provider with different models", async () => {
      const models: ModelsConfig = {
        lite: { provider: "google", model: "gemini-2.0-flash" },
        work: { provider: "groq", model: "llama-3.1-8b-instant" },
        think: { provider: "google", model: "gemini-2.0-flash-thinking" }
      };

      await initializeModelsByMode(models);
      const modelsByMode = getModelsByMode();

      // Test that we can access all mode models
      const liteModel = modelsByMode.languageModel('lite');
      const workModel = modelsByMode.languageModel('work');
      const thinkModel = modelsByMode.languageModel('think');

      expect(liteModel.model).toBe("google:gemini-2.0-flash");
      expect(workModel.model).toBe("groq:llama-3.1-8b-instant");
      expect(thinkModel.model).toBe("google:gemini-2.0-flash-thinking");
    });

    test("should handle same provider for all modes", async () => {
      const models: ModelsConfig = {
        lite: { provider: "google", model: "gemini-2.0-flash" },
        work: { provider: "google", model: "gemini-2.0-flash" },
        think: { provider: "google", model: "gemini-2.0-flash" }
      };

      await initializeModelsByMode(models);
      const modelsByMode = getModelsByMode();

      // Test that all modes work with the same provider
      const liteModel = modelsByMode.languageModel('lite');
      const workModel = modelsByMode.languageModel('work');
      const thinkModel = modelsByMode.languageModel('think');

      expect(liteModel.model).toBe("google:gemini-2.0-flash");
      expect(workModel.model).toBe("google:gemini-2.0-flash");
      expect(thinkModel.model).toBe("google:gemini-2.0-flash");
    });

    test("should handle provider config", async () => {
      const models: ModelsConfig = {
        lite: { provider: "google", model: "gemini-2.0-flash" },
        work: { provider: "google", model: "gemini-2.0-flash" },
        think: { provider: "google", model: "gemini-2.0-flash" }
      };

      await initializeModelsByMode(models, "{}");
      const modelsByMode = getModelsByMode();

      // Should work with config
      expect(() => modelsByMode.languageModel('work')).not.toThrow();
    });

    test("should throw error for invalid JSON config", async () => {
      const models: ModelsConfig = {
        lite: { provider: "google", model: "gemini-2.0-flash" },
        work: { provider: "google", model: "gemini-2.0-flash" },
        think: { provider: "google", model: "gemini-2.0-flash" }
      };

      try {
        await initializeModelsByMode(models, "invalid json");
        expect(true).toBe(false); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain("Invalid provider configuration JSON");
      }
    });

    test("should throw error for unknown provider", async () => {
      const models: ModelsConfig = {
        lite: { provider: "unknown", model: "some-model" },
        work: { provider: "unknown", model: "some-model" },
        think: { provider: "unknown", model: "some-model" }
      };

      try {
        await initializeModelsByMode(models);
        expect(true).toBe(false); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain("not supported");
      }
    });
  });

  describe("getModelsByMode", () => {
    test("should throw error if not initialized", () => {
      expect(() => getModelsByMode()).toThrow("not initialized");
    });

    test("should return initialized provider", async () => {
      const models: ModelsConfig = {
        lite: { provider: "google", model: "gemini-2.0-flash" },
        work: { provider: "google", model: "gemini-2.0-flash" },
        think: { provider: "google", model: "gemini-2.0-flash" }
      };

      await initializeModelsByMode(models);
      const modelsByMode = getModelsByMode();
      
      expect(modelsByMode).toBeDefined();
      expect(typeof modelsByMode.languageModel).toBe('function');
    });
  });

  describe("integration with mixed providers", () => {
    test("should work with different providers for different modes", async () => {
      const models: ModelsConfig = {
        lite: { provider: "google", model: "gemini-2.0-flash" },
        work: { provider: "groq", model: "llama-3.1-8b-instant" },
        think: { provider: "google", model: "gemini-2.0-flash-thinking" }
      };

      await initializeModelsByMode(models);
      const modelsByMode = getModelsByMode();

      // Test that different providers work correctly
      const liteModel = modelsByMode.languageModel('lite');
      const workModel = modelsByMode.languageModel('work');
      const thinkModel = modelsByMode.languageModel('think');

      expect(liteModel.provider).toBe('google');
      expect(workModel.provider).toBe('groq'); 
      expect(thinkModel.provider).toBe('google');
    });
  });
});