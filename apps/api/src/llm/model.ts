import { google } from '@ai-sdk/google';
import { groq } from '@ai-sdk/groq';
import { createOpenAI } from '@ai-sdk/openai';
import { config } from '../config';

/** Provider picked by model id: `gemini-*` → Google (GEMINI_API_KEY), `ollama/*` → local Ollama (ADR 0019), anything else → Groq (ADR 0012). */
export function llmModel(id = config.LLM_MODEL) {
  if (!id) throw new Error('LLM_MODEL is not set in .env');
  if (id.startsWith('ollama/')) {
    // Ollama's OpenAI-compatible chat endpoint; the key is ignored but the SDK requires one
    return createOpenAI({ baseURL: process.env.OLLAMA_URL || 'http://localhost:11434/v1', apiKey: 'ollama' }).chat(id.slice('ollama/'.length));
  }
  if (id.startsWith('gemini-')) {
    if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set in .env');
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ??= process.env.GEMINI_API_KEY; // name @ai-sdk/google reads
    return google(id);
  }
  if (!process.env.GROQ_API_KEY) throw new Error('GROQ_API_KEY is not set in .env');
  return groq(id);
}
