import auth from '@react-native-firebase/auth';
import appCheck from '@react-native-firebase/app-check';
import { BACKEND_URL } from '../constants';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const DEFAULT_TIMEOUT_MS = 30_000;

let activation: Promise<void> | undefined;

export function initializeAttestation() {
  if (!activation) {
    activation = Promise.resolve().then(() => {
      const provider = appCheck().newReactNativeFirebaseAppCheckProvider();
      provider.configure({
        android: { provider: __DEV__ ? 'debug' : 'playIntegrity' },
        apple: { provider: __DEV__ ? 'debug' : 'deviceCheck' },
      });
      return appCheck().initializeAppCheck({ provider, isTokenAutoRefreshEnabled: true });
    }).catch(error => {
      activation = undefined;
      throw error;
    });
  }
  return activation;
}

export async function getAppCheckToken(limited = false): Promise<string | null> {
  // Only OTP uses replay protection. Never reuse a limited token, even on retry.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const fetchToken = initializeAttestation().then(async () => {
      const result = limited ? await appCheck().getLimitedUseToken() : await appCheck().getToken(false);
      return result.token;
    });
    return await Promise.race([fetchToken, new Promise<null>(resolve => {
      timer = setTimeout(() => resolve(null), limited ? 12000 : 3000);
    })]);
  } catch {
    // The server decides whether missing attestation is allowed during rollout.
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function apiFetch(
  path: string,
  options: RequestInit = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  if (!path.startsWith('/api/') || path.includes('\\')) {
    throw new Error('Invalid backend path');
  }
  const user = auth().currentUser;
  if (!user) {
    throw new ApiError(401, 'Not authenticated');
  }

  return doFetch(false);

  async function doFetch(forceRefresh: boolean): Promise<Response> {
    if (!user) {
      throw new ApiError(401, 'Not authenticated');
    }

    // App Check resolves first, on its own short budget, so token latency can
    // never start — let alone trip — the request timeout below.
    const appCheckToken = await getAppCheckToken(path === '/api/auth/otp');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const idToken = await user.getIdToken(forceRefresh);
      // Identity is the Firebase ID token ONLY (golden rule 1); App Check is
      // best-effort. Bodies stay uncompressed, small JSON — never send
      // Content-Encoding or referenced-derived proxy headers.
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (appCheckToken) {
        headers['x-firebase-appcheck'] = appCheckToken;
      }
      Object.assign(headers, options.headers as Record<string, string> | undefined);
      headers.Authorization = `Bearer ${idToken}`;
      const response = await fetch(`${BACKEND_URL}${path}`, {
        ...options,
        signal: controller.signal,
        headers,
      });

      if (response.status === 401) {
        if (!forceRefresh) {
          return doFetch(true);
        }
        await auth().signOut();
        throw new ApiError(401, 'Session expired. Please log in again.');
      }

      return response;
    } finally {
      clearTimeout(timeout);
    }
  }
}

export interface ChatApiResult {
  status: number;
  body: any;
}

// Allow the three 9-second model attempts and some transport overhead.
const CHAT_STREAM_IDLE_TIMEOUT_MS = 35_000;

/**
 * POST /api/chat with streaming (§F).
 *
 * Sends `Accept: text/event-stream` and renders `{token}` events as they
 * arrive; the terminating `done` event supplies the FINAL text. A mid-stream
 * `{error, code}` is surfaced as a 503 so the caller applies Issue 8's
 * cooldown rules. If the backend answers with plain JSON the same call
 * degrades to the documented non-stream contract.
 *
 * Identity and App Check handling matches apiFetch (fresh App Check token,
 * one forced ID-token refresh on 401, then a real sign-out). Bodies stay
 * uncompressed and no proxy headers are ever set.
 */
export async function sendChatMessage(
  payload: Record<string, unknown>,
  onToken?: (token: string) => void,
  signal?: AbortSignal,
): Promise<ChatApiResult> {
  const user = auth().currentUser;
  if (!user) throw new ApiError(401, 'Not authenticated');

  let result = await attempt(false);
  // A second connection may arrive while the first is still finishing.
  // Poll the same turn with backoff, never submit a new ID or retry a 429.
  for (const delay of [1000, 2000, 4000, 8000, 12000, 14000]) {
    if (result.status !== 409 || result.body?.code !== 'turn_pending') break;
    await new Promise<void>((resolve, reject) => {
      const cancel = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
        reject(new Error('Chat request aborted'));
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', cancel);
        resolve();
      }, delay);
      if (signal?.aborted) cancel();
      else signal?.addEventListener('abort', cancel);
    });
    result = await attempt(false);
  }
  return result;

  async function attempt(forceRefresh: boolean): Promise<ChatApiResult> {
    if (!user) throw new ApiError(401, 'Not authenticated');
    if (signal?.aborted) throw new Error('Chat request aborted');
    // These are independent. Bound token refresh even before the XHR exists.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancel: () => void = () => {};
    const [appCheckToken, idToken] = await Promise.race([
      Promise.all([getAppCheckToken(), user.getIdToken(forceRefresh)]),
      new Promise<never>((_, reject) => {
        cancel = () => reject(new Error('Chat request aborted'));
        signal?.addEventListener('abort', cancel);
        timer = setTimeout(() => reject(new Error('Sign-in refresh timeout')), 15000);
      }),
    ]).finally(() => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
    });
    if (auth().currentUser?.uid !== user.uid) throw new ApiError(401, 'Session changed');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    };
    if (appCheckToken) headers['x-firebase-appcheck'] = appCheckToken;
    headers.Authorization = `Bearer ${idToken}`;

    const result = await postStream(`${BACKEND_URL}/api/chat`, JSON.stringify(payload), headers, onToken, signal,
      typeof payload.turnId === 'string');
    if (result.status === 401) {
      if (!forceRefresh) return attempt(true);
      await auth().signOut();
      throw new ApiError(401, 'Session expired. Please log in again.');
    }
    return result;
  }
}

function postStream(
  url: string,
  body: string,
  headers: Record<string, string>,
  onToken?: (token: string) => void,
  signal?: AbortSignal,
  requireCompletion = false,
): Promise<ChatApiResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let consumed = 0;
    let buffer = '';
    let dataLines: string[] = [];
    let accumulated = '';
    let donePayload: any = null;
    let streamError: any = null;
    let sawSse = false;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;

    const clearIdle = () => {
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
    };
    const bumpIdle = () => {
      clearIdle();
      idleTimer = setTimeout(() => {
        // Native abort may reset readyState without ever reaching DONE.
        finish(() => reject(new Error('Chat stream timeout')));
        try {
          xhr.abort();
        } catch {}
      }, CHAT_STREAM_IDLE_TIMEOUT_MS);
    };
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearIdle();
      signal?.removeEventListener('abort', cancel);
      fn();
    };
    const cancel = () => {
      finish(() => reject(new Error('Chat request aborted')));
      try { xhr.abort(); } catch {}
    };
    if (signal?.aborted) return cancel();
    signal?.addEventListener('abort', cancel);

    const dispatch = (payload: string) => {
      if (payload === '[DONE]') return;
      let parsed: any;
      try {
        parsed = JSON.parse(payload);
      } catch {
        return;
      }
      if (parsed?.error) {
        streamError = parsed;
        return;
      }
      if (typeof parsed?.token === 'string') {
        accumulated += parsed.token;
        onToken?.(parsed.token);
        return;
      }
      if (parsed?.done === true) {
        donePayload = parsed;
      }
    };

    const consume = () => {
      const text = typeof xhr.responseText === 'string' ? xhr.responseText : '';
      if (text.length <= consumed) return;
      // Keep incomplete prefixes (e.g. "da" then "ta:") until the format is clear.
      if (!sawSse && !/^\s*(data:|:)/.test(text)) return;
      const chunk = text.slice(consumed);
      consumed = text.length;
      sawSse = true;
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line === '') {
          if (dataLines.length > 0) dispatch(dataLines.join('\n'));
          dataLines = [];
          continue;
        }
        if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
    };

    const handleProgress = () => {
      if (settled) return;
      bumpIdle();
      consume();
    };

    xhr.onprogress = handleProgress;
    xhr.onreadystatechange = () => {
      if (settled) return;
      if (xhr.readyState === 3) {
        handleProgress();
        return;
      }
      if (xhr.readyState !== 4) return;
      handleProgress();
      if (dataLines.length > 0) {
        dispatch(dataLines.join('\n'));
        dataLines = [];
      }

      const status = xhr.status;
      const fullText = typeof xhr.responseText === 'string' ? xhr.responseText : '';
      if (status === 0) {
        finish(() => reject(new Error('Network request failed')));
        return;
      }
      if (status < 200 || status >= 300) {
        let parsedBody: any;
        try {
          parsedBody = fullText ? JSON.parse(fullText) : {};
        } catch {
          parsedBody = {};
        }
        finish(() => resolve({ status, body: parsedBody }));
        return;
      }
      if (sawSse) {
        if (streamError) {
          // Mid-stream failure: quota was not charged for a delivered reply.
          finish(() => resolve({ status: 503, body: streamError }));
          return;
        }
        if (requireCompletion && !donePayload) {
          finish(() => reject(new Error('Network request failed: incomplete reply')));
          return;
        }
        const reply = typeof donePayload?.reply === 'string' ? donePayload.reply : accumulated;
        finish(() => resolve({ status: 200, body: donePayload ? { ...donePayload, reply } : { reply } }));
        return;
      }
      let parsedBody: any;
      try {
        parsedBody = fullText ? JSON.parse(fullText) : {};
      } catch {
        parsedBody = {};
      }
      finish(() => resolve({ status, body: parsedBody }));
    };
    xhr.onerror = () => finish(() => reject(new Error('Network request failed')));
    xhr.onabort = () => finish(() => reject(new Error('Chat request aborted')));
    xhr.ontimeout = () => finish(() => reject(new Error('Network request failed')));

    try {
      xhr.open('POST', url);
      Object.entries(headers).forEach(([key, value]) => xhr.setRequestHeader(key, value));
      bumpIdle();
      xhr.send(body);
    } catch (e) {
      finish(() => reject(e as Error));
    }
  });
}
