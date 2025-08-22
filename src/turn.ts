import { generateText, streamText, type ModelMessage, convertToModelMessages } from "ai";
import { toolRegistry } from "./tools/index.js";
import type { SessionConfig } from "./types";
import { createOnStepFinishHandler } from "./step-handlers";
import { logger } from "./logger";
import { checkNextSpeaker } from "./next-speaker";
import { getModelForMode } from "./model-utils";

interface StepContent {
  type: string;
  toolCallId?: string;
  toolName?: string;
  input?: any;
  output?: any;
}

interface Step {
  content?: StepContent[];
  text?: string;
  finishReason?: string;
}

export interface ToolCallsAndResults {
  toolCalls: StepContent[];
  toolResults: StepContent[];
}

/**
 * Extracts tool calls and tool results from a collection of steps
 */
export function extractToolCallsAndResults(steps: Step[]): ToolCallsAndResults {
  const toolCalls: StepContent[] = [];
  const toolResults: StepContent[] = [];

  for (const step of steps) {
    if (step.content) {
      for (const content of step.content) {
        if (content.type === 'tool-call') {
          toolCalls.push(content);
        } else if (content.type === 'tool-result') {
          toolResults.push(content);
        }
      }
    }
  }

  return { toolCalls, toolResults };
}

export async function executeTurn(model: any, messages: any[], config: SessionConfig, outputHandler: any): Promise<{ responseMessages: ModelMessage[], outputInfo: any }> {
  const hasAllowedTools = toolRegistry.isYoloMode() || toolRegistry.getStats().allowed > 0;

  // Ensure messages are properly converted to ModelMessage format
  const modelMessages = messages;

  const generateConfig: any = {
    model,
    messages: modelMessages,
    maxToolRoundtrips: 5, // Allow multiple tool rounds automatically
  };

  if (hasAllowedTools) {
    generateConfig.tools = toolRegistry.getAISDKToolSchemas();
  }

  const workModel = getModelForMode(config.models, 'work');
  logger.info('Starting turn execution', {
    hasTools: hasAllowedTools,
    messageCount: modelMessages.length,
    provider: workModel.provider,
    model: workModel.model
  });

  if (config.sessionType !== 'stream') {
    outputHandler.publishOutput("🤔 Processing...");
  }

  // Use generateText instead of streamText for simpler handling
  let result;

  try {
    // For now, use generateText which is simpler and works
    result = await generateText({
      ...generateConfig,
      onStepFinish: createOnStepFinishHandler(config)
    });

  } catch (error: any) {
    logger.error('Error during generation', {
      error: error.message,
      stack: error.stack,
      provider: workModel.provider,
      model: workModel.model
    });
    throw error;
  }

  logger.info('Stream result received', {
    hasText: !!result.text,
    textLength: result.text?.length || 0,
    finishReason: result.finishReason,
    stepsCount: result.steps?.length || 0,
    usage: result.usage
  });

  // Display tool calls and results from the step content
  if (result.steps && Array.isArray(result.steps) && result.steps.length > 0) {
    for (const step of result.steps) {
      logger.info('Step content', {
        hasContent: !!step.content,
        contentLength: step.content?.length || 0,
        text: step.text,
        finishReason: step.finishReason
      });

      if (step.content) {
        for (const content of step.content) {
          if (content.type === 'tool-call') {
            logger.info('Tool call executed', {
              toolName: content.toolName,
              input: content.input
            });

            if (config.sessionType !== 'stream') {
              const hint = toolRegistry.getToolHint(content.toolName, content.input);

              outputHandler.publishOutput(`[Tool] ${content.toolName}`);
              if (hint) {
                outputHandler.publishOutput(hint);
              }
            }
          } else if (content.type === 'tool-result') {
            logger.info('Tool result received', {
              toolCallId: content.toolCallId,
              outputLength: typeof content.output === 'string' ? content.output.length : 0
            });

            if (config.sessionType !== 'stream') {
              outputHandler.publishOutput('✅ Tool completed\n');
            }
          }
        }
      }
    }
  }

  // If we have tool results but no final text, the model stopped prematurely
  // Let's continue the conversation to get the final response
  let finalText = result.text;

  // Initialize responseMessages array early since we may need it for continuation
  const responseMessages: ModelMessage[] = [];

  // Also check for text in the steps if main text is empty
  if (!finalText && result.steps && Array.isArray(result.steps) && result.steps.length > 0) {
    for (const step of result.steps) {
      if (step.text) {
        finalText = step.text;
        logger.info('Found text in step', { text: finalText });
        break;
      }
    }
  }

  if (!finalText && result.finishReason === 'tool-calls' && result.steps && Array.isArray(result.steps) && result.steps.length > 0) {
    logger.info('Model stopped after tool calls, checking if it should continue');

    // Build the current conversation state including the tool results
    const conversationState: ModelMessage[] = [...modelMessages];

    // Add any tool calls and results from the current turn
    if (result.steps && Array.isArray(result.steps) && result.steps.length > 0) {
      const { toolCalls, toolResults } = extractToolCallsAndResults(result.steps);

      if (toolCalls.length > 0) {
        conversationState.push({
          role: 'assistant',
          content: toolCalls.map(tc => ({
            type: 'tool-call',
            toolCallId: tc.toolCallId,
            toolName: tc.toolName,
            input: tc.input
          }))
        });
      }

      if (toolResults.length > 0) {
        conversationState.push({
          role: 'tool',
          content: toolResults.map(tr => ({
            type: 'tool-result',
            toolCallId: tr.toolCallId,
            toolName: tr.toolName,
            output: tr.output,
          })),
        });
      }
    }

    // Check who should speak next
    const nextSpeaker = await checkNextSpeaker(conversationState, config);

    if (nextSpeaker?.next_speaker === 'model') {
      logger.info('Model should continue speaking', { reasoning: nextSpeaker.reasoning });

      // if (config.sessionType !== 'stream') {
      //   outputHandler.publishOutput(`🔄 ${nextSpeaker.reasoning}`);
      //   outputHandler.publishOutput("Continuing conversation...");
      // }

      // Add a simple continuation prompt
      const continueMessages: ModelMessage[] = [
        ...conversationState,
        { role: 'user', content: 'Please continue.' }
      ];

      // Make a recursive call to executeTurn to continue the conversation
      const { responseMessages: continuationMessages, outputInfo: continuationOutputInfo } = await executeTurn(
        model,
        continueMessages,
        config,
        outputHandler
      );

      // Merge the continuation messages with our response
      responseMessages.push(...continuationMessages);

      // Extract the final text from continuation
      const lastAssistantMsg = continuationMessages
        .filter(msg => msg.role === 'assistant')
        .pop();

      if (lastAssistantMsg && typeof lastAssistantMsg.content === 'string') {
        finalText = lastAssistantMsg.content;
      }
    } else {
      logger.info('User should speak next', {
        reasoning: nextSpeaker?.reasoning || 'No next speaker check performed'
      });
    }
  }

  // Log final output info
  const toolCallCount = result.steps && Array.isArray(result.steps)
    ? result.steps.reduce((acc, step) => acc + (step.content?.filter(c => c.type === 'tool-call').length || 0), 0)
    : 0;

  const outputInfo = {
    model: workModel.model,
    provider: workModel.provider,
    message: finalText,
    finishReason: result.finishReason,
    usage: result.usage,
    toolCalls: toolCallCount
  };

  logger.info('Turn execution completed', outputInfo);

  // Convert result to ModelMessage format for conversation history
  // (responseMessages was already declared earlier)

  // Add assistant message with tool calls and final response from step content
  if (result.steps && Array.isArray(result.steps) && result.steps.length > 0) {
    const { toolCalls, toolResults } = extractToolCallsAndResults(result.steps);

    if (toolCalls.length > 0) {
      responseMessages.push({
        role: 'assistant',
        content: toolCalls.map(tc => ({
          type: 'tool-call',
          toolCallId: tc.toolCallId,
          toolName: tc.toolName,
          input: tc.input
        }))
      });
    }

    if (toolResults.length > 0) {
      responseMessages.push({
        role: 'tool',
        content: toolResults.map(tr => ({
          type: 'tool-result',
          toolCallId: tr.toolCallId,
          toolName: tr.toolName,
          output: tr.output,
        })),
      });
    }
  }

  // Add final assistant response
  if (finalText) {
    responseMessages.push({
      role: 'assistant',
      content: finalText
    });
  }

  return { responseMessages, outputInfo };
}
