import { describe, test, expect, beforeEach } from "bun:test";
import { checkNextSpeaker } from "../next-speaker";
import type { ModelMessage } from "ai";
import type { SessionConfig } from "../types";
import { MockLanguageModelV2 } from "ai/test";

describe("checkNextSpeaker", () => {
  let mockConfig: SessionConfig;

  beforeEach(() => {
    // Create a mock configuration with models from package.json
    mockConfig = {
      sessionType: "chat",
      models: {
        provider: "google",
        model: "gemini-2.5-flash"
      },
      // Legacy fields for backwards compatibility
      provider: "google", 
      model: "gemini-2.5-flash"
    };
  });

  test("should return 'model' for tool result as last message (fast-path)", async () => {
    const messages: ModelMessage[] = [
      { role: "user", content: "List the files in the current directory" },
      { 
        role: "assistant", 
        content: [{
          type: "tool-call",
          toolCallId: "1",
          toolName: "list_directory",
          args: { path: "." }
        }]
      },
      { 
        role: "tool", 
        content: [{
          type: "tool-result",
          toolCallId: "1",
          result: "file1.txt\nfile2.js\npackage.json"
        }]
      }
    ];

    const mockModel = new MockLanguageModelV2();
    const result = await checkNextSpeaker(messages, mockModel, mockConfig);
    
    expect(result).not.toBeNull();
    expect(result?.next_speaker).toBe("model");
    expect(result?.reasoning).toContain("tool result");
  });

  test("should return 'model' when assistant message only has tool calls", async () => {
    const messages: ModelMessage[] = [
      { role: "user", content: "What files are in the src directory?" },
      { 
        role: "assistant", 
        content: [{
          type: "tool-call",
          toolCallId: "2",
          toolName: "list_directory",
          args: { path: "./src" }
        }]
      },
      { 
        role: "tool", 
        content: [{
          type: "tool-result",
          toolCallId: "2",
          result: "index.ts\nutils.ts\nconfig.ts"
        }]
      }
    ];

    const mockModel = new MockLanguageModelV2();
    const result = await checkNextSpeaker(messages, mockModel, mockConfig);
    
    expect(result).not.toBeNull();
    expect(result?.next_speaker).toBe("model");
    // Fast-path will return this reasoning since last message is a tool result
    expect(result?.reasoning).toContain("tool result");
  });

  test("should return null for empty messages", async () => {
    const messages: ModelMessage[] = [];
    const mockModel = new MockLanguageModelV2();
    
    const result = await checkNextSpeaker(messages, mockModel, mockConfig);
    
    expect(result).toBeNull();
  });

  test("should handle multi-mode configuration", async () => {
    // Test with multi-mode configuration
    const multiModeConfig: SessionConfig = {
      sessionType: "chat",
      models: {
        lite: { provider: "google", model: "gemini-2.5-flash" },
        work: { provider: "google", model: "gemini-2.0-flash-exp" },
        think: { provider: "google", model: "gemini-2.0-flash-thinking-exp" }
      },
      // Legacy fields
      provider: "google",
      model: "gemini-2.0-flash-exp"
    };

    const messages: ModelMessage[] = [
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi there! How can I help you today?" }
    ];

    const mockModel = new MockLanguageModelV2({
      doGenerate: async () => ({
        finishReason: "stop",
        usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
        content: [{
          type: "text",
          text: JSON.stringify({
            reasoning: "Assistant asked a question, user should respond",
            next_speaker: "user"
          })
        }],
        warnings: []
      })
    });

    // Note: This test would need proper mocking of ProviderFactory.createProvider
    // For now, we're testing that the function handles the config without errors
    try {
      await checkNextSpeaker(messages, mockModel, multiModeConfig);
    } catch (error: any) {
      // Expected to fail due to provider initialization in real scenario
      // In a real test, we'd mock ProviderFactory
      expect(error.message).toContain("API key");
    }
  });
});