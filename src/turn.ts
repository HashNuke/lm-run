import { generateText, streamText, type ModelMessage } from "ai";
import { toolRegistry } from "./tools/index.js";
import type { SessionConfig } from "./types";
import type { StepData } from "./transcript";
import { recordTranscriptStep } from "./transcript";
import { logger } from "./logger";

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
  
  logger.info('Starting turn execution', { 
    hasTools: hasAllowedTools, 
    messageCount: messages.length,
    provider: config.provider,
    model: config.model 
  });
  
  if (config.sessionType !== 'stream') {
    outputHandler.publishOutput("🎃 Processing...");
  }
    
  // Use streamText with onStepFinish to capture transcript data
  const streamConfig = {
    ...generateConfig,
    onStepFinish: async (stepResult: any) => {
      const stepData: StepData = {
        stepType: stepResult.stepType,
        finishReason: stepResult.finishReason,
        usage: stepResult.usage,
        text: stepResult.text,
        reasoning: stepResult.reasoning,
        sources: stepResult.sources,
        files: stepResult.files,
        toolCalls: stepResult.toolCalls,
        toolResults: stepResult.toolResults
      };
      
      await recordTranscriptStep(config, stepData);
    }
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
      provider: config.provider,
      model: config.model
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
    logger.info('Model stopped after tool calls, continuing conversation');
    
    if (config.sessionType !== 'stream') {
      outputHandler.publishOutput("🔄 Model stopped after tool calls, continuing conversation...");
    }
    
    // Extract the tool output to use in our prompt
    let toolOutput = '';
    const lastStep = result.steps[result.steps.length - 1];
    if (lastStep.content) {
      const toolResults = lastStep.content.filter(c => c.type === 'tool-result');
      if (toolResults.length > 0) {
        toolOutput = typeof toolResults[0].output === 'string' 
          ? toolResults[0].output 
          : JSON.stringify(toolResults[0].output);
      }
    }
    
    // Create a simple follow-up conversation with the tool results as context
    const followUpMessages: ModelMessage[] = [
      ...messages,
      {
        role: 'assistant',
        content: `I ran the list_directory tool and got this result:\n\n${toolOutput}\n\nLet me analyze this and answer your question.`
      },
      {
        role: 'user',
        content: "Based on the directory listing you just obtained, please answer my original question."
      }
    ];
    
    // Make a follow-up call without tools to get the final response
    const followUpResult = await generateText({
      model,
      messages: followUpMessages,
      maxToolRoundtrips: 0 // No more tools, just final response
    });
    
    finalText = followUpResult.text;
    logger.info('Continued conversation after tool call', { finalTextLength: finalText?.length || 0 });
    
    if (config.sessionType !== 'stream') {
      outputHandler.publishOutput(`🔄 Continued conversation after tool call`);
      outputHandler.publishOutput(`📝 Final response: ${finalText}`);
    }
  }
  
  // Log final output info  
  const toolCallCount = result.steps && Array.isArray(result.steps) 
    ? result.steps.reduce((acc, step) => acc + (step.content?.filter(c => c.type === 'tool-call').length || 0), 0) 
    : 0;
    
  const outputInfo = {
    model: config.model,
    provider: config.provider,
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
  const responseMessages: ModelMessage[] = [];
  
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
