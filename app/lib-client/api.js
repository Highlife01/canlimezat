export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, signal } = options;
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal,
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const err = new Error(payload?.error || 'İstek tamamlanamadı.');
    err.status = response.status;
    throw err;
  }

  return payload;
}

export function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 24);
  }
  return `k_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}
