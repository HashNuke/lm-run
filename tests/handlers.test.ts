import { describe, test, expect, beforeEach, afterEach, mock } from "bun:test";
import { NullInputHandler, StreamInputHandler, UserInputHandler } from "../lib/handlers/input";
import { StdOutHandler, StreamOutputHandler, UserOutputHandler } from "../lib/handlers/output";
import { SessionFactory } from "../lib/session";

describe("Input Handlers", () => {
  describe("NullInputHandler", () => {
    test("should return null immediately", async () => {
      const handler = new NullInputHandler();
      const result = await handler.readInput();
      expect(result).toBeNull();
    });

    test("should handle close gracefully", () => {
      const handler = new NullInputHandler();
      // Should not throw
      handler.close();
    });
  });

  describe("StreamInputHandler", () => {
    let originalStdin: typeof process.stdin;
    let mockStdin: any;

    beforeEach(() => {
      originalStdin = process.stdin;
      mockStdin = {
        setEncoding: mock(() => {}),
        on: mock((event: string, callback: Function) => {
          if (event === 'data') {
            // Simulate JSON input
            setTimeout(() => callback('{"prompt": "test message"}\n'), 0);
          }
        }),
        once: mock((event: string, callback: Function) => {}),
        removeListener: mock(() => {})
      };
      (process as any).stdin = mockStdin;
    });

    afterEach(() => {
      (process as any).stdin = originalStdin;
    });

    test("should parse JSON from stdin", async () => {
      const handler = new StreamInputHandler();
      const result = await handler.readInput();
      expect(result).toBe("test message");
    });

    test("should handle JSON with different field names", async () => {
      mockStdin.on = mock((event: string, callback: Function) => {
        if (event === 'data') {
          setTimeout(() => callback('{"message": "test content"}\n'), 0);
        }
      });
      
      const handler = new StreamInputHandler();
      const result = await handler.readInput();
      expect(result).toBe("test content");
    });

    test("should return null on stdin end", async () => {
      mockStdin.on = mock(() => {});
      mockStdin.once = mock((event: string, callback: Function) => {
        if (event === 'end') {
          setTimeout(() => callback(), 0);
        }
      });
      
      const handler = new StreamInputHandler();
      const result = await handler.readInput();
      expect(result).toBeNull();
    });
  });
});

describe("Output Handlers", () => {
  let originalConsoleLog: typeof console.log;
  let originalStdoutWrite: typeof process.stdout.write;
  let consoleOutput: string[];
  let stdoutOutput: string[];

  beforeEach(() => {
    originalConsoleLog = console.log;
    originalStdoutWrite = process.stdout.write;
    consoleOutput = [];
    stdoutOutput = [];
    
    console.log = mock((...args: any[]) => {
      consoleOutput.push(args.join(' '));
    });
    
    process.stdout.write = mock((data: string) => {
      stdoutOutput.push(data);
    });
  });

  afterEach(() => {
    console.log = originalConsoleLog;
    process.stdout.write = originalStdoutWrite;
  });

  describe("StdOutHandler", () => {
    test("should output string messages directly", () => {
      const handler = new StdOutHandler();
      handler.publishOutput("Hello, world!");
      expect(consoleOutput).toContain("Hello, world!");
    });

    test("should extract text field from objects", () => {
      const handler = new StdOutHandler();
      handler.publishOutput({ text: "Test message" });
      expect(consoleOutput).toContain("Test message");
    });

    test("should extract content field from objects", () => {
      const handler = new StdOutHandler();
      handler.publishOutput({ content: "Content message" });
      expect(consoleOutput).toContain("Content message");
    });

    test("should pretty print complex objects", () => {
      const handler = new StdOutHandler();
      const complexObj = { foo: "bar", nested: { value: 123 } };
      handler.publishOutput(complexObj);
      expect(consoleOutput[0]).toContain('"foo": "bar"');
      expect(consoleOutput[0]).toContain('"value": 123');
    });
  });

  describe("UserOutputHandler", () => {
    test("should format string messages with newline", () => {
      const handler = new UserOutputHandler();
      handler.publishOutput("User message");
      expect(consoleOutput[0]).toBe("\nUser message");
    });

    test("should handle object messages", () => {
      const handler = new UserOutputHandler();
      handler.publishOutput({ text: "Object message" });
      expect(consoleOutput[0]).toBe("\nObject message");
    });
  });

  describe("StreamOutputHandler", () => {
    test("should output JSON lines", () => {
      const handler = new StreamOutputHandler();
      handler.publishOutput("Test message");
      
      const output = JSON.parse(stdoutOutput[0].replace('\n', ''));
      expect(output.type).toBe("response");
      expect(output.message).toBe("Test message");
      expect(output.timestamp).toBeDefined();
    });

    test("should send end marker on close", () => {
      const handler = new StreamOutputHandler();
      handler.close();
      
      const output = JSON.parse(stdoutOutput[0].replace('\n', ''));
      expect(output.type).toBe("end");
      expect(output.timestamp).toBeDefined();
    });

    test("should handle complex objects", () => {
      const handler = new StreamOutputHandler();
      const complexMessage = { text: "Hello", data: [1, 2, 3] };
      handler.publishOutput(complexMessage);
      
      const output = JSON.parse(stdoutOutput[0].replace('\n', ''));
      expect(output.message).toEqual(complexMessage);
    });
  });
});

describe("SessionFactory", () => {
  test("should create chat session handlers", () => {
    const { inputHandler, outputHandler } = SessionFactory.createSession('chat');
    expect(inputHandler).toBeInstanceOf(UserInputHandler);
    expect(outputHandler).toBeInstanceOf(UserOutputHandler);
  });

  test("should create run session handlers", () => {
    const { inputHandler, outputHandler } = SessionFactory.createSession('run');
    expect(inputHandler).toBeInstanceOf(NullInputHandler);
    expect(outputHandler).toBeInstanceOf(StdOutHandler);
  });

  test("should create stream session handlers", () => {
    const { inputHandler, outputHandler } = SessionFactory.createSession('stream');
    expect(inputHandler).toBeInstanceOf(StreamInputHandler);
    expect(outputHandler).toBeInstanceOf(StreamOutputHandler);
  });

  test("should throw error for unknown session type", () => {
    expect(() => {
      SessionFactory.createSession('unknown' as any);
    }).toThrow("Unknown session type: unknown");
  });
});