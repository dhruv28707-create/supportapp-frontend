import { BACKEND_URL } from '../constants';
import { getAppCheckToken } from '../api/client';

// The server owns all counters. Credentials stay with the Firebase SDK.
export async function withAuthLimit<T>(
  action: 'login' | 'register' | 'reset',
  attempt: () => Promise<T>,
  email?: string,
): Promise<T> {
  const token = await getAppCheckToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(BACKEND_URL + '/api/auth/attempt', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'x-firebase-appcheck': token } : {}),
      },
      body: JSON.stringify({ action, provider: email ? 'password' : 'google', email }),
      signal: controller.signal,
    });
    if (response.status !== 204) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result?.error || 'Could not check sign-in attempts. Please retry.');
    }
  } finally {
    clearTimeout(timer);
  }
  return attempt();
}
