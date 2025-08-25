import type { OutputHandler } from "../types";
import { logger } from "../logger";

/**
 * Helper functions for common output patterns
 */
export class OutputHelpers {
  constructor(private outputHandler: OutputHandler) {}

  /**
   * Display processing message for non-stream sessions
   */
  showProcessing(sessionType: string) {
    // Skip processing message - we have status in chat controls
    // if (sessionType !== 'stream') {
    //   this.outputHandler.publishOutput("🤔 Processing...");
    // }
  }

  /**
   * Display tool execution with optional hint
   */
  showToolExecution(toolName: string, hint?: string) {
    this.outputHandler.publishOutput(`[Tool] ${toolName}`);
    if (hint) {
      this.outputHandler.publishOutput(hint);
    }
  }

  /**
   * Display tool completion
   */
  showToolCompletion() {
    this.outputHandler.publishOutput('✅ Tool completed\n');
  }

  /**
   * Display final assistant response
   */
  showAssistantResponse(content: string) {
    this.outputHandler.publishOutput(content);
  }

  /**
   * Display error message
   */
  showError(error: any) {
    const errorMessage = error.message || "An unknown error occurred";
    this.outputHandler.publishOutput(`\nError generating response: ${errorMessage}\n`);
    logger.error("Error generating response", { error: errorMessage });
  }

  /**
   * Display warning message
   */
  showWarning(message: string) {
    this.outputHandler.publishOutput(`⚠️ ${message}`);
  }

  /**
   * Display transcript paths
   */
  showTranscriptPaths(htmlPath: string, jsonlPath: string) {
    this.outputHandler.publishOutput(`Transcript (HTML): ${htmlPath}`);
    this.outputHandler.publishOutput(`Transcript (JSONL): ${jsonlPath}`);
    this.outputHandler.publishOutput('');
  }

  /**
   * Display goodbye message
   */
  showGoodbye() {
    this.outputHandler.publishOutput("Goodbye!");
  }

  /**
   * Display turn completion info
   */
  showTurnInfo(turnCount: number, maxTurns?: number) {
    if (maxTurns && turnCount >= maxTurns) {
      this.showWarning(`Reached maximum turns (${maxTurns}), ending conversation`);
    }
  }

  /**
   * Close the output handler
   */
  close() {
    this.outputHandler.close();
  }
}

/**
 * Factory function to create OutputHelpers instance
 */
export function createOutputHelpers(outputHandler: OutputHandler): OutputHelpers {
  return new OutputHelpers(outputHandler);
}