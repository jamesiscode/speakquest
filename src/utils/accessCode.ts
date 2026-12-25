export const ACCESS_CODE_STORAGE_KEY = 'speakquest_class_access_code_v1';
export const ADULT_SESSION_STORAGE_KEY = 'speakquest_adult_session_v1';

const DEFAULT_UNAUTHORIZED_MESSAGE =
  'Please unlock Parent / Adult Mode to use live AI or worksheet scanning tools.';

export class UnauthorizedAccessError extends Error {
  constructor(message = DEFAULT_UNAUTHORIZED_MESSAGE) {
    super(message);
    this.name = 'UnauthorizedAccessError';
  }
}

type UnauthorizedListener = (message: string) => void;

const unauthorizedListeners = new Set<UnauthorizedListener>();

// Default standalone student/child experience to Zero-AI Safe Mode unless unlocked by an adult session.
let zeroAiModeActive = true;
let activeAccessCode: string | null = loadSavedAccessCode();
let activeAdultSessionToken: string | null = loadSavedAdultSessionToken();

export function setSpeakQuestZeroAiActive(active: boolean): void {
  zeroAiModeActive = Boolean(active);
}

export function isSpeakQuestZeroAiActive(): boolean {
  return zeroAiModeActive;
}

export function loadSavedAdultSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(ADULT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: string; expiresAt?: number };
    if (
      typeof parsed.token === 'string' &&
      parsed.token.trim().length > 0 &&
      typeof parsed.expiresAt === 'number' &&
      Date.now() < parsed.expiresAt
    ) {
      return parsed.token.trim();
    }
    window.sessionStorage.removeItem(ADULT_SESSION_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

export function getAdultSessionToken(): string | null {
  return activeAdultSessionToken;
}

export function hasAdultSessionToken(): boolean {
  return Boolean(activeAdultSessionToken && activeAdultSessionToken.trim().length > 0);
}

export function setAdultSessionToken(token: string | null, expiresAt?: number): void {
  const cleaned = token ? token.trim() : '';
  activeAdultSessionToken = cleaned || null;
  if (typeof window === 'undefined') return;
  try {
    if (cleaned) {
      const ttl =
        typeof expiresAt === 'number' && Number.isFinite(expiresAt)
          ? expiresAt
          : Date.now() + 12 * 60 * 60 * 1000;
      window.sessionStorage.setItem(
        ADULT_SESSION_STORAGE_KEY,
        JSON.stringify({ token: cleaned, expiresAt: ttl }),
      );
    } else {
      window.sessionStorage.removeItem(ADULT_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearAdultSessionToken(): void {
  activeAdultSessionToken = null;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(ADULT_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function loadSavedAccessCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(ACCESS_CODE_STORAGE_KEY);
    return saved && saved.trim() ? saved.trim() : null;
  } catch {
    return null;
  }
}

export function getAccessCode(): string | null {
  return activeAccessCode;
}

export function hasAccessCode(): boolean {
  return Boolean(activeAccessCode && activeAccessCode.trim().length > 0);
}

export function setAccessCode(code: string, rememberDevice: boolean): void {
  const cleaned = code.trim();
  activeAccessCode = cleaned || null;
  if (typeof window === 'undefined') return;
  try {
    if (rememberDevice && cleaned) {
      window.localStorage.setItem(ACCESS_CODE_STORAGE_KEY, cleaned);
    } else {
      window.localStorage.removeItem(ACCESS_CODE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export function clearAccessCode(): void {
  activeAccessCode = null;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACCESS_CODE_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function getAccessCodeHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (activeAdultSessionToken) {
    headers.Authorization = `Bearer ${activeAdultSessionToken}`;
  }
  if (activeAccessCode) {
    headers['x-access-code'] = activeAccessCode;
  }
  return headers;
}

export function onUnauthorizedAccess(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function triggerUnauthorizedAccess(message = DEFAULT_UNAUTHORIZED_MESSAGE): void {
  clearAdultSessionToken();
  clearAccessCode();
  zeroAiModeActive = true;
  unauthorizedListeners.forEach((listener) => {
    try {
      listener(message);
    } catch {
      // Ignore listener errors
    }
  });
}

function getRequestPath(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.pathname;
  return input.url || '';
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const reqPath = getRequestPath(input);
  const isExempt = reqPath.includes('/api/health') || reqPath.includes('/api/adult-session');

  if (!isExempt && isSpeakQuestZeroAiActive()) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'AI features are disabled in Child Safe Mode (Zero AI).',
      }),
      {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }

  const headers = new Headers(init.headers);
  if (activeAdultSessionToken && !headers.has('authorization')) {
    headers.set('Authorization', `Bearer ${activeAdultSessionToken}`);
  }
  if (activeAccessCode && !headers.has('x-access-code')) {
    headers.set('x-access-code', activeAccessCode);
  }

  const response = await fetch(input, {
    ...init,
    headers,
  });

  if (response.status === 401 && !isExempt) {
    triggerUnauthorizedAccess(DEFAULT_UNAUTHORIZED_MESSAGE);
  }

  return response;
}
