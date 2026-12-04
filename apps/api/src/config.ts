import { resolve } from 'node:path';
import { z } from 'zod';

// Local dev reads repo-root .env; in Docker vars come from compose and the file is absent.
try {
  process.loadEnvFile(resolve(__dirname, '../../../.env'));
} catch {}

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  API_PORT: z.coerce.number().int().default(3001),
  API_HOST: z.string().default('127.0.0.1'),
  COOKIE_SECURE: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  LOG_LEVEL: z.string().default('info'),
  STORAGE_DIR: z.string().default(resolve(__dirname, '../../../storage')),
  LLM_MODEL: z.string().default(''),
  // comma list, tried in order, next one on 429 (ADR 0004). 120b last: resume extraction shares its quota
  // empty (compose passes '' when unset) → Groq default
  MATCH_MODEL: z.string().default('').transform((v) => v || 'openai/gpt-oss-20b,qwen/qwen3.8-27b,openai/gpt-oss-120b'),
});

export const config = schema.parse(process.env);
