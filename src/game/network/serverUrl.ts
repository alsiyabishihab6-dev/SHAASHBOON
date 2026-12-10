import { Capacitor } from '@capacitor/core';

const CUSTOM_BACKEND_ORIGIN_KEY = 'shaashboon_custom_server_url_v1';

const ENV_BACKEND_ORIGIN = String(import.meta.env.VITE_API_BASE_URL || '').trim();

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

export function isPreviewAuthWalledOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host.startsWith('ais-dev-') || host.startsWith('ais-pre-');
  } catch {
    return false;
  }
}

function normalizeOriginUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return null;
  }
}

export function getCustomBackendOrigin(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CUSTOM_BACKEND_ORIGIN_KEY);
    if (!raw) return null;
    return normalizeOriginUrl(raw);
  } catch {
    return null;
  }
}

export function setCustomBackendOrigin(rawUrl: string | null): {
  ok: boolean;
  origin: string | null;
  errorAr?: string;
} {
  if (!rawUrl || !rawUrl.trim()) {
    try {
      localStorage.removeItem(CUSTOM_BACKEND_ORIGIN_KEY);
    } catch {
      // ignore storage failure
    }
    return { ok: true, origin: null };
  }
  const normalized = normalizeOriginUrl(rawUrl);
  if (!normalized) {
    return {
      ok: false,
      origin: null,
      errorAr: 'يرجى إدخال رابط خادم صحيح يبدأ بـ https:// أو http://',
    };
  }
  if (isPreviewAuthWalledOrigin(normalized)) {
    return {
      ok: false,
      origin: null,
      errorAr:
        'روابط معاينة AI Studio (ais-dev / ais-pre) محمية بتسجيل دخول ولا تعمل داخل APK. استخدم رابط الخادم العام المنشور.',
    };
  }
  try {
    localStorage.setItem(CUSTOM_BACKEND_ORIGIN_KEY, normalized);
  } catch {
    // ignore storage failure
  }
  return { ok: true, origin: normalized };
}

/**
 * Resolves the active backend origin for native Capacitor builds (never hardcodes dev/preview AI Studio URLs).
 */
export function getNativeBackendOrigin(): string | null {
  const custom = getCustomBackendOrigin();
  if (custom) return custom;
  const envUrl = normalizeOriginUrl(ENV_BACKEND_ORIGIN);
  if (!envUrl) return null;
  return envUrl;
}

export interface BackendHealthDiagnostic {
  reachable: boolean;
  authWalled: boolean;
  missingOrigin: boolean;
  statusCode: number;
  origin: string | null;
  errorAr?: string;
}

export async function checkBackendHealth(timeoutMs = 6000): Promise<BackendHealthDiagnostic> {
  const isNative = Capacitor.isNativePlatform();
  const origin = isNative
    ? getNativeBackendOrigin()
    : typeof window !== 'undefined'
      ? window.location.origin
      : null;

  if (isNative && !origin) {
    return {
      reachable: false,
      authWalled: false,
      missingOrigin: true,
      statusCode: 0,
      origin: null,
      errorAr:
        'لم يتم ضبط عنوان خادم اللعب الجماعي العام (VITE_API_BASE_URL) في نسخة APK. أضف رابط الخادم المنشور لإتاحة اللعب أونلاين.',
    };
  }

  if (isNative && origin && isPreviewAuthWalledOrigin(origin)) {
    return {
      reachable: false,
      authWalled: true,
      missingOrigin: false,
      statusCode: 302,
      origin,
      errorAr:
        'عنوان الخادم المضبوط هو رابط معاينة AI Studio مغلق بتسجيل دخول ولا يسمح باتصال تطبيق APK. استبدله برابط خادم عام.',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(getApiUrl('/api/health'), {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'ShaashboonClient',
      },
      signal: controller.signal,
    });

    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    const finalUrl = res.url || '';
    if (
      finalUrl.includes('__cookie_check') ||
      finalUrl.includes('accounts.google.com') ||
      ctype.includes('text/html')
    ) {
      return {
        reachable: false,
        authWalled: true,
        missingOrigin: false,
        statusCode: res.status || 302,
        origin,
        errorAr:
          'الخادم أعاد صفحة تحقق/تسجيل دخول (HTML) بدلاً من استجابة API. تأكد من أن الخادم عام بدون بوابة تسجيل دخول.',
      };
    }

    if (!res.ok) {
      return {
        reachable: false,
        authWalled: false,
        missingOrigin: false,
        statusCode: res.status,
        origin,
        errorAr: `خادم اللعب الجماعي أعاد رمز خطأ (${res.status}).`,
      };
    }

    const json = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    if (!json || json.ok !== true) {
      return {
        reachable: false,
        authWalled: false,
        missingOrigin: false,
        statusCode: res.status,
        origin,
        errorAr: 'استجابة خادم اللعب الجماعي غير صالحة.',
      };
    }

    return {
      reachable: true,
      authWalled: false,
      missingOrigin: false,
      statusCode: res.status,
      origin,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      reachable: false,
      authWalled: false,
      missingOrigin: false,
      statusCode: 0,
      origin,
      errorAr: isAbort
        ? 'انتهت مهلة الاتصال بخادم اللعب الجماعي — تحقق من سرعة الإنترنت أو حالة الخادم.'
        : 'تعذر الوصول إلى خادم اللعب الجماعي — تحقق من اتصال الإنترنت أو عنوان الخادم.',
    };
  } finally {
    window.clearTimeout(timer);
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
 * Resolves REST endpoint URLs: relative on web, or configured public origin inside Android Capacitor.
 */
export function getApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (Capacitor.isNativePlatform()) {
    const origin = getNativeBackendOrigin();
    if (!origin) return cleanPath;
    return `${origin.replace(/\/+$/, '')}${cleanPath}`;
  }
  return cleanPath;
}

/**
 * Resolves WebSocket endpoint URLs: same-origin on web, or configured public wss:// origin inside Android Capacitor.
 * Automatically attaches the in-memory guest session token if present so every arena socket is authenticated.
 */
export function getWsUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  let baseUrl: string;
  if (Capacitor.isNativePlatform()) {
    const origin = getNativeBackendOrigin();
    if (!origin) {
      throw new Error('لم يتم ضبط عنوان خادم الأونلاين العام لهذه النسخة.');
    }
    const base = origin.replace(/\/+$/, '');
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
