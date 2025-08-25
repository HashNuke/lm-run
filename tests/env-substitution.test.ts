import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { substituteEnvVars, substituteEnvVarsInObject, substituteEnvVarsInJsonString } from "../src/env-substitution";

describe("Environment Variable Substitution", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Set up test environment variables
    process.env = { ...originalEnv };
    process.env.TEST_API_KEY = "sk-test-123456";
    process.env.TEST_BASE_URL = "https://api.example.com";
    process.env.TEST_MODEL = "gpt-4";
    process.env.TEST_PROVIDER = "openai";
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe("substituteEnvVars", () => {
    it("should substitute environment variables with env. prefix", () => {
      expect(substituteEnvVars("env.TEST_API_KEY")).toBe("sk-test-123456");
      expect(substituteEnvVars("env.TEST_BASE_URL")).toBe("https://api.example.com");
    });

    it("should return unchanged values without env. prefix", () => {
      expect(substituteEnvVars("regular-string")).toBe("regular-string");
      expect(substituteEnvVars("TEST_API_KEY")).toBe("TEST_API_KEY");
    });

    it("should throw error for undefined environment variables", () => {
      expect(() => substituteEnvVars("env.UNDEFINED_VAR")).toThrow(
        'Environment variable "UNDEFINED_VAR" is not defined'
      );
    });

    it("should throw error for empty variable name", () => {
      expect(() => substituteEnvVars("env.")).toThrow(
        'Invalid environment variable reference: missing variable name after "env."'
      );
    });

    it("should handle non-string inputs by returning them unchanged", () => {
      expect(substituteEnvVars("" as any)).toBe("");
    });
  });

  describe("substituteEnvVarsInObject", () => {
    it("should substitute environment variables in object string values", () => {
      const input = {
        apiKey: "env.TEST_API_KEY",
        baseURL: "env.TEST_BASE_URL",
        model: "env.TEST_MODEL",
        timeout: 5000,
        enabled: true
      };

      const expected = {
        apiKey: "sk-test-123456",
        baseURL: "https://api.example.com",
        model: "gpt-4",
        timeout: 5000,
        enabled: true
      };

      expect(substituteEnvVarsInObject(input)).toEqual(expected);
    });

    it("should handle nested objects", () => {
      const input = {
        providers: {
          openai: {
            apiKey: "env.TEST_API_KEY",
            baseURL: "env.TEST_BASE_URL"
          },
          model: "env.TEST_MODEL"
        },
        settings: {
          timeout: 5000
        }
      };

      const result = substituteEnvVarsInObject(input);
      expect(result.providers.openai.apiKey).toBe("sk-test-123456");
      expect(result.providers.openai.baseURL).toBe("https://api.example.com");
      expect(result.providers.model).toBe("gpt-4");
      expect(result.settings.timeout).toBe(5000);
    });

    it("should handle arrays", () => {
      const input = ["env.TEST_MODEL", "regular-string", { key: "env.TEST_API_KEY" }];
      const result = substituteEnvVarsInObject(input);

      expect(result).toEqual(["gpt-4", "regular-string", { key: "sk-test-123456" }]);
    });

    it("should handle primitive values", () => {
      expect(substituteEnvVarsInObject("env.TEST_API_KEY")).toBe("sk-test-123456");
      expect(substituteEnvVarsInObject("regular-string")).toBe("regular-string");
      expect(substituteEnvVarsInObject(42)).toBe(42);
      expect(substituteEnvVarsInObject(true)).toBe(true);
      expect(substituteEnvVarsInObject(null)).toBe(null);
    });
  });

  describe("substituteEnvVarsInJsonString", () => {
    it("should parse JSON and substitute environment variables", () => {
      const jsonString = JSON.stringify({
        provider: "env.TEST_PROVIDER",
        model: "env.TEST_MODEL",
        config: {
          apiKey: "env.TEST_API_KEY",
          baseURL: "env.TEST_BASE_URL"
        }
      });

      const result = substituteEnvVarsInJsonString(jsonString);

      expect(result).toEqual({
        provider: "openai",
        model: "gpt-4",
        config: {
          apiKey: "sk-test-123456",
          baseURL: "https://api.example.com"
        }
      });
    });

    it("should throw error for invalid JSON", () => {
      expect(() => substituteEnvVarsInJsonString("invalid-json")).toThrow(
        "Invalid JSON string:"
      );
    });

    it("should handle multi-mode configuration", () => {
      const jsonString = JSON.stringify({
        lite: {
          provider: "env.TEST_PROVIDER",
          model: "env.TEST_MODEL"
        },
        work: {
          provider: "google",
          model: "gemini-pro"
        },
        think: {
          provider: "env.TEST_PROVIDER",
          model: "gpt-4o",
          config: {
            apiKey: "env.TEST_API_KEY"
          }
        }
      });

      const result = substituteEnvVarsInJsonString(jsonString);

      expect(result.lite.provider).toBe("openai");
      expect(result.lite.model).toBe("gpt-4");
      expect(result.work.provider).toBe("google");
      expect(result.think.config.apiKey).toBe("sk-test-123456");
    });
  });

  describe("Integration scenarios", () => {
    it("should handle --provider and --model with env vars", () => {
      process.env.MY_PROVIDER = "anthropic";
      process.env.MY_MODEL = "claude-3-opus";

      expect(substituteEnvVars("env.MY_PROVIDER")).toBe("anthropic");
      expect(substituteEnvVars("env.MY_MODEL")).toBe("claude-3-opus");
    });

    it("should handle --model-config JSON with env vars", () => {
      const modelConfigJson = '{"provider":"env.TEST_PROVIDER","model":"env.TEST_MODEL","config":{"apiKey":"env.TEST_API_KEY"}}';
      
      const result = substituteEnvVarsInJsonString(modelConfigJson);

      expect(result).toEqual({
        provider: "openai",
        model: "gpt-4",
        config: {
          apiKey: "sk-test-123456"
        }
      });
    });

    it("should handle --provider-config JSON with env vars", () => {
      const providerConfigJson = '{"openai":{"apiKey":"env.TEST_API_KEY","baseURL":"env.TEST_BASE_URL"},"timeout":5000}';
      
      const result = substituteEnvVarsInJsonString(providerConfigJson);

      expect(result).toEqual({
        openai: {
          apiKey: "sk-test-123456",
          baseURL: "https://api.example.com"
        },
        timeout: 5000
      });
    });
  });
});