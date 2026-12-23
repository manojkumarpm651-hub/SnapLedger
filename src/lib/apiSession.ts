// Ephemeral server-signed API session token held strictly in JS memory
// (never persisted to localStorage or sessionStorage).

let cachedToken: string | null = null;
let cachedExpiresAt = 0;
let inflightPromise: Promise<string> | null = null;

export function clearApiSessionToken(): void {
  cachedToken = null;
  cachedExpiresAt = 0;
}

export async function getApiSessionToken(forceRefresh = false): Promise<string> {
  const now = Date.now();
  if (!forceRefresh && cachedToken && cachedExpiresAt - now > 60_000) {
    return cachedToken;
  }
  if (!forceRefresh && inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    const response = await fetch('/api/session-token', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    const data = (await response.json()) as {
      ok?: boolean;
      token?: string;
      expiresAt?: number;
      error?: string;
    };
    if (!response.ok || !data?.ok || !data.token) {
      throw new Error(data?.error || 'Could not verify API session.');
    }
    cachedToken = data.token;
    cachedExpiresAt = typeof data.expiresAt === 'number' ? data.expiresAt : Date.now() + 10 * 60_000;
    return data.token;
  })();

  try {
    return await inflightPromise;
  } finally {
    inflightPromise = null;
  }
}

export async function postProtectedApiJson(
  url: string,
  body: unknown,
): Promise<{ response: Response; payload: Record<string, unknown> }> {
  let token = await getApiSessionToken();
  let response = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  if (response.status === 401) {
    clearApiSessionToken();
    token = await getApiSessionToken(true);
    response = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  }

  const payload = (await response.json()) as Record<string, unknown>;
  return { response, payload };
}
