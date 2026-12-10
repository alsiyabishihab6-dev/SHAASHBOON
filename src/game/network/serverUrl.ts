import { Capacitor } from '@capacitor/core';

const NATIVE_BACKEND_ORIGIN =
  import.meta.env.VITE_API_BASE_URL ||
  'https://ais-pre-fo6hlmvnpcairpqapgqqpv-1006837147331.europe-west2.run.app';

let sessionTokenGetter: () => string | null = () => null;

export function setSessionTokenGetter(getter: () => string | null): void {
  sessionTokenGetter = getter;
}

export function getCurrentSessionToken(): string | null {
  try {
    return sessionTokenGetter();
  } catch {
    return null;
  }
}

export function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'ShaashboonClient',
    ...(extra ?? {}),
  };
  const token = getCurrentSessionToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const mergedHeaders = new Headers(init.headers);
  if (!mergedHeaders.has('X-Requested-With')) {
    mergedHeaders.set('X-Requested-With', 'ShaashboonClient');
  }
  const token = getCurrentSessionToken();
  if (token && !mergedHeaders.has('Authorization')) {
    mergedHeaders.set('Authorization', `Bearer ${token}`);
  }
  if (typeof init.body === 'string' && !mergedHeaders.has('Content-Type')) {
    mergedHeaders.set('Content-Type', 'application/json');
  }

  return fetch(getApiUrl(path), {
    ...init,
    credentials: 'include',
    headers: mergedHeaders,
  });
}

/**
 * Resolves REST endpoint URLs: relative on web, or remote Cloud Run origin inside Android Capacitor.
 */
export function getApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (Capacitor.isNativePlatform()) {
    return `${NATIVE_BACKEND_ORIGIN.replace(/\/+$/, '')}${cleanPath}`;
  }
  return cleanPath;
}

/**
 * Resolves WebSocket endpoint URLs: same-origin on web, or remote wss:// origin inside Android Capacitor.
 * Automatically attaches the in-memory guest session token if present so every arena socket is authenticated.
 */
export function getWsUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  let baseUrl: string;
  if (Capacitor.isNativePlatform()) {
    const base = NATIVE_BACKEND_ORIGIN.replace(/\/+$/, '');
    const wsBase = base.startsWith('https://')
      ? base.replace(/^https:/, 'wss:')
      : base.replace(/^http:/, 'ws:');
    baseUrl = `${wsBase}${cleanPath}`;
  } else {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    baseUrl = `${proto}//${window.location.host}${cleanPath}`;
  }

  const token = getCurrentSessionToken();
  if (!token) return baseUrl;
  const separator = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${separator}token=${encodeURIComponent(token)}`;
}
