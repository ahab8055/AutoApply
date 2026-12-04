import assert from 'node:assert/strict';
import { test } from 'node:test';
import { llmModel } from './model';

test('gemini-* → Google, ollama/* → local, else Groq; missing key fails loudly', () => {
  process.env.GEMINI_API_KEY = 'test';
  process.env.GROQ_API_KEY = 'test';
  assert.match(llmModel('gemini-2.5-flash').provider, /google/);
  assert.match(llmModel('openai/gpt-oss-20b').provider, /groq/);
  const local = llmModel('ollama/qwen3:8b');
  assert.match(local.provider, /openai/);
  assert.equal(local.modelId, 'qwen3:8b');
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  assert.throws(() => llmModel('gemini-2.5-flash'), /GEMINI_API_KEY/);
});
