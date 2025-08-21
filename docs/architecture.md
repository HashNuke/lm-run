# Architecture

## Config
* Program config dir will be $HOME/.llm-run, or can be overridden by LLMRUN_CONFIG_PATH env var.
* This config dir can be used for storing program config, state and history.
* Within the config dir, we MUST have the following directories:
  * `transcripts` - used to store jsonl files of LLM session transcripts.
  * `logs` - log files

## Starting sessions
* When a session is started, and after getting the first response from the LLM being used, a UUID is assigned to the session.
* A jsonl file in created in the transcripts directory. The file name would be `YYYYMMDDHHMMSS-{uuidv7}.jsonl` and this is the transcript file for the session.
* The session configuration would include the following details that can be passed as input to the cli OR via the stdin input json:
  * `sessionType`: non-interactive, non-interactive-stream, interactive
  * `allowedTools`: list of tools allowed for use by the llm
  * `mcpConfig`: json string of mcp server config
  * `providerConfig`: json string of provider configuration
  * `p` - the initial prompt
  * `systemPrompt` - the system prompt

### AbortSignal


### Provider configuration
Any provider config provided is most likely env vars. So the provider config must look like this:

```
{
  "openai": {
    "config": {inputObjectForProviderCreateFunc},
  },
  "oneMoreProvider": {
    "config": {inputObjectForProviderCreateFunc},
  }, 
}
```

The library would already be installed as a dependency. The provider key just indicates which library to use for the provider.

For example, if groq is the key, then we would be using the `@ai-sdk/groq` library. If openai is the key, we would use the `@ai-sdk/openai` library.

We are going to use the provider registry - https://ai-sdk.dev/docs/reference/ai-sdk-core/provider-registry to register the providers that we receive as config.

### Allowed tools
* MCP-provided tools:
  * When we receive allowed tools as `mcp__abc_xyz__anything_goes`, this means the tool `anything_goes` on mcp server `abc_xyz` should be allowed. The `mcp__` prefix indicates that this is a tool provided by an mcp server.
  * We must verify with the MCP server if they support the tool specified. The ideal way to do this is to collect all the mcp tools specified in allowedTools. Group them by mcp server and then make calls to each mcp server to verify if the specified tools are supported.
* For any other tool that we will be supported by llm-run, the tool name can be specified as is.
* The allowed-tools-parser can be 

### Input and output mechanism
* Support different Input handlers to accept input and return it as it's value:
  * StreamInputHandler. reads JSON from the stdin (keeps the stdin open until the program exits)
  * UserInputHandler - this is the kind of input handler that waits for the user to input prompts from the stdin. This is like a chat interface. Once the user hits the enter key the prompt is returned as the value of the function.
  * The sessions Input handler can also be null - indicating that the session does not have any mechanism for input. This means the only way for the session to be started is via the prompt (p) cli option. This must be validated before starting the session via cli if no input handler is specified.
* Support different Output handlers to output the response for the session.
  * StreamOutputHandler - json objects to stdout. One per line.
  * UserOutputHandler - formats messages when outputting to stdout.

The input handlers can provide a common helper function that can be called like inputHandler.readInput()

and the output handlers can provide outputHandler.publishOutput() as a common function.
The output handlers can format the message for their purpose when printing it.

When sessionType is
* interactive:
  * Input handler: UserInputHandler
  * Output handler: UserOutputHandler
* non-interactive:
  * Input handler: null
  * Output handler: StdOutHandler
* non-interactive-stream:
  * Input handler: StreamInputHandler
  * Output handler: StreamOutputHandler

interactive sessions and non-interactive sessions are for me to debug quickly.
non-interactive-stream session types are for our real-world usecase for which we are actually building this program.

## Running the agent loop
* Read input from input handler. Send to LLM
* The tool calls would be managed by the AI SDK. I think that is already being done in the project's current form.

This document https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling - has details about the following relevant for the agent loop and tool calls:
* tool call repair using re-ask strategy
* The error to handle (rethrow) when
* Using MCP tools - there are two ways: using an external mcp client (the offical mcp sdk provides this) OR using the experimental support for mcp in the AI SDK. we can use the first. one.

## Resuming sessions
* Once we receive the first response message for a session from any LLM model we must create a new session UUID and save a file in the that in the transcripts directory.

## MCP support
* Our llm-run program is going to be an MCP cleint
* AI SDK provides a helper method to retrieve tools supported by an MCP server and closes the connection - [https://ai-sdk.dev/cookbook/node/mcp-tools](https://ai-sdk.dev/cookbook/node/mcp-tools)
* ModelContextProtocol SDK `@modelcontextprotocol/sdk` has to be used for further integration.
* Docs to implement an MCP client [https://modelcontextprotocol.io/quickstart/client.md](https://modelcontextprotocol.io/quickstart/client.md)
* When collecting information to configure the LLM session, the list of allowed tools must be checked for any tool with the “mcp__” prefix

