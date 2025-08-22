# Debug Commands

llm-run provides special debug commands in chat and run modes to help inspect the session state and configuration.

## Available Commands

### `/llm-run:tools`

Lists all available tools for the current session, showing:
- Total number of tools registered
- Number of allowed tools (or "all allowed" in YOLO mode)
- Tools grouped by category (read, edit, execute, search, fetch, mcp)
- Tool names and descriptions

**Usage:**
```
> /llm-run:tools

=== Available Tools ===
Total tools: 10 (5 allowed)

READ Tools:
  • read_file: Read contents of a file
  • read_many_files: Read multiple files at once
  • list_directory: List contents of a directory

EDIT Tools:
  • write_file: Write content to a file
  • replace: Replace text in a file

MCP Tools:
  • mcp__playwright__launch_browser: Launch a browser instance
  • mcp__playwright__navigate: Navigate to a URL
```

**Notes:**
- Only available in `chat` and `run` session types
- Shows only tools that are currently allowed based on `--allow`, `--deny`, or `--yolo` flags
- MCP tools are shown if MCP servers are connected
- Useful for debugging tool permissions and MCP server connections

## Command Format

All llm-run debug commands follow the format: `/llm-run:<command>`

This format ensures they don't conflict with other slash commands or user input.

## Future Commands

Planned debug commands for future releases:
- `/llm-run:mcp` - Show MCP server connection status
- `/llm-run:config` - Display current session configuration
- `/llm-run:stats` - Show session statistics (tokens used, tool calls, etc.)