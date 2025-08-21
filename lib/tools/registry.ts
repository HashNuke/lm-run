/**
 * Tool registry for managing available tools in llm-run
 */

import { tool } from 'ai';
import { z } from 'zod';
import { AnyTool, ToolKind } from './types.js';

export class ToolRegistry {
  private tools = new Map<string, AnyTool>();
  private allowedTools = new Set<string>();
  private deniedTools = new Set<string>();
  private yoloMode = false;

  /**
   * Register a tool in the registry
   */
  register(tool: AnyTool): void {
    this.tools.set(tool.name, tool);
  }

  /**
   * Get a tool by name
   */
  getTool(name: string): AnyTool | undefined {
    return this.tools.get(name);
  }

  /**
   * Get all registered tools
   */
  getAllTools(): AnyTool[] {
    return Array.from(this.tools.values());
  }

  /**
   * Get tools by kind
   */
  getToolsByKind(kind: ToolKind): AnyTool[] {
    return this.getAllTools().filter(tool => tool.kind === kind);
  }

  /**
   * Check if a tool is allowed to execute
   */
  isToolAllowed(toolName: string): boolean {
    if (this.yoloMode) {
      return true;
    }
    
    if (this.deniedTools.has(toolName)) {
      return false;
    }
    
    return this.allowedTools.has(toolName);
  }

  /**
   * Allow a tool to execute
   */
  allowTool(toolName: string): void {
    this.allowedTools.add(toolName);
    this.deniedTools.delete(toolName);
  }

  /**
   * Deny a tool from executing
   */
  denyTool(toolName: string): void {
    this.deniedTools.add(toolName);
    this.allowedTools.delete(toolName);
  }

  /**
   * Enable or disable yolo mode (allow all tools)
   */
  setYoloMode(enabled: boolean): void {
    this.yoloMode = enabled;
  }

  /**
   * Check if yolo mode is enabled
   */
  isYoloMode(): boolean {
    return this.yoloMode;
  }

  /**
   * Get tool schemas for LLM function calling
   */
  getToolSchemas(): Array<{
    name: string;
    description: string;
    parameters: any;
  }> {
    return this.getAllTools().map(tool => ({
      name: tool.name,
      description: tool.description,
      parameters: tool.schema,
    }));
  }

  /**
   * Execute a tool by name with parameters
   */
  async executeTool(
    toolName: string, 
    params: any, 
    signal: AbortSignal = new AbortController().signal
  ) {
    const tool = this.getTool(toolName);
    
    if (!tool) {
      throw new Error(`Tool '${toolName}' not found`);
    }
    
    if (!this.isToolAllowed(toolName)) {
      throw new Error(`Tool '${toolName}' is not allowed to execute`);
    }
    
    return await tool.validateBuildAndExecute(params, signal);
  }

  /**
   * Get tool schemas formatted for AI SDK using the tool() helper function
   */
  getAISDKToolSchemas(): Record<string, any> {
    const result: Record<string, any> = {};
    
    this.getAllTools().forEach(toolDef => {
      if (this.isToolAllowed(toolDef.name)) {
        // Convert schema to Zod if it's not already
        const zodSchema = this.ensureZodSchema(toolDef.schema);
        
        result[toolDef.name] = tool({
          description: toolDef.description,
          inputSchema: zodSchema,
          execute: async (params: any) => {
            console.log(`\n🔧 Tool Call: ${toolDef.name}`);
            console.log('📥 Input:', JSON.stringify(params, null, 2));
            
            const result = await this.executeTool(toolDef.name, params);
            
            console.log('📤 Output:', JSON.stringify({
              summary: result.summary,
              llmContent: typeof result.llmContent === 'string' 
                ? result.llmContent.substring(0, 200) + (result.llmContent.length > 200 ? '...' : '')
                : result.llmContent,
              error: result.error
            }, null, 2));
            console.log('✅ Tool completed\n');
            
            return result.llmContent;
          }
        });
      }
    });
    
    return result;
  }

  /**
   * Ensure the schema is a Zod schema, convert from JSON schema if needed
   */
  private ensureZodSchema(schema: any): z.ZodTypeAny {
    // If it's already a Zod schema, return as-is
    if (schema && typeof schema === 'object' && '_def' in schema) {
      return schema;
    }
    
    // Convert JSON schema to Zod schema
    return this.jsonSchemaToZod(schema);
  }

  /**
   * Convert JSON schema to Zod schema for AI SDK compatibility
   */
  private jsonSchemaToZod(schema: any): z.ZodTypeAny {
    if (schema.type !== 'object') {
      throw new Error('Only object schemas are supported');
    }

    const shape: Record<string, z.ZodTypeAny> = {};
    
    for (const [key, prop] of Object.entries(schema.properties || {})) {
      const property = prop as any;
      let zodType: z.ZodTypeAny;
      
      switch (property.type) {
        case 'string':
          zodType = z.string();
          break;
        case 'number':
          zodType = z.number();
          break;
        case 'boolean':
          zodType = z.boolean();
          break;
        case 'array':
          if (property.items?.type === 'string') {
            zodType = z.array(z.string());
          } else {
            zodType = z.array(z.unknown());
          }
          break;
        default:
          zodType = z.unknown();
      }
      
      // Add description if available
      if (property.description) {
        zodType = zodType.describe(property.description);
      }
      
      // Add constraints if available
      if (property.minimum !== undefined && zodType instanceof z.ZodNumber) {
        zodType = zodType.min(property.minimum);
      }
      if (property.maximum !== undefined && zodType instanceof z.ZodNumber) {
        zodType = zodType.max(property.maximum);
      }
      
      // Make optional if not in required array
      if (!schema.required || !schema.required.includes(key)) {
        zodType = zodType.optional();
      }
      
      shape[key] = zodType;
    }
    
    return z.object(shape);
  }

  /**
   * Get allowed tool schemas for LLM function calling
   */
  getAllowedToolSchemas(): Array<{
    name: string;
    description: string;
    parameters: any;
  }> {
    return this.getAllTools()
      .filter(tool => this.isToolAllowed(tool.name))
      .map(tool => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.schema,
      }));
  }

  /**
   * Clear all permissions
   */
  clearPermissions(): void {
    this.allowedTools.clear();
    this.deniedTools.clear();
    this.yoloMode = false;
  }

  /**
   * Set allowed tools from a list
   */
  setAllowedTools(toolNames: string[]): void {
    this.allowedTools.clear();
    this.deniedTools.clear();
    toolNames.forEach(name => this.allowedTools.add(name));
  }

  /**
   * Get statistics about registered tools
   */
  getStats(): {
    total: number;
    byKind: Record<string, number>;
    allowed: number;
    denied: number;
  } {
    const byKind: Record<string, number> = {};
    
    this.getAllTools().forEach(tool => {
      byKind[tool.kind] = (byKind[tool.kind] || 0) + 1;
    });

    return {
      total: this.tools.size,
      byKind,
      allowed: this.allowedTools.size,
      denied: this.deniedTools.size,
    };
  }
}


// Global tool registry instance
export const toolRegistry = new ToolRegistry();