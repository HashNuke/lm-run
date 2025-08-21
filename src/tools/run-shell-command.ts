/**
 * Run shell command tool implementation for llm-run
 * Based on Gemini CLI run_shell_command tool
 */

import { spawn } from 'child_process';
import path from 'path';
import { BaseTool, BaseToolInvocation, ToolResult, ToolKind, ToolErrorType, ToolCallConfirmationDetails, ToolConfirmationOutcome } from './types.js';

export interface RunShellCommandToolParams {
  /**
   * The command to execute
   */
  command: string;

  /**
   * Optional description of what the command does
   */
  description?: string;

  /**
   * Optional directory to run the command in (relative to cwd)
   */
  directory?: string;
}

class RunShellCommandToolInvocation extends BaseToolInvocation<RunShellCommandToolParams, ToolResult> {
  private allowedCommands = new Set<string>();

  constructor(params: RunShellCommandToolParams) {
    super(params);
  }

  getDescription(): string {
    let description = `${this.params.command}`;
    
    if (this.params.directory) {
      description += ` [in ${this.params.directory}]`;
    }
    
    if (this.params.description) {
      description += ` (${this.params.description.replace(/\n/g, ' ')})`;
    }
    
    return description;
  }

  override async shouldConfirmExecute(_abortSignal: AbortSignal): Promise<ToolCallConfirmationDetails | false> {
    const rootCommand = this.extractRootCommand(this.params.command);
    
    if (this.allowedCommands.has(rootCommand)) {
      return false; // Already approved
    }

    // For potentially dangerous commands, always ask for confirmation
    const dangerousCommands = ['rm', 'del', 'format', 'fdisk', 'mkfs', 'dd', 'shutdown', 'reboot'];
    const isDangerous = dangerousCommands.some(cmd => rootCommand.toLowerCase().includes(cmd));

    return {
      type: 'exec' as const,
      title: isDangerous ? 'Confirm Dangerous Command' : 'Confirm Shell Command',
      command: this.params.command,
      rootCommand,
      onConfirm: async (outcome: ToolConfirmationOutcome) => {
        if (outcome === ToolConfirmationOutcome.ProceedAlways) {
          this.allowedCommands.add(rootCommand);
        }
      },
    };
  }

  async execute(signal: AbortSignal, updateOutput?: (output: string) => void): Promise<ToolResult> {
    if (signal.aborted) {
      return {
        llmContent: 'Command was cancelled by user before it could start.',
        returnDisplay: 'Command cancelled by user.',
      };
    }

    return new Promise((resolve) => {
      const cwd = this.params.directory 
        ? path.resolve(process.cwd(), this.params.directory)
        : process.cwd();

      // Determine shell and command format based on platform
      const isWindows = process.platform === 'win32';
      const shell = isWindows ? 'cmd.exe' : '/bin/bash';
      const shellArgs = isWindows ? ['/c'] : ['-c'];

      const child = spawn(shell, [...shellArgs, this.params.command], {
        cwd,
        stdio: 'pipe',
        shell: false, // We're explicitly using shell above
      });

      let stdout = '';
      let stderr = '';
      let isCompleted = false;

      // Handle abort signal
      const abortHandler = () => {
        if (!isCompleted) {
          child.kill('SIGTERM');
          setTimeout(() => {
            if (!isCompleted) {
              child.kill('SIGKILL');
            }
          }, 5000);
        }
      };

      if (signal.aborted) {
        abortHandler();
      } else {
        signal.addEventListener('abort', abortHandler);
      }

      // Collect stdout
      child.stdout?.on('data', (data) => {
        const chunk = data.toString();
        stdout += chunk;
        
        if (updateOutput) {
          updateOutput(stdout);
        }
      });

      // Collect stderr
      child.stderr?.on('data', (data) => {
        const chunk = data.toString();
        stderr += chunk;
        
        if (updateOutput) {
          updateOutput(stdout + (stderr ? `\nSTDERR:\n${stderr}` : ''));
        }
      });

      child.on('error', (error) => {
        isCompleted = true;
        signal.removeEventListener('abort', abortHandler);
        
        resolve({
          llmContent: `Command failed to start: ${error.message}`,
          returnDisplay: `Error: ${error.message}`,
          error: {
            message: error.message,
            type: ToolErrorType.EXECUTION_FAILED,
          },
        });
      });

      child.on('close', (exitCode, signalName) => {
        isCompleted = true;
        signal.removeEventListener('abort', abortHandler);

        const wasAborted = signal.aborted || signalName === 'SIGTERM' || signalName === 'SIGKILL';
        
        let llmContent = '';
        let returnDisplay = '';

        if (wasAborted) {
          llmContent = 'Command was cancelled by user before it could complete.';
          if (stdout.trim()) {
            llmContent += ` Below is the output before it was cancelled:\n${stdout}`;
          } else {
            llmContent += ' There was no output before it was cancelled.';
          }
          returnDisplay = 'Command cancelled by user.';
        } else {
          // Format detailed output for LLM
          llmContent = [
            `Command: ${this.params.command}`,
            `Directory: ${this.params.directory || '(current)'}`,
            `Exit Code: ${exitCode ?? '(none)'}`,
            `Signal: ${signalName ?? '(none)'}`,
            `Stdout: ${stdout || '(empty)'}`,
            `Stderr: ${stderr || '(empty)'}`,
          ].join('\n');

          // Format user-friendly display
          if (stdout.trim()) {
            returnDisplay = stdout;
          } else if (stderr.trim()) {
            returnDisplay = `Error: ${stderr}`;
          } else if (exitCode !== 0) {
            returnDisplay = `Command exited with code: ${exitCode}`;
          } else {
            returnDisplay = 'Command completed successfully (no output)';
          }
        }

        const fileName = this.params.directory ? path.basename(this.params.directory) : 'current';
        const summary = wasAborted 
          ? `Command cancelled in ${fileName}`
          : `Command completed in ${fileName} (exit code: ${exitCode})`;

        resolve({
          summary,
          llmContent,
          returnDisplay,
          ...(exitCode !== 0 && !wasAborted && {
            error: {
              message: `Command exited with non-zero code: ${exitCode}`,
              type: ToolErrorType.EXECUTION_FAILED,
            },
          }),
        });
      });
    });
  }

  private extractRootCommand(command: string): string {
    // Extract the first command from the command string
    const trimmed = command.trim();
    const firstSpace = trimmed.indexOf(' ');
    const rootCmd = firstSpace === -1 ? trimmed : trimmed.substring(0, firstSpace);
    
    // Handle common command prefixes
    if (rootCmd.startsWith('sudo')) {
      const remaining = trimmed.substring(4).trim();
      const nextSpace = remaining.indexOf(' ');
      return nextSpace === -1 ? remaining : remaining.substring(0, nextSpace);
    }
    
    return rootCmd;
  }
}

export class RunShellCommandTool extends BaseTool<RunShellCommandToolParams, ToolResult> {
  static readonly Name = 'run_shell_command';

  constructor() {
    super(
      RunShellCommandTool.Name,
      'Shell',
      process.platform === 'win32'
        ? `Executes a given shell command as 'cmd.exe /c <command>'. Command can start background processes using 'start /b'.`
        : `Executes a given shell command as 'bash -c <command>'. Command can start background processes using '&'. Command is executed as a subprocess.`,
      ToolKind.Execute,
      {
        type: 'object',
        properties: {
          command: {
            type: 'string',
            description: process.platform === 'win32'
              ? "Exact command to execute as 'cmd.exe /c <command>'"
              : "Exact bash command to execute as 'bash -c <command>'",
          },
          description: {
            type: 'string',
            description: 'Brief description of the command for the user. Be specific and concise. Ideally a single sentence. Can be up to 3 sentences for clarity. No line breaks.',
          },
          directory: {
            type: 'string',
            description: '(OPTIONAL) Directory to run the command in, if not the current directory. Must be relative to the current directory and must already exist.',
          },
        },
        required: ['command'],
      },
      false, // output is not markdown
      true,  // output can be updated
    );
  }

  protected override validateToolParams(params: RunShellCommandToolParams): string | null {
    if (!params.command || !params.command.trim()) {
      return 'Command cannot be empty.';
    }

    // Basic security checks
    const command = params.command.toLowerCase();
    const bannedPatterns = [
      'rm -rf /',
      'format c:',
      'del /s /q c:\\',
      ':(){ :|:& };:', // Fork bomb
    ];

    for (const pattern of bannedPatterns) {
      if (command.includes(pattern)) {
        return `Command contains potentially dangerous pattern: ${pattern}`;
      }
    }

    if (params.directory) {
      if (path.isAbsolute(params.directory)) {
        return 'Directory cannot be absolute. Please use relative paths only.';
      }
      
      // Check for directory traversal attempts
      if (params.directory.includes('..')) {
        return 'Directory cannot contain ".." (parent directory references).';
      }
    }

    return null;
  }

  protected buildInvocation(params: RunShellCommandToolParams): RunShellCommandToolInvocation {
    return new RunShellCommandToolInvocation(params);
  }
}