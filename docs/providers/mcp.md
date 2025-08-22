# MCP (Model Context Protocol) Configuration

MCP support in llm-run allows you to connect to external MCP servers and use their tools alongside built-in tools.

## Configuration

### MCP Server Configuration File

Create an `mcpServers.json` file in one of these locations:
- `.tava/mcpServers.json` (project-specific)
- `.llm-run/mcpServers.json` (project-specific)
- `mcpServers.json` (project root)
- `~/.tava/mcpServers.json` (global)
- `~/.llm-run/mcpServers.json` (global)

Example configuration:

```json
{
  "servers": {
    "filesystem": {
      "transport": "stdio",
      "command": "npx",
      "args": ["@modelcontextprotocol/server-filesystem", "/allowed/path"],
      "env": {
        "API_KEY": "${FS_API_KEY}"
      }
    },
    "github": {
      "transport": "sse",
      "url": "https://api.github.com/mcp",
      "headers": {
        "Authorization": "Bearer ${GITHUB_TOKEN}"
      }
    }
  }
}
```

### Transport Types

#### stdio
For local MCP servers that communicate via standard input/output:
- `command`: The command to execute
- `args`: Array of command arguments
- `env`: Environment variables (supports `${VAR}` substitution)

#### sse (Server-Sent Events)
For remote MCP servers using SSE:
- `url`: The server URL
- `headers`: HTTP headers (supports `${VAR}` substitution)

#### http (planned)
For remote MCP servers using HTTP:
- `url`: The server URL
- `headers`: HTTP headers (supports `${VAR}` substitution)

## Usage

### Command Line

```bash
# Use MCP configuration from default locations
llm-run --chat --mcp-config

# Use specific MCP configuration file
llm-run --chat --mcp-config /path/to/mcpServers.json

# Use MCP configuration with allowed tools
llm-run --chat --mcp-config --allow "read_file,mcp__filesystem__list_files"
```

### Tool Naming

MCP tools follow the naming convention: `mcp__<server>__<tool>`

Examples:
- `mcp__filesystem__read_file`
- `mcp__github__create_issue`
- `mcp__myserver__custom_tool`

### Environment Variables

Use environment variables in your configuration with `${VAR_NAME}` syntax:

```json
{
  "servers": {
    "myserver": {
      "transport": "sse",
      "url": "${MCP_SERVER_URL}",
      "headers": {
        "Authorization": "Bearer ${MCP_TOKEN}"
      }
    }
  }
}
```

Set the environment variables before running:

```bash
export MCP_SERVER_URL="https://my-mcp-server.com"
export MCP_TOKEN="your-token-here"
llm-run --chat --mcp-config
```

## Tool Validation

When using `--allow` with MCP tools, llm-run will:
1. Check if the MCP server is configured
2. Connect to the server and verify the tool exists
3. Warn about any invalid or unavailable tools

Example output:
```
✅ Connected to MCP servers: filesystem, github
⚠️  Invalid tools: mcp__nonexistent__tool
   - MCP server 'nonexistent' not configured for tool: mcp__nonexistent__tool
```

## Troubleshooting

### Server Connection Issues
- Check that the MCP server command/URL is correct
- Verify environment variables are set
- Check server logs for error messages
- Ensure timeout values are sufficient

### Tool Discovery Issues
- Verify the MCP server is connected: look for "Connected to MCP servers" message
- Check that tool names follow the correct format
- Use YOLO mode (`--yolo`) to allow all tools for testing

### Permission Issues
- MCP tools respect the same permission system as built-in tools
- Use `--allow` to explicitly allow specific MCP tools
- Use `--yolo` to allow all tools (use with caution)