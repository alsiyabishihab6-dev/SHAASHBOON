import { Capacitor } from '@capacitor/core';

const NATIVE_BACKEND_ORIGIN =
  import.meta.env.VITE_API_BASE_URL ||
  'https://ais-pre-fo6hlmvnpcairpqapgqqpv-1006837147331.europe-west2.run.app';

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
 */
export function getWsUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (Capacitor.isNativePlatform()) {
    const base = NATIVE_BACKEND_ORIGIN.replace(/\/+$/, '');
    const wsBase = base.startsWith('https://')
      ? base.replace(/^https:/, 'wss:')
      : base.replace(/^http:/, 'ws:');
    return `${wsBase}${cleanPath}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${cleanPath}`;
}
