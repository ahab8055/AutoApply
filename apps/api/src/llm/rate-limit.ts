/** How long a 429'd model should be skipped: retry-after header, else Groq's "try again in 23m6.7s" text, else 60 s. */
export function retryAfterMs(headers: Record<string, string> | undefined, message: string): number {
  const h = Number(headers?.['retry-after']);
  if (Number.isFinite(h) && h > 0) return h * 1000;
  const m = /try again in (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?(?:([\d.]+)ms)?/i.exec(message);
  if (m && (m[1] || m[2] || m[3] || m[4])) return ((Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0)) * 1000 + Number(m[4] ?? 0);
  return 60_000;
}
