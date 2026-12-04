/**
 * PRD §8.1: never log cookies, tokens, credentials or uploaded files. pino-http logs req/res headers only (no bodies),
 * the wildcard paths catch anything a handler logs by hand. Tested in logging.test.ts.
 */
export const REDACT = {
  paths: [
    'req.headers.cookie',
    'req.headers.authorization',
    'res.headers["set-cookie"]',
    'req.body',
    'password',
    '*.password',
    '*.passwordHash',
    '*.token',
    '*.base64',
    '*.*.base64',
  ],
  censor: '[redacted]',
};
