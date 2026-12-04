/** Client fetch helper: JSON in/out, bounces to /login on 401, throws readable errors. */
export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: isForm || !init.body ? init.headers : { 'content-type': 'application/json', ...init.headers },
  });
  if (res.status === 401) {
    window.location.href = '/login';
    throw new Error('Signed out');
  }
  const body = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) {
    const m = body?.message;
    throw new Error(Array.isArray(m) ? m.map((i: { message?: string; path?: unknown[] }) => `${i.path?.join('.') ?? ''} ${i.message ?? i}`).join('; ') : m ?? `Request failed (${res.status})`);
  }
  return body as T;
}
