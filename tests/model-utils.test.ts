import { describe, test, expect } from "bun:test";
import {
  createModelsConfig,
  getModelForMode,
  describeModelsConfig,
  formatModelString,
  parseModelString
} from "../src/model-utils";

describe("model-utils", () => {
  describe("createModelsConfig", () => {
    test("should create multi-mode config with same model", () => {
      const config = createModelsConfig("google", "gemini-2.5-flash");

      expect(config).toEqual({
        lite: { provider: "google", model: "gemini-2.5-flash" },
        work: { provider: "google", model: "gemini-2.5-flash" },
        think: { provider: "google", model: "gemini-2.5-flash" }
      });
    });
  });

  describe("getModelForMode", () => {
    test("should return the same model for all modes with single config", () => {
      const config = createModelsConfig("google", "gemini-2.5-flash");

      expect(getModelForMode(config, "lite")).toEqual({
        provider: "google",
        model: "gemini-2.5-flash"
      });
      expect(getModelForMode(config, "work")).toEqual({
        provider: "google",
        model: "gemini-2.5-flash"
      });
      expect(getModelForMode(config, "think")).toEqual({
        provider: "google",
        model: "gemini-2.5-flash"
      });
    });

    test("should return mode-specific models with multi-mode config", () => {
      const config = {
        lite: { provider: "groq", model: "openai/gpt-oss-20b" },
        work: { provider: "google", model: "gemini-2.5-flash" },
        think: { provider: "google", model: "gemini-2.0-flash-thinking-exp" }
      };

      expect(getModelForMode(config, "lite")).toEqual({
        provider: "groq",
        model: "openai/gpt-oss-20b"
      });
      expect(getModelForMode(config, "work")).toEqual({
        provider: "google",
        model: "gemini-2.5-flash"
      });
      expect(getModelForMode(config, "think")).toEqual({
        provider: "google",
        model: "gemini-2.0-flash-thinking-exp"
      });
    });

    test("should default to 'work' mode when no mode specified", () => {
      const config = {
        lite: { provider: "groq", model: "openai/gpt-oss-20b" },
        work: { provider: "google", model: "gemini-2.5-flash" },
        think: { provider: "google", model: "gemini-2.0-flash-thinking-exp" }
      };

      expect(getModelForMode(config)).toEqual({
        provider: "google",
        model: "gemini-2.5-flash"
      });
    });
  });

  describe("describeModelsConfig", () => {
    test("should describe single model config", () => {
      const config = createModelsConfig("google", "gemini-2.5-flash");
      const description = describeModelsConfig(config);

      expect(description).toBe("Single: google:gemini-2.5-flash");
    });

    test("should describe multi-mode config", () => {
      const config = {
        lite: { provider: "groq", model: "openai/gpt-oss-20b" },
        work: { provider: "google", model: "gemini-2.5-flash" },
        think: { provider: "google", model: "gemini-2.0-flash-thinking-exp" }
      };
      const description = describeModelsConfig(config);

      expect(description).toBe(
        "Models: groq/openai/gpt-oss-20b, " +
        "google/gemini-2.5-flash, " +
        "google/gemini-2.0-flash-thinking-exp"
      );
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
});
