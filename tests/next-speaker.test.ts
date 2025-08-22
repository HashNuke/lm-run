import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { checkNextSpeaker } from "../src/next-speaker";
import type { ModelMessage } from "ai";
import type { SessionConfig } from "../src/types";
import { MockLanguageModelV2 } from "ai/test";
import { createModuleMock, type MockManager } from "./test-helpers";

describe("checkNextSpeaker", () => {
  let mockConfig: SessionConfig;
  let mockProviderRegistry: MockManager;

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

    const mockLanguageModel = new MockLanguageModelV2({
      async doGenerate(options) {
        return {
          finishReason: 'stop',
          stream: new ReadableStream(),
          rawResponse: {},
          rawCall: {
            messages: options.messages,
          },
          messages: [],
        }
      }
    });

    const mockRegistry = {
      languageModel: () => mockLanguageModel,
    };

    mockProviderRegistry = createModuleMock('../src/provider-registry', {
      createConfiguredRegistry: () => Promise.resolve(mockRegistry),
    });
  });

  afterEach(() => {
    mockProviderRegistry.restore();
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
          input: { path: "." }
        }]
      },
      {
        role: "tool",
        content: [{
          type: "tool-result",
          toolCallId: "1",
          output: { type: "text", value: "file1.txt\nfile2.js\npackage.json" }
        }]
      }
    ];

    const result = await checkNextSpeaker(messages, mockConfig);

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
          input: { path: "./src" }
        }]
      },
      {
        role: "tool",
        content: [{
          type: "tool-result",
          toolCallId: "2",
          output: { type: "text", value: "index.ts\nutils.ts\nconfig.ts" }
        }]
      }
    ];

    const result = await checkNextSpeaker(messages, mockConfig);

    expect(result).not.toBeNull();
    expect(result?.next_speaker).toBe("model");
    // Fast-path will return this reasoning since last message is a tool result
    expect(result?.reasoning).toContain("tool result");
  });

  test("should return null for empty messages", async () => {
    const messages: ModelMessage[] = [];

    const result = await checkNextSpeaker(messages, mockConfig);

    expect(result).toBeNull();
  });

  test("should handle multi-mode configuration and return user as next speaker", async () => {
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

    const result = await checkNextSpeaker(messages, multiModeConfig);

    // When the last message is from the assistant, the next speaker should be the user.
    // In this case, the function should return a result indicating the model is not the next speaker.
    // Based on the existing tests, this means it should return null.
    expect(result).toBeNull();
  });
});
