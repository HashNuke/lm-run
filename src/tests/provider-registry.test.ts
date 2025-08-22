import { describe, test, expect } from "bun:test";
import { 
  createConfiguredRegistry,
  formatModelString, 
  parseModelString 
} from "../provider-registry";

describe("provider-registry", () => {
  describe("createConfiguredRegistry", () => {
    test("should create registry with specified providers", async () => {
      const registry = await createConfiguredRegistry(['google', 'groq']);
      
      // Test that we can access google and groq providers
      expect(() => registry.languageModel("google:gemini-2.0-flash")).not.toThrow();
      expect(() => registry.languageModel("groq:llama-3.1-8b-instant")).not.toThrow();
    });

    test("should handle provider config", async () => {
      const registry = await createConfiguredRegistry(['google'], "{}");
      
      // Should have google provider
      expect(() => registry.languageModel("google:gemini-2.0-flash")).not.toThrow();
    });

    test("should throw error for invalid JSON config", async () => {
      try {
        await createConfiguredRegistry(['google'], "invalid json");
        expect(true).toBe(false); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain("Invalid provider configuration JSON");
      }
    });

    test("should handle unknown provider", async () => {
      try {
        await createConfiguredRegistry(['unknown']);
        expect(true).toBe(false); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain("not supported");
      }
    });
  });

  describe("single provider usage", () => {
    test("should create registry with single provider string", async () => {
      const registry = await createConfiguredRegistry('google');
      
      // Test that we can access google provider
      expect(() => registry.languageModel("google:gemini-2.0-flash")).not.toThrow();
    });
  });

  describe("formatModelString", () => {
    test("should format provider and model into registry string", () => {
      expect(formatModelString("google", "gemini-2.0-flash")).toBe("google:gemini-2.0-flash");
      expect(formatModelString("groq", "llama-3.1-8b-instant")).toBe("groq:llama-3.1-8b-instant");
    });

    test("should handle models with special characters", () => {
      expect(formatModelString("groq", "moonshot/kimi-k2-instruct")).toBe("groq:moonshot/kimi-k2-instruct");
      expect(formatModelString("google", "gemini-2.0-flash-exp")).toBe("google:gemini-2.0-flash-exp");
    });
  });

  describe("parseModelString", () => {
    test("should parse valid model strings", () => {
      expect(parseModelString("google:gemini-2.0-flash")).toEqual({
        provider: "google",
        model: "gemini-2.0-flash"
      });
      
      expect(parseModelString("groq:llama-3.1-8b-instant")).toEqual({
        provider: "groq",
        model: "llama-3.1-8b-instant"
      });
    });

    test("should handle models with colons in their names", () => {
      expect(parseModelString("provider:namespace:model:version")).toEqual({
        provider: "provider",
        model: "namespace:model:version"
      });
    });

    test("should throw error for invalid format", () => {
      expect(() => parseModelString("invalid")).toThrow("Invalid model string format: invalid");
      expect(() => parseModelString("")).toThrow("Invalid model string format: ");
      expect(() => parseModelString("provider:")).toThrow("Invalid model string format: provider:");
      expect(() => parseModelString(":model")).toThrow("Invalid model string format: :model");
    });
  });

  describe("integration with model selection", () => {
    test("should work with different model configurations", async () => {
      const registry = await createConfiguredRegistry(['google', 'groq']);
      
      // Test single model access
      const modelString = formatModelString("google", "gemini-2.0-flash");
      expect(() => registry.languageModel(modelString)).not.toThrow();
      
      // Test groq model access
      const groqModelString = formatModelString("groq", "llama-3.1-8b-instant");
      expect(() => registry.languageModel(groqModelString)).not.toThrow();
    });
  });
});