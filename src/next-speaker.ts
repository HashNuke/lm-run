import { generateObject } from "ai";
import { z } from "zod";
import type { ModelMessage, SystemModelMessage } from "ai";
import type { SessionConfig } from "./types";
import { logger } from "./logger";
import { getModelForMode } from "./model-utils";
import { createConfiguredRegistry } from "./provider-registry";
import { formatModelString } from './model-utils';

// Schema for the next speaker check response
const NextSpeakerSchema = z.object({
  reasoning: z.string().describe("Brief explanation justifying the next_speaker choice"),
  next_speaker: z.enum(["user", "model"]).describe("Who should speak next based on the conversation state")
});

type NextSpeakerResponse = z.infer<typeof NextSpeakerSchema>;

const CHECK_PROMPT = `Analyze the conversation history and determine who should speak next.
Rules:
1. If the last message was a tool result, the model should speak next to interpret it
2. If the model asked a question, the user should respond
3. If the model completed a task or provided information, the user should speak next
4. If the conversation feels incomplete or the model needs to continue explaining, the model should speak next
5. If there are pending tool results that need interpretation, the model should speak next

Focus only on the last few messages to make your decision.`;

export async function checkNextSpeaker(
  messages: ModelMessage[],
  config: SessionConfig
): Promise<NextSpeakerResponse | null> {

  if (messages.length === 0) {
    return null;
  }

  // Fast-path optimization: if last message is a tool result, model should speak next
  const lastMessage = messages[messages.length - 1];
  if (lastMessage?.role === 'tool') {
    logger.info('Fast-path: Last message is tool result, model should speak next');
    return {
      reasoning: "Last message was a tool result, model should interpret it",
      next_speaker: "model"
    };
  }

  // Check if the last few messages indicate tool results that need interpretation
  const recentMessages = messages.slice(-3);
  const hasRecentToolResult = recentMessages.some(msg => msg.role === 'tool');
  const lastAssistantMessage = [...messages].reverse().find(msg => msg.role === 'assistant');

  // If we have a tool result and the last assistant message was just tool calls (no text)
  if (hasRecentToolResult && lastAssistantMessage) {
    const hasOnlyToolCalls = typeof lastAssistantMessage.content === 'string'
      ? false
      : Array.isArray(lastAssistantMessage.content) &&
        lastAssistantMessage.content.every(c =>
          typeof c === 'object' && 'type' in c && c.type === 'tool-call'
        );

    if (hasOnlyToolCalls) {
      logger.info('Last assistant message only had tool calls, model should interpret results');
      return {
        reasoning: "Model made tool calls without explanation, should interpret the results",
        next_speaker: "model"
      };
    }
  }

  try {
    // Use lite model for this check (faster/cheaper)
    const liteModelConfig = getModelForMode(config.models, 'lite');
    const registry = await createConfiguredRegistry(liteModelConfig.provider, config.providerConfig);
    const modelString = formatModelString(liteModelConfig.provider, liteModelConfig.model);
    const liteModel = registry.languageModel(modelString as any);

    logger.info('Using generateObject to determine next speaker', {
      provider: liteModelConfig.provider,
      model: liteModelConfig.model,
      modelString
    });

    const checkMsg: SystemModelMessage = {
      role: 'system',
      content: CHECK_PROMPT
    }

    const result = await generateObject({
      model: liteModel,
      schema: NextSpeakerSchema,
      messages: [
        ...messages,
        checkMsg
      ]
    });

    logger.info('Next speaker check result', {
      reasoning: result.object.reasoning,
      next_speaker: result.object.next_speaker,
      usage: result.usage
    });

    return result.object;

  } catch (error: any) {
    logger.error('Error in checkNextSpeaker', {
      error: error.message,
      stack: error.stack
    });

    // Fallback: if there's an error, return null to use default behavior
    return null;
  }
}
