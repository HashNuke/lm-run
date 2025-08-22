#!/usr/bin/env bun

import { initializeTools, toolRegistry } from './src/tools/index.js';

// Initialize tools
initializeTools();

// Enable some tools for testing
toolRegistry.setAllowedTools(['read_file', 'write_file', 'glob', 'run_shell_command']);

const tools = toolRegistry.getAllTools();
const allowedTools = tools.filter(tool => toolRegistry.isToolAllowed(tool.name));

console.log("=== Available Tools ===");
console.log(`Total tools: ${tools.length} (${allowedTools.length} allowed)`);

// Group tools by kind
const toolsByKind = new Map<string, typeof tools>();
for (const tool of allowedTools) {
  if (!toolsByKind.has(tool.kind)) {
    toolsByKind.set(tool.kind, []);
  }
  toolsByKind.get(tool.kind)!.push(tool);
}

// Display tools by kind
for (const [kind, kindTools] of toolsByKind) {
  console.log(`\n${kind.toUpperCase()} Tools:`);
  for (const tool of kindTools) {
    // Format the schema for display
    let schemaDisplay = '';
    try {
      if (tool.schema) {
        // If it's a Zod schema, try to get the shape
        if (tool.schema._def && tool.schema._def.typeName === 'ZodObject') {
          const shape = tool.schema.shape || tool.schema._def.shape();
          const params: any = {};
          for (const [key, value] of Object.entries(shape)) {
            const zodField = value as any;
            // Get the type and if it's optional
            let fieldType = 'unknown';
            if (zodField._def) {
              fieldType = zodField._def.typeName?.replace('Zod', '').toLowerCase() || 'unknown';
              if (zodField.isOptional && zodField.isOptional()) {
                fieldType += '?';
              }
            }
            params[key] = fieldType;
          }
          schemaDisplay = JSON.stringify(params, null, 2).replace(/\n/g, '\n    ');
        } else if (typeof tool.schema === 'object') {
          // It's a JSON schema
          const properties = tool.schema.properties || {};
          const required = tool.schema.required || [];
          const params: any = {};
          for (const [key, prop] of Object.entries(properties)) {
            const propDef = prop as any;
            let fieldType = propDef.type || 'unknown';
            if (!required.includes(key)) {
              fieldType += '?';
            }
            params[key] = fieldType;
          }
          schemaDisplay = JSON.stringify(params, null, 2).replace(/\n/g, '\n    ');
        }
      }
    } catch (e) {
      schemaDisplay = 'Unable to parse schema';
    }
    
    console.log(`  • ${tool.name}:`);
    if (schemaDisplay && schemaDisplay !== '{}') {
      console.log(`    ${schemaDisplay}`);
    } else {
      console.log(`    No parameters required`);
    }
  }
}