import { describe, test, expect } from "bun:test";
import { 
  createModelsConfig, 
  getModelForMode, 
  isMultiModeConfig, 
  describeModelsConfig 
} from "../model-utils";

describe("model-utils", () => {
  describe("createModelsConfig", () => {
    test("should create single model config", () => {
      const config = createModelsConfig("google", "gemini-2.5-flash");
      
      expect(config).toEqual({
        provider: "google",
        model: "gemini-2.5-flash"
      });
      expect(isMultiModeConfig(config)).toBe(false);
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
      
      expect(description).toBe("Single: google/gemini-2.5-flash");
    });

    test("should describe multi-mode config", () => {
      const config = {
        lite: { provider: "groq", model: "openai/gpt-oss-20b" },
        work: { provider: "google", model: "gemini-2.5-flash" },
        think: { provider: "google", model: "gemini-2.0-flash-thinking-exp" }
      };
      const description = describeModelsConfig(config);
      
      expect(description).toBe(
        "Multi-mode: lite=groq/openai/gpt-oss-20b, " +
        "work=google/gemini-2.5-flash, " +
        "think=google/gemini-2.0-flash-thinking-exp"
      );
    });
  });
});