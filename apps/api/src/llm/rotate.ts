import { Logger } from '@nestjs/common';
import { APICallError, generateText, Output } from 'ai';
import { setTimeout as sleep } from 'node:timers/promises';
import type { z } from 'zod';
import { config } from '../config';
import { llmModel } from './model';
import { retryAfterMs } from './rate-limit';

// Groq free-tier caps (8k tokens/min, 200k/day) are per model: rotate through the list on 429 (ADR 0004)
const MODELS = config.MATCH_MODEL.split(',').map((m) => m.trim()).filter(Boolean);
// shortcut: in-memory, per process; resets on restart (costs one 429 per model), fine for one api instance
const blockedUntil = new Map<string, number>();
const log = new Logger('LlmRotate');

/** Every model is rate-limited for longer than we want to hold a worker. Job should wait, not fail. */
export class MatchQuotaExhausted extends Error {}

/** Structured generation over the MATCH_MODEL rotation: 429 → next model; all blocked → wait ≤60 s or throw MatchQuotaExhausted. */
export async function generateRotating<S extends z.ZodTypeAny>(opts: { schema: S; llmSchema?: z.ZodTypeAny; system: string; prompt: string; maxOutputTokens: number }): Promise<{ output: z.infer<S>; model: string }> {
  if (!MODELS.length) throw new Error('MATCH_MODEL is not set in .env');
  for (;;) {
    const now = Date.now();
    const model = MODELS.find((m) => (blockedUntil.get(m) ?? 0) <= now);
    if (!model) {
      const wait = Math.min(...MODELS.map((m) => blockedUntil.get(m) ?? 0)) - now;
      // per-minute limits clear fast: wait; daily limits: give the job back
      if (wait > 60_000) throw new MatchQuotaExhausted(`Waiting for LLM quota (all models rate-limited, ~${Math.ceil(wait / 60_000)} min)`);
      await sleep(wait);
      continue;
    }
    try {
      const { output } = await generateText({
        model: llmModel(model),
        output: Output.object({ schema: opts.llmSchema ?? opts.schema }), // llmSchema: uncapped twin; Gemini rejects many nested caps (Gotchas)
        system: opts.system,
        maxOutputTokens: opts.maxOutputTokens, // reasoning tokens count too (Gotchas)
        maxRetries: 0, // 429 → next model instead of SDK backoff on the same one
        prompt: opts.prompt,
        abortSignal: AbortSignal.timeout(model.startsWith('ollama/') ? 300_000 : 90_000), // overloaded Gemini can hang minutes before its 503; local is just slow
      });
      return { output: opts.schema.parse(output), model };
    } catch (e) {
      // 429 rate limit; 503 / timeout = provider overloaded (Gemini): skip this model for a while
      const timedOut = e instanceof Error && e.name === 'TimeoutError';
      const status = APICallError.isInstance(e) ? e.statusCode : undefined;
      // no status = request never answered (e.g. Ollama not running): fall through to the next model
      const down = APICallError.isInstance(e) && status === undefined;
      if (!timedOut && !down && status !== 429 && status !== 503) throw e;
      // overload clears in seconds; rate limits carry their own wait; a stopped local server won't come back that fast
      const ms = status === 429 ? retryAfterMs((e as APICallError).responseHeaders, (e as Error).message) : down ? 60_000 : 10_000;
      log.warn(`${model} ${timedOut ? 'timeout' : (status ?? 'unreachable')}, skipped ${Math.round(ms / 1000)}s: ${(e as Error).message.slice(0, 160)}`);
      blockedUntil.set(model, now + ms);
    }
  }
}
