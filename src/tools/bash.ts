import { tool, type ToolCallOptions } from "ai";
import { z } from "zod";
import { exec, spawn } from "child_process";
import { promisify } from "util";
import { createWriteStream, readFileSync, unlinkSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import type { SessionContext } from "../types";

const execAsync = promisify(exec);

let backgroundProcesses: Map<string, any> = new Map();

const outputSchema = z.object({
  stdout: z.string().optional().describe("The stdout of the command."),
  stderr: z.string().optional().describe("The stderr of the command."),
  exitCode: z.number().optional().describe("The exit code of the command."),
  bashId: z
    .string()
    .optional()
    .describe(
      "The process ID of the command when it is a backgrounded commands.",
    ),
  message: z
    .string()
    .optional()
    .describe("Message about the command execution."),
});

const inputSchema = z.object({
  command: z.string().describe("The command to execute"),
  timeout: z
    .number()
    .optional()
    .describe("Timeout in milliseconds (max 600000)"),
  description: z
    .string()
    .optional()
    .describe(
      `Description of what this command does in 5-10 words.

    Examples:
    Input: git status
    Output: Shows working tree status

    Input: npm install
    Output: Installs package dependencies

    Input: mkdir foo
    Output: Creates directory 'foo'`,
    ),
  run_in_background: z
    .boolean()
    .default(false)
    .optional()
    .describe(
      "Set to true to run this command in the background (default: false). Use BashOutput to read the output later for backgrounded commands.",
    ),
});

type OutputType = z.infer<typeof outputSchema>;
type InputType = z.infer<typeof inputSchema>;

export const Bash = (context: SessionContext) =>
  tool({
    description:
      "Executes a bash command with optional timeout and background execution",
    inputSchema: inputSchema,
    outputSchema: outputSchema,
    execute: async (
      {
        command,
        timeout = 120000,
        description,
        run_in_background = false,
      }: InputType,
      toolCallOptions: ToolCallOptions,
    ): Promise<OutputType> => {
      try {
        if (run_in_background) {
          const bashId = `bg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

          // Create temporary files for stdout and stderr
          const stdoutFile = join(tmpdir(), `${bashId}_stdout.log`);
          const stderrFile = join(tmpdir(), `${bashId}_stderr.log`);

          const stdoutStream = createWriteStream(stdoutFile);
          const stderrStream = createWriteStream(stderrFile);

          const childProcess = spawn("bash", ["-c", command], {
            stdio: ["ignore", "pipe", "pipe"],
          });

          // Pipe output to temp files instead of storing in memory
          childProcess.stdout?.pipe(stdoutStream);
          childProcess.stderr?.pipe(stderrStream);

          // Clean up temp files when the process exits naturally
          childProcess.on("exit", () => {
            stdoutStream.end();
            stderrStream.end();

            // Clean up temp files after a delay to ensure all data is written
            setTimeout(() => {
              try {
                unlinkSync(stdoutFile);
                unlinkSync(stderrFile);
              } catch (error) {
                // Ignore cleanup errors
              }
              backgroundProcesses.delete(bashId);
            }, 1000);
          });

          backgroundProcesses.set(bashId, {
            process: childProcess,
            stdoutFile,
            stderrFile,
            stdoutStream,
            stderrStream,
            command,
            started: new Date().toISOString(),
          });

          return {
            bashId,
            message: `Command started in background with bashID: ${command}`,
          };
        } else {
          const maxTimeout = Math.min(timeout, 600000);

          const { stdout, stderr } = await execAsync(command, {
            timeout: maxTimeout,
            maxBuffer: 1024 * 1024 * 10, // 10MB buffer
          });

          return {
            stdout: stdout || "",
            stderr: stderr || "",
            exitCode: 0,
          };
        }
      } catch (error: any) {
        if (run_in_background) {
          return {
            message: `Failed to start background command: ${error.message}`,
            exitCode: -1,
          };
        } else {
          return {
            stdout: error.stdout || "",
            stderr: error.stderr || error.message || "Command execution failed",
            exitCode: error.code,
          };
        }
      }
    },
  });

export const BashOutput = (context: SessionContext) =>
  tool({
    description:
      "Retrieves output from a running or completed background bash shell",
    inputSchema: z.object({
      description: z
        .string()
        .optional()
        .describe("Description of the goal for this tool call in a few words"),
      bash_id: z
        .string()
        .describe("The ID of the background shell to retrieve output from"),
      filter: z
        .string()
        .optional()
        .describe(
          "Optional regular expression to filter the output lines. Only lines matching this regex will be included in the result. Any lines that do not match will no longer be available to read.",
        ),
    }),
    execute: async ({ bash_id, filter }) => {
      const processInfo = backgroundProcesses.get(bash_id);

      if (!processInfo) {
        return {
          error: `Background process with ID ${bash_id} not found`,
          success: false,
        };
      }

      try {
        // Read output from temp files
        let stdout = "";
        let stderr = "";

        try {
          stdout = readFileSync(processInfo.stdoutFile, "utf8");
        } catch (error) {
          // File might not exist yet or be empty
          stdout = "";
        }

        try {
          stderr = readFileSync(processInfo.stderrFile, "utf8");
        } catch (error) {
          // File might not exist yet or be empty
          stderr = "";
        }

        if (filter) {
          const regex = new RegExp(filter);
          stdout = stdout
            .split("\n")
            .filter((line: string) => regex.test(line))
            .join("\n");
          stderr = stderr
            .split("\n")
            .filter((line: string) => regex.test(line))
            .join("\n");
        }

        const isRunning =
          !processInfo.process.killed && processInfo.process.exitCode === null;

        return {
          stdout,
          stderr,
          isRunning,
          exitCode: processInfo.process.exitCode,
          started: processInfo.started,
          command: processInfo.command,
          success: true,
        };
      } catch (error: any) {
        return {
          error: `Failed to read process output: ${error.message}`,
          success: false,
        };
      }
    },
  });

export const KillBash = (context: SessionContext) =>
  tool({
    description: "Kills a running background bash shell by its ID",
    inputSchema: z.object({
      shell_id: z.string().describe("The ID of the background shell to kill"),
    }),
    execute: async ({ shell_id }) => {
      const processInfo = backgroundProcesses.get(shell_id);

      if (!processInfo) {
        return {
          error: `Background process with ID ${shell_id} not found`,
          success: false,
        };
      }

      try {
        processInfo.process.kill("SIGTERM");

        // Give it a moment to terminate gracefully, then force kill if needed
        setTimeout(() => {
          if (!processInfo.process.killed) {
            processInfo.process.kill("SIGKILL");
          }
        }, 5000);

        // Close streams and clean up temp files
        try {
          processInfo.stdoutStream?.end();
          processInfo.stderrStream?.end();
          unlinkSync(processInfo.stdoutFile);
          unlinkSync(processInfo.stderrFile);
        } catch (error) {
          // Ignore cleanup errors
        }

        backgroundProcesses.delete(shell_id);

        return {
          message: `Background process ${shell_id} terminated`,
          success: true,
        };
      } catch (error: any) {
        return {
          error: `Failed to kill process ${shell_id}: ${error.message}`,
          success: false,
        };
      }
    },
  });
