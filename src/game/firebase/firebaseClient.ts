import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithCredential,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { getApiUrl } from '../network/serverUrl';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';
import { FpsFriendEntry, FpsFriendRequest, SaveData } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {});
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

void testFirestoreConnection();

export interface CloudUserAccount {
  uid: string;
  username: string;
  playerId?: string;
  email?: string;
  coins: number;
  highestUnlockedLevel: number;
  selectedCharacterId: string;
  accountAvatarId?: string;
  purchasedCharacters: string[];
  totalEnemiesDefeated: number;
  totalBossesDefeated: number;
  totalSecretsFound: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

const PLAYER_ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateDeterministicPlayerId(uid: string, salt = 0): string {
  let h1 = 0x811c9dc5 ^ salt;
  let h2 = 0x9e3779b9 + salt * 131;
  const seed = `${uid}#${salt}#SXF4`;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  let code = '';
  let comb = (BigInt(h1) << 32n) | BigInt(h2);
  const base = BigInt(PLAYER_ID_ALPHABET.length);
  for (let i = 0; i < 6; i++) {
    code += PLAYER_ID_ALPHABET[Number(comb % base)];
    comb /= base;
  }
  return `JAF-${code}`;
}

async function findAvailablePlayerId(uid: string): Promise<string> {
  for (let salt = 0; salt < 12; salt++) {
    const candidate = generateDeterministicPlayerId(uid, salt);
    const snap = await getDoc(doc(db, 'playerIds', candidate));
    if (!snap.exists() || snap.data()?.uid === uid) {
      return candidate;
    }
  }
  return generateDeterministicPlayerId(`${uid}_${Date.now()}`, 99);
}

export async function ensurePlayerIdClaim(user: User, username: string): Promise<string> {
  const cleanName = username.trim().slice(0, 24) || 'الناجي';
  const userRef = doc(db, 'users', user.uid);
  const userPath = `users/${user.uid}`;
  try {
    const userSnap = await getDoc(userRef);
    const existingPid = userSnap.exists() ? (userSnap.data()?.playerId as string | undefined) : undefined;
    if (existingPid && /^JAF-[A-Z0-9]{6}$/.test(existingPid)) {
      const pidRef = doc(db, 'playerIds', existingPid);
      const pidSnap = await getDoc(pidRef);
      if (!pidSnap.exists()) {
        await setDoc(pidRef, {
          uid: user.uid,
          playerId: existingPid,
          username: cleanName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (pidSnap.data()?.uid === user.uid && pidSnap.data()?.username !== cleanName) {
        await updateDoc(pidRef, {
          username: cleanName,
          updatedAt: serverTimestamp(),
        });
      }
      return existingPid;
    }

    const pid = await findAvailablePlayerId(user.uid);
    const pidRef = doc(db, 'playerIds', pid);
    const pidSnap = await getDoc(pidRef);
    if (userSnap.exists()) {
      const batch = writeBatch(db);
      if (!pidSnap.exists()) {
        batch.set(pidRef, {
          uid: user.uid,
          playerId: pid,
          username: cleanName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(userRef, {
        playerId: pid,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
    return pid;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function normalizeUsernameKey(username: string): string {
  const trimmed = username.trim().toLowerCase();
  const ascii = trimmed.replace(/[^a-z0-9_\-]/g, '');
  if (ascii.length >= 2 && ascii.length <= 64) {
    return `u_${ascii}`;
  }
  // Safe deterministic hex key for Arabic/Unicode usernames matching ^[a-zA-Z0-9_\-]+$
  let hex = 'uh_';
  for (let i = 0; i < trimmed.length && hex.length < 110; i++) {
    hex += trimmed.charCodeAt(i).toString(16);
  }
  return hex;
}

export type AuthReturnTarget = 'online' | 'harb' | 'chains_friends' | 'menu';

const PENDING_AUTH_TARGET_KEY = 'shaashboon_pending_auth_target';
const WEB_REDIR_PENDING_KEY = 'shaashboon_web_redirect_pending';
const WEB_REDIR_RESULT_KEY = 'shaashboon_web_redirect_result';
const WEB_POPUP_MSG_KEY = 'shaashboon_oauth_popup_msg';

function randomAuthHex(byteCount = 16): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function decodeGoogleJwtNonce(idToken: string): string | null {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return null;
    const padded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const json = atob(padded + '='.repeat(padLen));
    const parsed = JSON.parse(json) as { nonce?: string };
    return typeof parsed.nonce === 'string' ? parsed.nonce : null;
  } catch {
    return null;
  }
}

export function setPendingAuthReturnTarget(target: AuthReturnTarget): void {
  try {
    sessionStorage.setItem(PENDING_AUTH_TARGET_KEY, target);
  } catch {
    // Ignore storage restriction
  }
}

export function consumeAuthReturnTarget(): AuthReturnTarget | null {
  try {
    const raw = sessionStorage.getItem(PENDING_AUTH_TARGET_KEY);
    sessionStorage.removeItem(PENDING_AUTH_TARGET_KEY);
    if (raw === 'online' || raw === 'harb' || raw === 'chains_friends' || raw === 'menu') {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export function formatFirebaseAuthErrorAr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('popup-closed-by-user') || msg.includes('تم إلغاء') || msg.includes('تم إغلاق')) {
    return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
  }
  if (msg.includes('popup-blocked')) {
    return 'المتصفح حجب نافذة Google، يرجى السماح بالنوافذ المنبثقة أو المحاولة مرة أخرى.';
  }
  if (
    msg.includes('unauthorized-domain') ||
    msg.includes('operation-not-supported') ||
    msg.includes('bad-request') ||
    msg.includes('requested action is invalid')
  ) {
    return Capacitor.isNativePlatform()
      ? 'تعذر إكمال تسجيل الدخول عبر متصفح الهاتف، تحقق من اتصال الخادم والمحاولة مجدداً.'
      : 'هذا النطاق (مثل localhost) غير مضاف في Authorized Domains داخل Firebase Console. افتح اللعبة عبر رابط الخادم المعتمد أو أضف النطاق.';
  }
  if (msg.includes('network-request-failed') || msg.includes('Failed to fetch')) {
    return 'تعذر الاتصال بخدمة Google، تحقق من اتصال الإنترنت.';
  }
  return msg;
}

export async function consumeAuthRedirectResult(): Promise<User | null> {
  try {
    const rawPending = sessionStorage.getItem(WEB_REDIR_PENDING_KEY);
    const rawResult = sessionStorage.getItem(WEB_REDIR_RESULT_KEY);
    if (rawPending && rawResult) {
      sessionStorage.removeItem(WEB_REDIR_PENDING_KEY);
      sessionStorage.removeItem(WEB_REDIR_RESULT_KEY);
      const pending = JSON.parse(rawPending) as { state?: string; nonce?: string };
      const result = JSON.parse(rawResult) as { state?: string; idToken?: string; error?: string };
      if (result.error) {
        throw new Error(result.error);
      }
      if (
        result.idToken &&
        pending.state &&
        result.state === pending.state &&
        decodeGoogleJwtNonce(result.idToken) === pending.nonce
      ) {
        const cred = GoogleAuthProvider.credential(result.idToken);
        const signedIn = await signInWithCredential(auth, cred);
        return signedIn.user;
      }
    }
  } catch (err) {
    console.warn('Same-origin redirect sign-in check:', formatFirebaseAuthErrorAr(err));
  }

  try {
    const res = await getRedirectResult(auth);
    return res?.user ?? null;
  } catch (err) {
    console.warn('Redirect sign-in check:', formatFirebaseAuthErrorAr(err));
    return null;
  }
}

async function signInNativeCapacitorGoogle(returnTarget: AuthReturnTarget): Promise<User> {
  const startRes = await fetch(getApiUrl('/api/auth/native/start'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnTarget }),
  });
  if (!startRes.ok) {
    throw new Error('تعذر بدء جلسة تسجيل الدخول عبر الخادم، تأكد من تحديث الخادم واتصال الإنترنت.');
  }

  const startData = (await startRes.json()) as {
    sessionId: string;
    claimSecret: string;
    authUrl: string;
  };
  if (!startData?.sessionId || !startData?.claimSecret || !startData?.authUrl) {
    throw new Error('استجابة خادم المصادقة غير مكتملة.');
  }

  return await new Promise<User>((resolve, reject) => {
    let settled = false;
    let claiming = false;
    let pollTimer: number | null = null;
    let timeoutTimer: number | null = null;
    let finishGraceTimer: number | null = null;
    const handles: Array<{ remove: () => Promise<void> }> = [];

    const cleanup = () => {
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (timeoutTimer !== null) window.clearTimeout(timeoutTimer);
      if (finishGraceTimer !== null) window.clearTimeout(finishGraceTimer);
      for (const h of handles) {
        void h.remove().catch(() => {});
      }
    };

    const failWith = (msg: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      void Browser.close().catch(() => {});
      reject(new Error(msg));
    };

    const tryClaim = async (fromBrowserFinished = false) => {
      if (settled || claiming) return;
      claiming = true;
      try {
        const res = await fetch(getApiUrl('/api/auth/native/claim'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: startData.sessionId,
            claimSecret: startData.claimSecret,
          }),
        });
        if (!res.ok) {
          if (fromBrowserFinished) failWith('تعذر التحقق من جلسة تسجيل الدخول.');
          return;
        }
        const data = (await res.json()) as {
          status: 'pending' | 'ready' | 'expired' | 'error';
          idToken?: string;
          error?: string;
        };
        if (settled) return;

        if (data.status === 'ready' && data.idToken) {
          settled = true;
          cleanup();
          void Browser.close().catch(() => {});
          try {
            const cred = GoogleAuthProvider.credential(data.idToken);
            const signedIn = await signInWithCredential(auth, cred);
            resolve(signedIn.user);
          } catch (authErr) {
            reject(new Error(formatFirebaseAuthErrorAr(authErr)));
          }
          return;
        }
        if (data.status === 'error' || data.status === 'expired') {
          failWith(data.error ? formatFirebaseAuthErrorAr(data.error) : 'انتهت صلاحية جلسة تسجيل الدخول، حاول مجدداً.');
          return;
        }
        if (fromBrowserFinished && data.status === 'pending') {
          failWith('تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.');
        }
      } catch {
        if (fromBrowserFinished) {
          failWith('تعذر الاتصال بالخادم لإتمام تسجيل الدخول.');
        }
      } finally {
        claiming = false;
      }
    };

    void (async () => {
      try {
        const hUrl = await CapApp.addListener('appUrlOpen', ({ url }) => {
          if (url && url.startsWith('com.shaashboon.game://auth-callback')) {
            void Browser.close().catch(() => {});
            void tryClaim(false);
          }
        });
        handles.push(hUrl);

        const hState = await CapApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) {
            void tryClaim(false);
          }
        });
        handles.push(hState);

        const hBrowser = await Browser.addListener('browserFinished', () => {
          if (finishGraceTimer !== null) window.clearTimeout(finishGraceTimer);
          finishGraceTimer = window.setTimeout(() => {
            void tryClaim(true);
          }, 900);
        });
        handles.push(hBrowser);

        pollTimer = window.setInterval(() => {
          void tryClaim(false);
        }, 1200);

        timeoutTimer = window.setTimeout(() => {
          failWith('انتهت مهلة تسجيل الدخول عبر Google، يرجى المحاولة مرة أخرى.');
        }, 180_000);

        await Browser.open({
          url: startData.authUrl,
          presentationStyle: 'popover',
        });
      } catch {
        failWith('تعذر فتح متصفح تسجيل الدخول عبر Google.');
      }
    })();
  });
}

async function signInSameOriginGoogleOAuth(returnTarget: AuthReturnTarget): Promise<User> {
  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!clientId) {
    throw new Error('إعداد OAuth Client ID غير متوفر.');
  }
  const host = window.location.hostname;
  if (window.location.protocol !== 'https:' || host === 'localhost' || host === '127.0.0.1') {
    throw new Error(
      'تسجيل دخول Google على localhost يتطلب إضافته في Firebase Authorized Domains أو فتح اللعبة من رابط الخادم المعتمد.'
    );
  }

  const redirectUri = `${window.location.origin}/__/auth/handler`;
  const nonce = randomAuthHex(16);
  const popupState = `web_popup_${randomAuthHex(14)}`;
  const buildOAuthUrl = (stateVal: string) =>
    `https://accounts.google.com/o/oauth2/auth` +
    `?response_type=id_token` +
    `&client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&scope=${encodeURIComponent('openid email profile')}` +
    `&nonce=${encodeURIComponent(nonce)}` +
    `&state=${encodeURIComponent(stateVal)}` +
    `&prompt=select_account`;

  try {
    localStorage.removeItem(WEB_POPUP_MSG_KEY);
  } catch {
    // Ignore
  }

  const popup = window.open(
    buildOAuthUrl(popupState),
    'shaashboon_google_oauth',
    'width=500,height=660,menubar=no,toolbar=no,location=yes,status=no'
  );

  if (!popup || popup.closed) {
    if (window.self === window.top) {
      const redirState = `web_redir_${randomAuthHex(14)}`;
      try {
        sessionStorage.setItem(WEB_REDIR_PENDING_KEY, JSON.stringify({ state: redirState, nonce }));
        setPendingAuthReturnTarget(returnTarget);
      } catch {
        // Ignore
      }
      window.location.href = buildOAuthUrl(redirState);
      return await new Promise<User>(() => {});
    }
    throw new Error('المتصفح حجب نافذة Google، يرجى السماح بالنوافذ المنبثقة ثم المحاولة مرة أخرى.');
  }

  return await new Promise<User>((resolve, reject) => {
    let settled = false;
    let bc: BroadcastChannel | null = null;
    let pollTimer: number | null = null;
    let closedGraceTimer: number | null = null;

    const cleanup = () => {
      window.removeEventListener('message', onMsg);
      window.removeEventListener('storage', onStorage);
      if (bc) bc.close();
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (closedGraceTimer !== null) window.clearTimeout(closedGraceTimer);
    };

    const handlePayload = async (data: {
      type?: string;
      state?: string;
      idToken?: string;
      error?: string;
    }) => {
      if (settled || data?.type !== 'shaashboon_google_oauth' || data.state !== popupState) return;
      settled = true;
      cleanup();
      try {
        localStorage.removeItem(WEB_POPUP_MSG_KEY);
      } catch {
        // Ignore
      }
      try {
        popup.close();
      } catch {
        // Ignore
      }
      if (data.error || !data.idToken) {
        reject(new Error('تم إلغاء تسجيل الدخول عبر Google.'));
        return;
      }
      if (decodeGoogleJwtNonce(data.idToken) !== nonce) {
        reject(new Error('تعذر التحقق من أمان رمز تسجيل الدخول.'));
        return;
      }
      try {
        const cred = GoogleAuthProvider.credential(data.idToken);
        const res = await signInWithCredential(auth, cred);
        resolve(res.user);
      } catch (err) {
        reject(new Error(formatFirebaseAuthErrorAr(err)));
      }
    };

    const onMsg = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      void handlePayload(ev.data as { type?: string; state?: string; idToken?: string; error?: string });
    };

    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== WEB_POPUP_MSG_KEY || !ev.newValue) return;
      try {
        void handlePayload(
          JSON.parse(ev.newValue) as { type?: string; state?: string; idToken?: string; error?: string }
        );
      } catch {
        // Ignore
      }
    };

    window.addEventListener('message', onMsg);
    window.addEventListener('storage', onStorage);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('shaashboon_google_oauth');
        bc.onmessage = (ev) => {
          void handlePayload(ev.data as { type?: string; state?: string; idToken?: string; error?: string });
        };
      }
    } catch {
      bc = null;
    }

    pollTimer = window.setInterval(() => {
      if (settled) return;
      try {
        const raw = localStorage.getItem(WEB_POPUP_MSG_KEY);
        if (raw) {
          void handlePayload(
            JSON.parse(raw) as { type?: string; state?: string; idToken?: string; error?: string }
          );
          return;
        }
      } catch {
        // Ignore
      }
      if (popup.closed && closedGraceTimer === null) {
        closedGraceTimer = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            cleanup();
            reject(new Error('تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.'));
          }
        }, 700);
      }
    }, 300);
  });
}

export async function signInWithGooglePopup(returnTarget: AuthReturnTarget = 'online'): Promise<User> {
  if (Capacitor.isNativePlatform()) {
    return signInNativeCapacitorGoogle(returnTarget);
  }

  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'auth/popup-closed-by-user') {
      throw new Error(formatFirebaseAuthErrorAr(err));
    }
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/unauthorized-domain' ||
      code === 'auth/bad-request' ||
      code === 'auth/web-storage-unsupported' ||
      code === 'auth/internal-error' ||
      msg.includes('requested action is invalid')
    ) {
      return signInSameOriginGoogleOAuth(returnTarget);
    }
    throw new Error(formatFirebaseAuthErrorAr(err));
  }
}

export async function signOutAccount(): Promise<void> {
  try {
    sessionStorage.removeItem(PENDING_AUTH_TARGET_KEY);
    sessionStorage.removeItem(WEB_REDIR_PENDING_KEY);
    sessionStorage.removeItem(WEB_REDIR_RESULT_KEY);
    localStorage.removeItem(WEB_POPUP_MSG_KEY);
  } catch {
    // Ignore
  }
  await signOut(auth);
}

export async function fetchCloudAccount(uid: string): Promise<CloudUserAccount | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as CloudUserAccount;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function registerOrUpdateUsernameAndSave(
  user: User,
  username: string,
  localSave: SaveData
): Promise<CloudUserAccount> {
  const cleanName = username.trim().slice(0, 24);
  if (cleanName.length < 2) {
    throw new Error('يجب أن يتكون اسم المستخدم من حرفين على الأقل.');
  }

  const key = normalizeUsernameKey(cleanName);
  const usernamePath = `usernames/${key}`;
  try {
    const existingClaim = await getDoc(doc(db, 'usernames', key));
    if (existingClaim.exists()) {
      const ownerUid = existingClaim.data()?.uid as string | undefined;
      if (ownerUid && ownerUid !== user.uid) {
        throw new Error('اسم المستخدم محجوز للاعب آخر، اختر اسماً مختلفاً.');
      }
      await updateDoc(doc(db, 'usernames', key), {
        username: cleanName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'usernames', key), {
        uid: user.uid,
        username: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('محجوز')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, usernamePath);
  }

  const userPath = `users/${user.uid}`;
  const boundedChars = localSave.purchasedCharacters.slice(0, 60);
  if (boundedChars.length === 0) boundedChars.push('mc_flame_hood');
  const avatarId = (localSave.accountAvatarId || localSave.selectedCharacterId || 'mc_flame_hood').slice(0, 40);

  try {
    const existingUser = await getDoc(doc(db, 'users', user.uid));
    if (existingUser.exists()) {
      const prev = existingUser.data() as CloudUserAccount;
      const mergedChars = Array.from(
        new Set([...(prev.purchasedCharacters || []), ...boundedChars])
      ).slice(0, 60);
      const assignedPid =
        prev.playerId && /^JAF-[A-Z0-9]{6}$/.test(prev.playerId)
          ? prev.playerId
          : await findAvailablePlayerId(user.uid);
      const nextPayload = {
        username: cleanName,
        playerId: assignedPid,
        email: (user.email ?? '').slice(0, 128),
        coins: Math.max(prev.coins ?? 0, localSave.coins),
        highestUnlockedLevel: Math.max(prev.highestUnlockedLevel ?? 1, localSave.highestUnlockedLevel),
        selectedCharacterId: localSave.selectedCharacterId.slice(0, 40),
        accountAvatarId: avatarId,
        purchasedCharacters: mergedChars,
        totalEnemiesDefeated: Math.max(prev.totalEnemiesDefeated ?? 0, localSave.totalEnemiesDefeated),
        totalBossesDefeated: Math.max(prev.totalBossesDefeated ?? 0, localSave.totalBossesDefeated ?? 0),
        totalSecretsFound: Math.max(prev.totalSecretsFound ?? 0, localSave.totalSecretsFound),
        updatedAt: serverTimestamp(),
      };
      const pidRef = doc(db, 'playerIds', assignedPid);
      const pidSnap = await getDoc(pidRef);
      const batch = writeBatch(db);
      if (!pidSnap.exists()) {
        batch.set(pidRef, {
          uid: user.uid,
          playerId: assignedPid,
          username: cleanName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (pidSnap.data()?.uid === user.uid) {
        batch.update(pidRef, {
          username: cleanName,
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'users', user.uid), nextPayload);
      await batch.commit();
      const refreshed = await getDoc(doc(db, 'users', user.uid));
      return refreshed.data() as CloudUserAccount;
    } else {
      const assignedPid = await findAvailablePlayerId(user.uid);
      const pidRef = doc(db, 'playerIds', assignedPid);
      const pidSnap = await getDoc(pidRef);
      const batch = writeBatch(db);
      if (!pidSnap.exists()) {
        batch.set(pidRef, {
          uid: user.uid,
          playerId: assignedPid,
          username: cleanName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'users', user.uid), {
        uid: user.uid,
        username: cleanName,
        playerId: assignedPid,
        email: (user.email ?? '').slice(0, 128),
        coins: Math.min(10000000, Math.max(0, localSave.coins)),
        highestUnlockedLevel: Math.min(100, Math.max(1, localSave.highestUnlockedLevel)),
        selectedCharacterId: localSave.selectedCharacterId.slice(0, 40),
        accountAvatarId: avatarId,
        purchasedCharacters: boundedChars,
        totalEnemiesDefeated: Math.max(0, localSave.totalEnemiesDefeated),
        totalBossesDefeated: Math.max(0, localSave.totalBossesDefeated ?? 0),
        totalSecretsFound: Math.max(0, localSave.totalSecretsFound),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      const created = await getDoc(doc(db, 'users', user.uid));
      return created.data() as CloudUserAccount;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function syncCloudProgress(
  user: User,
  username: string,
  localSave: SaveData
): Promise<void> {
  const userPath = `users/${user.uid}`;
  const boundedChars = localSave.purchasedCharacters.slice(0, 60);
  if (boundedChars.length === 0) boundedChars.push('mc_flame_hood');
  const avatarId = (localSave.accountAvatarId || localSave.selectedCharacterId || 'mc_flame_hood').slice(0, 40);
  try {
    const existingUser = await getDoc(doc(db, 'users', user.uid));
    if (!existingUser.exists()) return;
    await updateDoc(doc(db, 'users', user.uid), {
      username: username.trim().slice(0, 24),
      email: (user.email ?? '').slice(0, 128),
      coins: Math.min(10000000, Math.max(0, localSave.coins)),
      highestUnlockedLevel: Math.min(100, Math.max(1, localSave.highestUnlockedLevel)),
      selectedCharacterId: localSave.selectedCharacterId.slice(0, 40),
      accountAvatarId: avatarId,
      purchasedCharacters: boundedChars,
      totalEnemiesDefeated: Math.max(0, localSave.totalEnemiesDefeated),
      totalBossesDefeated: Math.max(0, localSave.totalBossesDefeated ?? 0),
      totalSecretsFound: Math.max(0, localSave.totalSecretsFound),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function lookupRegisteredPlayerByUsername(
  queryName: string
): Promise<{ uid: string; username: string } | null> {
  const cleanName = queryName.trim().slice(0, 24);
  if (cleanName.length < 2) return null;
  const key = normalizeUsernameKey(cleanName);
  try {
    const snap = await getDoc(doc(db, 'usernames', key));
    if (!snap.exists()) return null;
    const data = snap.data() as { uid?: string; username?: string };
    if (!data?.uid || !data?.username) return null;
    return { uid: data.uid, username: data.username };
  } catch {
    return null;
  }
}

export async function lookupPlayerByIdOrUsername(
  queryInput: string
): Promise<{ uid: string; username: string; playerId?: string } | null> {
  let clean = queryInput.trim();
  if (clean.startsWith('JAFARITO_ADD:')) {
    clean = clean.slice('JAFARITO_ADD:'.length).trim();
  }
  if (clean.startsWith('@')) clean = clean.slice(1).trim();
  const upperPid = clean.toUpperCase();
  if (/^JAF-[A-Z0-9]{6}$/.test(upperPid)) {
    try {
      const snap = await getDoc(doc(db, 'playerIds', upperPid));
      if (!snap.exists()) return null;
      const data = snap.data() as { uid?: string; username?: string; playerId?: string };
      if (!data?.uid || !data?.username) return null;
      return { uid: data.uid, username: data.username, playerId: data.playerId ?? upperPid };
    } catch {
      return null;
    }
  }
  return lookupRegisteredPlayerByUsername(clean);
}

export interface FriendWithAvatar extends FpsFriendEntry {
  characterId?: string;
}

export async function sendFriendRequest(
  user: User,
  fromUsername: string,
  fromCharacterId: string,
  targetUsernameOrId: string
): Promise<{ toUid: string; toUsername: string }> {
  const cleanFrom = fromUsername.trim().slice(0, 24);
  if (cleanFrom.length < 2) {
    throw new Error('قم بتسجيل اسمك أولاً قبل إرسال طلبات الصداقة.');
  }
  const target = await lookupPlayerByIdOrUsername(targetUsernameOrId);
  if (!target) {
    throw new Error('لم يتم العثور على لاعب مسجل بهذا الاسم أو المعرّف.');
  }
  if (target.uid === user.uid) {
    throw new Error('لا يمكنك إضافة نفسك كصديق.');
  }

  const existingFriend = await getDoc(doc(db, 'users', user.uid, 'friends', target.uid));
  if (existingFriend.exists()) {
    throw new Error(`${target.username} موجود بالفعل في قائمة أصدقائك!`);
  }

  const reverseId = `${target.uid}_${user.uid}`;
  const reverseRef = doc(db, 'friendRequests', reverseId);
  try {
    const reverseSnap = await getDoc(reverseRef);
    if (reverseSnap.exists() && reverseSnap.data()?.status === 'pending') {
      throw new Error(`${target.username} أرسل لك طلباً بالفعل — اقبله من تبويب الطلبات الواردة!`);
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('الواردة')) throw err;
  }

  const requestId = `${user.uid}_${target.uid}`;
  const reqRef = doc(db, 'friendRequests', requestId);
  const path = `friendRequests/${requestId}`;
  try {
    const existingReq = await getDoc(reqRef);
    if (existingReq.exists()) {
      const st = existingReq.data()?.status;
      if (st === 'pending') {
        throw new Error(`طلب الصداقة مُرسل بالفعل إلى ${target.username}.`);
      }
      await deleteDoc(reqRef);
    }
    await setDoc(reqRef, {
      fromUid: user.uid,
      fromUsername: cleanFrom,
      fromCharacterId: fromCharacterId.slice(0, 40) || 'mc_flame_hood',
      toUid: target.uid,
      toUsername: target.username.slice(0, 24),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { toUid: target.uid, toUsername: target.username };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('بالفعل') || error.message.includes('نفسك'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeIncomingFriendRequests(
  uid: string,
  cb: (requests: FpsFriendRequest[]) => void
): () => void {
  const path = 'friendRequests';
  const q = query(
    collection(db, path),
    where('toUid', '==', uid),
    where('status', '==', 'pending'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: FpsFriendRequest[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          fromUid: String(data.fromUid ?? ''),
          fromUsername: String(data.fromUsername ?? ''),
          toUid: String(data.toUid ?? ''),
          toUsername: String(data.toUsername ?? ''),
          status: (data.status as FpsFriendRequest['status']) || 'pending',
          createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      cb(items);
    },
    (error) => {
      console.warn('Incoming friendRequests listener:', error);
    }
  );
}

export function subscribeOutgoingFriendRequests(
  uid: string,
  cb: (requests: FpsFriendRequest[]) => void
): () => void {
  const path = 'friendRequests';
  const q = query(
    collection(db, path),
    where('fromUid', '==', uid),
    where('status', '==', 'pending'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: FpsFriendRequest[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          fromUid: String(data.fromUid ?? ''),
          fromUsername: String(data.fromUsername ?? ''),
          toUid: String(data.toUid ?? ''),
          toUsername: String(data.toUsername ?? ''),
          status: (data.status as FpsFriendRequest['status']) || 'pending',
          createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      cb(items);
    },
    (error) => {
      console.warn('Outgoing friendRequests listener:', error);
    }
  );
}

export async function respondFriendRequest(
  request: FpsFriendRequest,
  accept: boolean,
  myUsername: string,
  myCharacterId: string
): Promise<void> {
  const path = `friendRequests/${request.id}`;
  const reqRef = doc(db, 'friendRequests', request.id);
  try {
    if (!accept) {
      await updateDoc(reqRef, {
        status: 'declined',
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const reqSnap = await getDoc(reqRef);
    const fromChar = String(reqSnap.data()?.fromCharacterId ?? 'mc_flame_hood').slice(0, 40) || 'mc_flame_hood';
    const cleanMyName = myUsername.trim().slice(0, 24) || request.toUsername;
    const cleanMyChar = myCharacterId.slice(0, 40) || 'mc_flame_hood';

    const batch = writeBatch(db);
    batch.update(reqRef, {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', request.toUid, 'friends', request.fromUid), {
      uid: request.fromUid,
      username: request.fromUsername.slice(0, 24),
      characterId: fromChar,
      requestId: request.id,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', request.fromUid, 'friends', request.toUid), {
      uid: request.toUid,
      username: cleanMyName,
      characterId: cleanMyChar,
      requestId: request.id,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function cancelOutgoingFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeFriendsList(
  uid: string,
  cb: (friends: FriendWithAvatar[]) => void
): () => void {
  const path = `users/${uid}/friends`;
  const q = query(collection(db, 'users', uid, 'friends'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items: FriendWithAvatar[] = snap.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt?.toDate?.();
        return {
          uid: String(data.uid ?? d.id),
          username: String(data.username ?? ''),
          characterId: String(data.characterId ?? 'mc_flame_hood'),
          addedAt: ts ? ts.toISOString() : new Date().toISOString(),
        };
      });
      items.sort((a, b) => a.username.localeCompare(b.username, 'ar'));
      cb(items);
    },
    (error) => {
      console.warn(`Friends listener (${path}):`, error);
    }
  );
}

export async function removeFriendRecord(myUid: string, friendUid: string): Promise<void> {
  const path = `users/${myUid}/friends/${friendUid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', myUid, 'friends', friendUid));
    batch.delete(doc(db, 'users', friendUid, 'friends', myUid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


