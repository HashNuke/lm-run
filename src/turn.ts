import { generateText, streamText, type ModelMessage } from "ai";
import { toolRegistry } from "./tools/index.js";
import type { SessionConfig } from "./types";
import { createOnStepFinishHandler } from "./step-handlers";
import { logger } from "./logger";
import { checkNextSpeaker } from "./next-speaker";
import { getModelForMode } from "./model-utils";

export async function executeTurn(model: any, messages: ModelMessage[], config: SessionConfig, outputHandler: any): Promise<ModelMessage[]> {
  const hasAllowedTools = toolRegistry.isYoloMode() || toolRegistry.getStats().allowed > 0;
    
  const generateConfig: any = {
    model,
    messages,
    maxToolRoundtrips: 5, // Allow multiple tool rounds automatically
  };

  if (hasAllowedTools) {
    generateConfig.tools = toolRegistry.getAISDKToolSchemas();
  }
  
  const workModel = getModelForMode(config.models, 'work');
  logger.info('Starting turn execution', { 
    hasTools: hasAllowedTools, 
    messageCount: messages.length,
    provider: workModel.provider,
    model: workModel.model 
  });
  
  if (config.sessionType !== 'stream') {
    outputHandler.publishOutput("🎃 Processing...");
  }
    
  // Use streamText with onStepFinish to capture transcript data
  const streamConfig = {
    ...generateConfig,
    onStepFinish: createOnStepFinishHandler(config)
  };

  // Use generateText instead of streamText for simpler handling
  let result;
  
  try {
    // For now, use generateText which is simpler and works
    result = await generateText({
      ...generateConfig,
      onStepFinish: streamConfig.onStepFinish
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
        stepType: step.stepType,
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
              outputHandler.publishOutput(`\n🔧 Tool Call: ${content.toolName}`);
              outputHandler.publishOutput('📥 Input: ' + JSON.stringify(content.input, null, 2));
            }
          } else if (content.type === 'tool-result') {
            const output = typeof content.output === 'string' 
              ? content.output.substring(0, 200) + (content.output.length > 200 ? '...' : '')
              : JSON.stringify(content.output, null, 2);
              
            logger.info('Tool result received', {
              toolCallId: content.toolCallId,
              outputLength: typeof content.output === 'string' ? content.output.length : 0
            });
            
            if (config.sessionType !== 'stream') {
              outputHandler.publishOutput('📤 Output: ' + output);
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
    const conversationState: ModelMessage[] = [...messages];
    
    // Add any tool calls and results from the current turn
    if (result.steps && Array.isArray(result.steps) && result.steps.length > 0) {
      for (const step of result.steps) {
        if (step.content) {
          const toolCalls = step.content.filter(c => c.type === 'tool-call');
          const toolResults = step.content.filter(c => c.type === 'tool-result');
          
          if (toolCalls.length > 0) {
            conversationState.push({
              role: 'assistant',
              content: toolCalls.map(tc => ({
                type: 'tool-call',
                toolCallId: tc.toolCallId,
                toolName: tc.toolName,
                args: tc.input
              }))
            });
          }
          
          if (toolResults.length > 0) {
            for (const toolResult of toolResults) {
              conversationState.push({
                role: 'tool',
                content: [{ type: 'tool-result', toolCallId: toolResult.toolCallId, result: toolResult.output }]
              });
            }
          }
        }
      }
    }
    
    // Check who should speak next
    const nextSpeaker = await checkNextSpeaker(conversationState, config);
    
    if (nextSpeaker?.next_speaker === 'model') {
      logger.info('Model should continue speaking', { reasoning: nextSpeaker.reasoning });
      
      if (config.sessionType !== 'stream') {
        outputHandler.publishOutput(`🔄 ${nextSpeaker.reasoning}`);
        outputHandler.publishOutput("Continuing conversation...");
      }
      
      // Add a simple continuation prompt
      const continueMessages: ModelMessage[] = [
        ...conversationState,
        { role: 'user', content: 'Please continue.' }
      ];
      
      // Make a recursive call to executeTurn to continue the conversation
      const continuationMessages = await executeTurn(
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
  
  if (config.sessionType !== 'stream') {
    outputHandler.publishOutput("\nOUTPUT: " + JSON.stringify(outputInfo, null, 2));
    outputHandler.publishOutput("");
  }
  
  // Convert result to ModelMessage format for conversation history
  // (responseMessages was already declared earlier)
  
  // Add assistant message with tool calls and final response from step content
  if (result.steps && Array.isArray(result.steps) && result.steps.length > 0) {
    for (const step of result.steps) {
      if (step.content) {
        const toolCalls = step.content.filter(c => c.type === 'tool-call');
        const toolResults = step.content.filter(c => c.type === 'tool-result');
        
        if (toolCalls.length > 0) {
          responseMessages.push({
            role: 'assistant',
            content: toolCalls.map(tc => ({
              type: 'tool-call',
              toolCallId: tc.toolCallId,
              toolName: tc.toolName,
              args: tc.input
            }))
          });
        }
        
        if (toolResults.length > 0) {
          for (const toolResult of toolResults) {
            responseMessages.push({
              role: 'tool',
              content: [{ type: 'tool-result', toolCallId: toolResult.toolCallId, result: toolResult.output }]
            });
          }
        }
      }
    }
  }
  
  // Add final assistant response
  if (finalText) {
    responseMessages.push({
      role: 'assistant',
      content: finalText
    });
  }
  
  return responseMessages;
}
