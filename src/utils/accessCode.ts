export const ACCESS_CODE_STORAGE_KEY = 'speakquest_class_access_code_v1';

export class UnauthorizedAccessError extends Error {
  constructor(message = 'Please enter the current class code') {
    super(message);
    this.name = 'UnauthorizedAccessError';
  }
}

type UnauthorizedListener = (message: string) => void;

const unauthorizedListeners = new Set<UnauthorizedListener>();

let activeAccessCode: string | null = loadSavedAccessCode();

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
  return activeAccessCode ? { 'x-access-code': activeAccessCode } : {};
}

export function onUnauthorizedAccess(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function triggerUnauthorizedAccess(message = 'Please enter the current class code'): void {
  clearAccessCode();
  unauthorizedListeners.forEach((listener) => {
    try {
      listener(message);
    } catch {
      // Ignore listener errors
    }
  });
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (activeAccessCode) {
    headers.set('x-access-code', activeAccessCode);
  }

  const response = await fetch(input, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    triggerUnauthorizedAccess('Please enter the current class code');
  }

  return response;
}
