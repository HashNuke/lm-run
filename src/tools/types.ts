/**
 * Tool system types and interfaces for llm-run
 * Based on Gemini CLI tool architecture
 */

import { z } from 'zod';

export interface ToolResult {
  /**
   * A short, one-line summary of the tool's action and result.
   */
  summary?: string;
  
  /**
   * Content meant to be included in LLM history.
   */
  llmContent: string;
  
  /**
   * User-friendly display content (markdown supported).
   */
  returnDisplay: string;
  
  /**
   * If present, the tool call is considered a failure.
   */
  error?: {
    message: string;
    type?: ToolErrorType;
  };
}

export enum ToolErrorType {
  INVALID_TOOL_PARAMS = 'INVALID_TOOL_PARAMS',
  FILE_NOT_FOUND = 'FILE_NOT_FOUND',
  FILE_TOO_LARGE = 'FILE_TOO_LARGE',
  READ_CONTENT_FAILURE = 'READ_CONTENT_FAILURE',
  WRITE_CONTENT_FAILURE = 'WRITE_CONTENT_FAILURE',
  EXECUTION_FAILED = 'EXECUTION_FAILED',
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  TIMEOUT = 'TIMEOUT',
}

export interface ToolInvocation<TParams extends object, TResult extends ToolResult> {
  /**
   * The validated parameters for this specific invocation.
   */
  params: TParams;
  
  /**
   * Gets a pre-execution description of the tool operation.
   */
  getDescription(): string;
  
  /**
   * Determines what file system paths the tool will affect.
   */
  toolLocations(): ToolLocation[];
  
  /**
   * Determines if the tool should prompt for confirmation before execution.
   */
  shouldConfirmExecute(abortSignal: AbortSignal): Promise<ToolCallConfirmationDetails | false>;
  
  /**
   * Executes the tool with the validated parameters.
   */
  execute(signal: AbortSignal, updateOutput?: (output: string) => void): Promise<TResult>;
}

export abstract class BaseToolInvocation<TParams extends object, TResult extends ToolResult>
  implements ToolInvocation<TParams, TResult> {
  
  constructor(readonly params: TParams) {}
  
  abstract getDescription(): string;
  
  toolLocations(): ToolLocation[] {
    return [];
  }
  
  shouldConfirmExecute(_abortSignal: AbortSignal): Promise<ToolCallConfirmationDetails | false> {
    return Promise.resolve(false);
  }
  
  abstract execute(signal: AbortSignal, updateOutput?: (output: string) => void): Promise<TResult>;
}

export interface ToolBuilder<TParams extends object, TResult extends ToolResult> {
  /**
   * The internal name of the tool (used for API calls).
   */
  name: string;
  
  /**
   * The user-friendly display name of the tool.
   */
  displayName: string;
  
  /**
   * Description of what the tool does.
   */
  description: string;
  
  /**
   * The kind of tool for categorization and permissions.
   */
  kind: ToolKind;
  
  /**
   * JSON Schema for tool parameters.
   */
  schema: ToolSchema;
  
  /**
   * Whether the tool's output should be rendered as markdown.
   */
  isOutputMarkdown: boolean;
  
  /**
   * Whether the tool supports live (streaming) output.
   */
  canUpdateOutput: boolean;
  
  /**
   * Validates raw parameters and builds a ready-to-execute invocation.
   */
  build(params: TParams): ToolInvocation<TParams, TResult>;
}

export abstract class BaseTool<TParams extends object, TResult extends ToolResult> 
  implements ToolBuilder<TParams, TResult> {
  
  constructor(
    readonly name: string,
    readonly displayName: string,
    readonly description: string,
    readonly kind: ToolKind,
    readonly schema: ToolSchema,
    readonly isOutputMarkdown: boolean = true,
    readonly canUpdateOutput: boolean = false,
  ) {}
  
  /**
   * Validates the raw tool parameters.
   */
  validateToolParams(_params: TParams): string | null {
    return null;
  }
  
  build(params: TParams): ToolInvocation<TParams, TResult> {
    return this.createInvocation(params);
  }
  
  /**
   * A convenience method that builds and executes the tool in one step.
   */
  async buildAndExecute(
    params: TParams,
    signal: AbortSignal,
    updateOutput?: (output: string) => void,
  ): Promise<TResult> {
    const invocation = this.build(params);
    return invocation.execute(signal, updateOutput);
  }
  
  /**
   * Validates, builds and executes - never throws.
   */
  async validateBuildAndExecute(params: TParams, abortSignal: AbortSignal): Promise<ToolResult> {
    try {
      const invocation = this.createInvocation(params);
      return await invocation.execute(abortSignal);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        llmContent: `Error: Tool call execution failed. Reason: ${errorMessage}`,
        returnDisplay: errorMessage,
        error: {
          message: errorMessage,
          type: ToolErrorType.EXECUTION_FAILED,
        },
      };
    }
  }
  
  protected validateToolParamValues(params: TParams): string | null {
    const validationError = this.validateToolParams(params);
    if (validationError) {
      return validationError;
    }
    
    // Basic JSON schema validation would go here
    // For now, we'll implement basic validation in each tool
    return null;
  }
  
  protected createInvocation(params: TParams): ToolInvocation<TParams, TResult> {
    const validationError = this.validateToolParamValues(params);
    if (validationError) {
      throw new Error(validationError);
    }
    return this.buildInvocation(params);
  }
  
  protected abstract buildInvocation(params: TParams): ToolInvocation<TParams, TResult>;
}

export enum ToolKind {
  Read = 'read',
  Edit = 'edit',
  Delete = 'delete',
  Move = 'move',
  Search = 'search',
  Execute = 'execute',
  Think = 'think',
  Fetch = 'fetch',
  Other = 'other',
}

export interface ToolLocation {
  path: string;
  line?: number;
}

export type ToolSchema = z.ZodObject<any>;

export interface ToolCallConfirmationDetails {
  type: 'edit' | 'exec' | 'info';
  title: string;
  onConfirm: (outcome: ToolConfirmationOutcome) => Promise<void>;
  [key: string]: any;
}

export enum ToolConfirmationOutcome {
  ProceedOnce = 'proceed_once',
  ProceedAlways = 'proceed_always',
  Cancel = 'cancel',
}

export type AnyTool = ToolBuilder<object, ToolResult>;
export type AnyToolInvocation = ToolInvocation<object, ToolResult>;