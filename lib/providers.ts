import { google } from "@ai-sdk/google";
import { groq } from "@ai-sdk/groq";
import type { LanguageModelV1 } from "ai";

export interface ProviderConfig {
  provider: string;
  model: string;
}

export class ProviderFactory {
  static async createProvider(config: ProviderConfig): Promise<LanguageModelV1> {
    switch (config.provider.toLowerCase()) {
      case "google":
        return this.createGoogleProvider(config.model);
      case "groq":
        return this.createGroqProvider(config.model);
      
      default:
        throw new Error(`Unsupported provider: ${config.provider}. Supported providers: google, groq`);
    }
  }

  private static createGoogleProvider(modelId: string): LanguageModelV1 {
    try {
      return google(modelId);
    } catch (error: any) {
      if (error.message?.includes("API key")) {
        throw new Error(
          "Google API key not configured. Please set the GOOGLE_GENERATIVE_AI_API_KEY environment variable."
        );
      }
      throw error;
    }
  }

  private static createGroqProvider(modelId: string): LanguageModelV1 {
    try {
      return groq(modelId);
    } catch (error: any) {
      if (error.message?.includes("API key")) {
        throw new Error(
          "Groq API key not configured. Please set the GROQ_API_KEY environment variable."
        );
      }
      throw error;
    }
  }

  static getSupportedProviders(): string[] {
    return ["google", "groq"];
  }
}