import * as fs from 'fs';
import * as path from 'path';
import { globalConfigDir } from './config';
import type { SessionContext } from './types';
import { describeModelsConfig } from './model-utils';
import { v7 as uuidv7 } from 'uuid';
import type { ProviderConfig } from './types';
import type { StepResult } from 'ai';
import Handlebars from 'handlebars';
import templateUrl from './templates/transcript.html.hbs';

export interface TranscriptEntry {
  id: string;
  timestamp: string;
  type: 'session-start' | 'step' | 'input' | 'output' | 'error';
  data: any;
}

// Session state for transcript operations (internal use)
interface TranscriptSessionState {
  sessionId: string;
  transcriptPath: string;
  htmlPath: string;
}

// Cache for session states to avoid recreating sessions
const sessionStates = new Map<string, TranscriptSessionState>();

function getSessionKey(context: SessionContext): string {
  // Create a unique key based on session characteristics
  const modelsDescription = describeModelsConfig(context.config.models);
  return `${context.sessionType}-${modelsDescription}`;
}

async function getOrCreateSessionState(context: SessionContext): Promise<TranscriptSessionState> {
  const sessionKey = getSessionKey(context);

  if (sessionStates.has(sessionKey)) {
    return sessionStates.get(sessionKey)!;
  }

  const transcriptDir = path.join(globalConfigDir(), 'transcripts');

  // Ensure transcript directory exists
  await fs.promises.mkdir(transcriptDir, { recursive: true });

  // Use the session ID from the context
  const sessionId = context.id;
  const filename = `${sessionId}.jsonl`;
  const transcriptPath = path.join(transcriptDir, filename);
  const htmlPath = path.join(transcriptDir, `${sessionId}.html`);

  const sessionState = { sessionId, transcriptPath, htmlPath };
  sessionStates.set(sessionKey, sessionState);

  // Write session start entry
  await writeTranscriptEntry(transcriptPath, {
    id: sessionId,
    timestamp: new Date().toISOString(),
    type: 'session-start',
    data: {
      sessionConfig: context.config,
      sessionId: sessionId
    }
  });

  return sessionState;
}

/**
 * Get sessionId for current session (used by logging)
 */
export async function getSessionId(context: SessionContext): Promise<string> {
  const session = await getOrCreateSessionState(context);
  return session.sessionId;
}

/**
 * Initialize a new transcript session
 */
export async function initializeTranscript(context: SessionContext): Promise<{ jsonlPath: string; htmlPath: string; sessionId: string }> {
  const session = await getOrCreateSessionState(context);

  // Generate initial HTML transcript for chat sessions
  await generateHtmlTranscript(config);

  return {
    jsonlPath: session.transcriptPath,
    htmlPath: session.htmlPath,
    sessionId: session.sessionId
  };
}

/**
 * Record a step completion
 */
export async function recordTranscriptStep(context: SessionContext, stepData: StepResult<any>): Promise<void> {
  const session = await getOrCreateSessionState(context);
  await writeTranscriptEntry(session.transcriptPath, {
    id: session.sessionId,
    timestamp: new Date().toISOString(),
    type: 'step',
    data: stepData
  });

  // Update HTML transcript for chat sessions
  await generateHtmlTranscript(config);
}

/**
 * Record user input
 */
export async function recordTranscriptInput(context: SessionContext, input: string): Promise<void> {
  const session = await getOrCreateSessionState(context);
  await writeTranscriptEntry(session.transcriptPath, {
    id: session.sessionId,
    timestamp: new Date().toISOString(),
    type: 'input',
    data: { content: input }
  });

  // Update HTML transcript for chat sessions
  await generateHtmlTranscript(config);
}

/**
 * Record assistant output
 */
export async function recordTranscriptOutput(context: SessionContext, output: any): Promise<void> {
  const session = await getOrCreateSessionState(context);
  await writeTranscriptEntry(session.transcriptPath, {
    id: session.sessionId,
    timestamp: new Date().toISOString(),
    type: 'output',
    data: { content: output }
  });

  // Update HTML transcript for chat sessions
  await generateHtmlTranscript(config);
}

/**
 * Record an error
 */
export async function recordTranscriptError(context: SessionContext, error: string | Error): Promise<void> {
  const session = await getOrCreateSessionState(context);
  const errorData = typeof error === 'string'
    ? { message: error }
    : { message: error.message, stack: error.stack };

  await writeTranscriptEntry(session.transcriptPath, {
    id: session.sessionId,
    timestamp: new Date().toISOString(),
    type: 'error',
    data: errorData
  });

  // Update HTML transcript for chat sessions
  await generateHtmlTranscript(config);
}

// Helper functions
async function writeTranscriptEntry(transcriptPath: string, entry: TranscriptEntry): Promise<void> {
  const line = JSON.stringify(entry) + '\n';

  try {
    await fs.promises.appendFile(transcriptPath, line, 'utf8');
  } catch (error) {
    console.error(`Failed to write to transcript: ${error}`);
    throw error;
  }
}

/**
 * Read all entries from JSONL transcript file
 */
async function readTranscriptEntries(transcriptPath: string): Promise<TranscriptEntry[]> {
  try {
    const content = await fs.promises.readFile(transcriptPath, 'utf8');
    const lines = content.trim().split('\n').filter(line => line.trim());
    return lines.map(line => JSON.parse(line));
  } catch (error) {
    // If file doesn't exist or is empty, return empty array
    return [];
  }
}


/**
 * Generate HTML transcript from JSONL entries
 */
async function generateHtmlTranscript(context: SessionContext): Promise<void> {
  try {
    // Only generate HTML for chat sessions
    if (context.sessionType !== 'chat') {
      return;
    }

    const session = await getOrCreateSessionState(context);
    const entries = await readTranscriptEntries(session.transcriptPath);

    // Always generate HTML even with just session-start entry
    if (entries.length === 0) {
      return;
    }

    // Read template content - try bundled file first, fallback to source file
    let templateContent: string;
    try {
      // Try bundled template first (for built binary)
      const templatePath = path.resolve(path.dirname(new URL(import.meta.url).pathname), templateUrl);
      templateContent = await fs.promises.readFile(templatePath, 'utf8');;
    } catch (bundledError) {
      // Fallback to source template (for development)
      const sourceTemplatePath = path.join(process.cwd(), 'src', 'templates', 'transcript.html.hbs');
      console.log(`Bundled failed (${bundledError.message}), trying source template: ${sourceTemplatePath}`);
      templateContent = await fs.promises.readFile(sourceTemplatePath, 'utf8');
      console.log('Using source template');
    }

    // Register Handlebars helpers
    Handlebars.registerHelper('eq', function(a, b) {
      return a === b;
    });

    Handlebars.registerHelper('jsonStringify', function(obj, indent) {
      return JSON.stringify(obj, null, indent);
    });

    // Compile template
    const template = Handlebars.compile(templateContent);

    // Generate HTML
    const html = template({
      sessionId: session.sessionId,
      generatedAt: new Date().toISOString(),
      entries: entries
    });

    await fs.promises.writeFile(session.htmlPath, html, 'utf8');
  } catch (error) {
    console.error(`Failed to generate HTML transcript: ${error}`);
    // Continue execution - don't let HTML generation failure break the session
  }
}
