import {
  apiFetch,
  getCurrentSessionToken,
  setSessionTokenGetter,
} from '../network/serverUrl';
import {
  ChainsSaveData,
  EcosystemGameId,
  FpsFriendEntry,
  FpsFriendRequest,
  JafaritoSaveData,
  PublicPlayerPreview,
  SaveData,
} from '../types';
import {
  loadChainsSave,
  loadJafaritoSave,
} from '../systems/saveSystem';

export const SHA_PLAYER_ID_REGEX = /^SHA-[A-Z0-9]{6}$/;

export interface GuestSessionUser {
  uid: string;
  playerId: string;
  displayName: string;
  avatarId: string;
  coins: number;
  highestUnlockedLevel: number;
  selectedCharacterId: string;
  purchasedCharacters: string[];
  totalEnemiesDefeated: number;
  totalBossesDefeated: number;
  totalSecretsFound: number;
  friendsCount: number;
  recoveryLinked: boolean;
  createdAtIso: string;
  updatedAtIso: string;
  saveBlob?: Record<string, unknown> | null;
}

export interface CloudUserAccount {
  uid: string;
  username: string;
  displayName: string;
  playerId: string;
  coins: number;
  highestUnlockedLevel: number;
  selectedCharacterId: string;
  accountAvatarId: string;
  purchasedCharacters: string[];
  totalEnemiesDefeated: number;
  totalBossesDefeated: number;
  totalSecretsFound: number;
  friendsCount: number;
  recoveryLinked: boolean;
  createdAtIso: string;
  updatedAtIso: string;
  saveBlob?: Record<string, unknown> | null;
}

export interface FriendWithAvatar extends FpsFriendEntry {
  characterId: string;
}

export interface FriendsStateSnapshot {
  friends: FriendWithAvatar[];
  incomingRequests: FpsFriendRequest[];
  outgoingRequests: FpsFriendRequest[];
}

export interface DisplayNameCheckResult {
  valid: boolean;
  available: boolean;
  sanitized: string;
  reasonAr?: string;
  uniqueEnabled: boolean;
}

// --- IN-MEMORY SESSION STATE (Zero tokens in localStorage or sessionStorage) ---
let currentSessionToken: string | null = null;
let currentGuestUser: GuestSessionUser | null = null;
let inFlightSessionPromise: Promise<GuestSessionUser> | null = null;

setSessionTokenGetter(() => currentSessionToken);

const authListeners = new Set<(user: GuestSessionUser | null) => void>();
const friendsListeners = new Set<(snapshot: FriendsStateSnapshot) => void>();
let cachedFriendsSnapshot: FriendsStateSnapshot = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
};
let friendsFetchInFlight: Promise<FriendsStateSnapshot> | null = null;

export function getActiveSessionToken(): string | null {
  return getCurrentSessionToken();
}

export function getActiveGuestUser(): GuestSessionUser | null {
  return currentGuestUser;
}

function emitAuthChange(): void {
  const snapshot = currentGuestUser ? { ...currentGuestUser } : null;
  for (const fn of authListeners) {
    try {
      fn(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function setActiveGuestSession(guest: GuestSessionUser, sessionToken?: string | null): void {
  if (typeof sessionToken === 'string' && sessionToken.trim()) {
    currentSessionToken = sessionToken.trim();
  }
  currentGuestUser = { ...guest };
  emitAuthChange();
}

export function guestToCloudAccount(guest: GuestSessionUser): CloudUserAccount {
  return {
    uid: guest.uid,
    username: guest.displayName,
    displayName: guest.displayName,
    playerId: guest.playerId,
    coins: guest.coins,
    highestUnlockedLevel: guest.highestUnlockedLevel,
    selectedCharacterId: guest.selectedCharacterId,
    accountAvatarId: guest.avatarId,
    purchasedCharacters: guest.purchasedCharacters ?? ['mc_flame_hood'],
    totalEnemiesDefeated: guest.totalEnemiesDefeated ?? 0,
    totalBossesDefeated: guest.totalBossesDefeated ?? 0,
    totalSecretsFound: guest.totalSecretsFound ?? 0,
    friendsCount: guest.friendsCount ?? 0,
    recoveryLinked: Boolean(guest.recoveryLinked),
    createdAtIso: guest.createdAtIso,
    updatedAtIso: guest.updatedAtIso,
    saveBlob: guest.saveBlob ?? null,
  };
}

export function subscribeGuestAuth(cb: (user: GuestSessionUser | null) => void): () => void {
  authListeners.add(cb);
  cb(currentGuestUser ? { ...currentGuestUser } : null);
  return () => {
    authListeners.delete(cb);
  };
}

// --- INDEXEDDB DEVICE CRYPTOGRAPHIC IDENTITY (ECDSA P-256, non-extractable private key) ---
const DEVICE_KEY_DB = 'shaashboon_device_identity_v1';
const DEVICE_KEY_STORE = 'keys';
const DEVICE_KEY_RECORD = 'ecdsa_p256_identity';

interface StoredDeviceKeyPair {
  publicKeyJwk: JsonWebKey;
  privateKey: CryptoKey;
}

function openDeviceKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DEVICE_KEY_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DEVICE_KEY_STORE)) {
        db.createObjectStore(DEVICE_KEY_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open error'));
  });
}

let cachedDeviceKeyPairPromise: Promise<StoredDeviceKeyPair | null> | null = null;

async function getOrCreateDeviceKeyPair(): Promise<StoredDeviceKeyPair | null> {
  if (cachedDeviceKeyPairPromise) return cachedDeviceKeyPairPromise;
  cachedDeviceKeyPairPromise = (async () => {
    try {
      if (typeof crypto === 'undefined' || !crypto.subtle) return null;
      const db = await openDeviceKeyDb();
      const existing = await new Promise<StoredDeviceKeyPair | undefined>((resolve, reject) => {
        const tx = db.transaction(DEVICE_KEY_STORE, 'readonly');
        const store = tx.objectStore(DEVICE_KEY_STORE);
        const getReq = store.get(DEVICE_KEY_RECORD);
        getReq.onsuccess = () => resolve(getReq.result as StoredDeviceKeyPair | undefined);
        getReq.onerror = () => reject(getReq.error);
      });
      if (existing?.publicKeyJwk && existing?.privateKey) {
        return existing;
      }

      const generated = await crypto.subtle.generateKey(
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign', 'verify']
      );
      const rawJwk = await crypto.subtle.exportKey('jwk', generated.publicKey);
      const cleanJwk: JsonWebKey = {
        kty: rawJwk.kty,
        crv: rawJwk.crv,
        x: rawJwk.x,
        y: rawJwk.y,
      };
      const record: StoredDeviceKeyPair = {
        publicKeyJwk: cleanJwk,
        privateKey: generated.privateKey,
      };

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(DEVICE_KEY_STORE, 'readwrite');
        tx.objectStore(DEVICE_KEY_STORE).put(record, DEVICE_KEY_RECORD);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return record;
    } catch {
      return null;
    }
  })();
  return cachedDeviceKeyPairPromise;
}

export async function getDevicePublicJwk(): Promise<JsonWebKey | null> {
  const pair = await getOrCreateDeviceKeyPair();
  return pair?.publicKeyJwk ?? null;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function normalizePlayerIdInput(raw: string): string {
  let upper = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!upper.startsWith('SHA-') && /^[A-Z0-9]{6}$/.test(upper)) {
    upper = `SHA-${upper}`;
  }
  return upper;
}

export async function fetchGuestConfig(): Promise<{ uniqueDisplayNames: boolean }> {
  try {
    const res = await apiFetch('/api/guest/config');
    if (!res.ok) return { uniqueDisplayNames: true };
    const json = (await res.json()) as { uniqueDisplayNames?: boolean };
    return { uniqueDisplayNames: json.uniqueDisplayNames !== false };
  } catch {
    return { uniqueDisplayNames: true };
  }
}

export async function ensureShaashboonSession(
  preferredName?: string,
  avatarId?: string
): Promise<GuestSessionUser> {
  if (currentGuestUser && currentSessionToken) {
    return currentGuestUser;
  }
  if (inFlightSessionPromise) {
    return inFlightSessionPromise;
  }

  inFlightSessionPromise = (async () => {
    const devicePair = await getOrCreateDeviceKeyPair();
    const bootstrapRes = await apiFetch('/api/guest/bootstrap', {
      method: 'POST',
      body: JSON.stringify({
        devicePubJwk: devicePair?.publicKeyJwk ?? undefined,
        preferredName: preferredName?.trim() || undefined,
        avatarId: avatarId?.trim() || undefined,
      }),
    });

    const bootJson = (await bootstrapRes.json().catch(() => ({}))) as {
      ok?: boolean;
      requiresDeviceChallenge?: boolean;
      guest?: GuestSessionUser;
      sessionToken?: string;
      messageAr?: string;
    };

    if (!bootstrapRes.ok) {
      throw new Error(bootJson.messageAr || 'تعذر تهيئة حساب الضيف على الخادم.');
    }

    if (bootJson.requiresDeviceChallenge && devicePair) {
      const chalRes = await apiFetch('/api/guest/challenge', {
        method: 'POST',
        body: JSON.stringify({ devicePubJwk: devicePair.publicKeyJwk }),
      });
      const chalJson = (await chalRes.json().catch(() => ({}))) as {
        ok?: boolean;
        nonce?: string;
        expiresAt?: number;
        sig?: string;
        messageAr?: string;
      };
      if (!chalRes.ok || !chalJson.nonce || !chalJson.sig || !chalJson.expiresAt) {
        throw new Error(chalJson.messageAr || 'تعذر التحقق التشفيري من هوية الجهاز.');
      }

      const challengeMsg = new TextEncoder().encode(
        `shaashboon_challenge:${chalJson.nonce}:${chalJson.expiresAt}`
      );
      const sigBuf = await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        devicePair.privateKey,
        challengeMsg
      );
      const signatureB64 = bytesToBase64(new Uint8Array(sigBuf));

      const verifyRes = await apiFetch('/api/guest/verify-device', {
        method: 'POST',
        body: JSON.stringify({
          devicePubJwk: devicePair.publicKeyJwk,
          nonce: chalJson.nonce,
          expiresAt: chalJson.expiresAt,
          sig: chalJson.sig,
          signatureB64,
        }),
      });
      const verifyJson = (await verifyRes.json().catch(() => ({}))) as {
        ok?: boolean;
        guest?: GuestSessionUser;
        sessionToken?: string;
        messageAr?: string;
      };
      if (!verifyRes.ok || !verifyJson.guest) {
        throw new Error(verifyJson.messageAr || 'فشل تأكيد جلسة الجهاز.');
      }
      setActiveGuestSession(verifyJson.guest, verifyJson.sessionToken);
      return verifyJson.guest;
    }

    if (!bootJson.guest) {
      throw new Error(bootJson.messageAr || 'لم يتم استلام بيانات حساب الضيف.');
    }
    setActiveGuestSession(bootJson.guest, bootJson.sessionToken);
    return bootJson.guest;
  })();

  try {
    return await inFlightSessionPromise;
  } finally {
    inFlightSessionPromise = null;
  }
}

export async function fetchCloudAccount(_uid?: string): Promise<CloudUserAccount | null> {
  try {
    const res = await apiFetch('/api/guest/me');
    if (res.status === 401) {
      const guest = await ensureShaashboonSession();
      return guestToCloudAccount(guest);
    }
    if (!res.ok) return currentGuestUser ? guestToCloudAccount(currentGuestUser) : null;
    const json = (await res.json()) as { ok?: boolean; guest?: GuestSessionUser };
    if (!json.guest) return null;
    setActiveGuestSession(json.guest);
    return guestToCloudAccount(json.guest);
  } catch {
    return currentGuestUser ? guestToCloudAccount(currentGuestUser) : null;
  }
}

export async function checkDisplayNameAvailability(
  name: string
): Promise<DisplayNameCheckResult> {
  const clean = name.trim();
  if (clean.length < 2) {
    return {
      valid: false,
      available: false,
      sanitized: clean,
      reasonAr: 'يجب أن يتكون اسم اللاعب من حرفين على الأقل.',
      uniqueEnabled: true,
    };
  }
  const res = await apiFetch(`/api/guest/check-name?name=${encodeURIComponent(clean)}`);
  if (!res.ok) {
    return {
      valid: true,
      available: true,
      sanitized: clean,
      uniqueEnabled: true,
    };
  }
  const json = (await res.json()) as Partial<DisplayNameCheckResult>;
  return {
    valid: Boolean(json.valid ?? true),
    available: Boolean(json.available ?? true),
    sanitized: json.sanitized ?? clean,
    reasonAr: json.reasonAr,
    uniqueEnabled: json.uniqueEnabled !== false,
  };
}

export async function updateGuestDisplayName(displayName: string): Promise<GuestSessionUser> {
  await ensureShaashboonSession();
  const res = await apiFetch('/api/guest/name', {
    method: 'PATCH',
    body: JSON.stringify({ displayName: displayName.trim() }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    guest?: GuestSessionUser;
    messageAr?: string;
  };
  if (!res.ok || !json.guest) {
    throw new Error(json.messageAr || 'تعذر تحديث اسم اللاعب.');
  }
  setActiveGuestSession(json.guest);
  return json.guest;
}

export async function updateGuestAvatar(avatarId: string): Promise<GuestSessionUser> {
  await ensureShaashboonSession();
  const res = await apiFetch('/api/guest/avatar', {
    method: 'PATCH',
    body: JSON.stringify({ avatarId }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    guest?: GuestSessionUser;
    messageAr?: string;
  };
  if (!res.ok || !json.guest) {
    throw new Error(json.messageAr || 'تعذر تحديث الصورة الرمزية.');
  }
  setActiveGuestSession(json.guest);
  return json.guest;
}

export async function registerOrUpdateUsernameAndSave(
  _user: GuestSessionUser,
  displayName: string,
  localSave: SaveData
): Promise<CloudUserAccount> {
  const cleanName = displayName.trim().slice(0, 24);
  if (cleanName.length >= 2 && cleanName !== currentGuestUser?.displayName) {
    await updateGuestDisplayName(cleanName);
  }
  const updated = await syncGuestSaveNow(localSave);
  return guestToCloudAccount(updated);
}

export async function syncGuestSaveNow(
  localSave: SaveData,
  extraSaves?: { jafaritoSave?: JafaritoSaveData; chainsSave?: ChainsSaveData }
): Promise<GuestSessionUser> {
  await ensureShaashboonSession();
  const jafaritoSave = extraSaves?.jafaritoSave ?? loadJafaritoSave();
  const chainsSave = extraSaves?.chainsSave ?? loadChainsSave();

  const payload = {
    coins: localSave.coins,
    highestUnlockedLevel: localSave.highestUnlockedLevel,
    selectedCharacterId: localSave.selectedCharacterId,
    avatarId: localSave.accountAvatarId || localSave.selectedCharacterId,
    purchasedCharacters: localSave.purchasedCharacters.slice(0, 60),
    totalEnemiesDefeated: localSave.totalEnemiesDefeated,
    totalBossesDefeated: localSave.totalBossesDefeated ?? 0,
    totalSecretsFound: localSave.totalSecretsFound,
    saveBlob: {
      version: localSave.version,
      completedLevels: localSave.completedLevels,
      unlockedCharacters: localSave.unlockedCharacters,
      achievements: localSave.achievements,
      fpsProfile: localSave.fpsProfile,
      jafaritoSave,
      chainsSave,
    },
  };

  const res = await apiFetch('/api/guest/sync', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    guest?: GuestSessionUser;
  };
  if (res.ok && json.guest) {
    setActiveGuestSession(json.guest);
    return json.guest;
  }
  if (currentGuestUser) return currentGuestUser;
  throw new Error('تعذر مزامنة التقدم مع الخادم.');
}

export async function syncCloudProgress(
  _user: GuestSessionUser,
  usernameOrDisplayName: string,
  localSave: SaveData
): Promise<void> {
  try {
    if (
      usernameOrDisplayName.trim().length >= 2 &&
      currentGuestUser &&
      usernameOrDisplayName.trim() !== currentGuestUser.displayName
    ) {
      // Do not overwrite server name implicitly unless explicitly intended via updateGuestDisplayName;
      // sync save metrics cleanly
    }
    await syncGuestSaveNow(localSave);
  } catch {
    // Non-fatal offline tolerance
  }
}

export async function lookupPlayerByIdOrUsername(
  queryInput: string
): Promise<PublicPlayerPreview | null> {
  return lookupPublicPlayerPreview(queryInput);
}

export async function lookupPublicPlayerPreview(
  queryInput: string
): Promise<PublicPlayerPreview | null> {
  const clean = queryInput.trim();
  if (clean.length < 2) return null;
  const res = await apiFetch(`/api/players/lookup?q=${encodeURIComponent(clean)}`);
  if (!res.ok) return null;
  const json = (await res.json()) as { ok?: boolean; player?: PublicPlayerPreview | null };
  return json.player ?? null;
}

export async function refreshFriendsState(): Promise<FriendsStateSnapshot> {
  if (friendsFetchInFlight) return friendsFetchInFlight;
  friendsFetchInFlight = (async () => {
    try {
      await ensureShaashboonSession();
      const res = await apiFetch('/api/friends/state');
      if (!res.ok) return cachedFriendsSnapshot;
      const json = (await res.json()) as Partial<FriendsStateSnapshot>;
      cachedFriendsSnapshot = {
        friends: Array.isArray(json.friends) ? json.friends : [],
        incomingRequests: Array.isArray(json.incomingRequests) ? json.incomingRequests : [],
        outgoingRequests: Array.isArray(json.outgoingRequests) ? json.outgoingRequests : [],
      };
      if (currentGuestUser) {
        currentGuestUser = {
          ...currentGuestUser,
          friendsCount: cachedFriendsSnapshot.friends.length,
        };
      }
      for (const listener of friendsListeners) {
        try {
          listener(cachedFriendsSnapshot);
        } catch {
          // Ignore listener failure
        }
      }
      return cachedFriendsSnapshot;
    } catch {
      return cachedFriendsSnapshot;
    } finally {
      friendsFetchInFlight = null;
    }
  })();
  return friendsFetchInFlight;
}

if (typeof window !== 'undefined') {
  window.addEventListener('shaashboon:friends-sync', () => {
    void refreshFriendsState();
  });
  window.addEventListener('shaashboon:profile-updated', (ev: Event) => {
    const detail = (ev as CustomEvent<GuestSessionUser>).detail;
    if (detail && detail.uid) {
      setActiveGuestSession(detail);
    }
  });
}

function ensureFriendsSubscriber(cb: () => void): () => void {
  const handler = () => cb();
  const l: (s: FriendsStateSnapshot) => void = () => handler();
  friendsListeners.add(l);
  void refreshFriendsState();
  const interval = window.setInterval(() => {
    if (currentGuestUser) {
      void refreshFriendsState();
    }
  }, 20_000);
  return () => {
    friendsListeners.delete(l);
    window.clearInterval(interval);
  };
}

export function subscribeFriendsList(
  _uid: string,
  cb: (friends: FriendWithAvatar[]) => void
): () => void {
  cb(cachedFriendsSnapshot.friends);
  return ensureFriendsSubscriber(() => {
    cb(cachedFriendsSnapshot.friends);
  });
}

export function subscribeIncomingFriendRequests(
  _uid: string,
  cb: (reqs: FpsFriendRequest[]) => void
): () => void {
  cb(cachedFriendsSnapshot.incomingRequests);
  return ensureFriendsSubscriber(() => {
    cb(cachedFriendsSnapshot.incomingRequests);
  });
}

export function subscribeOutgoingFriendRequests(
  _uid: string,
  cb: (reqs: FpsFriendRequest[]) => void
): () => void {
  cb(cachedFriendsSnapshot.outgoingRequests);
  return ensureFriendsSubscriber(() => {
    cb(cachedFriendsSnapshot.outgoingRequests);
  });
}

export async function sendFriendRequest(
  _fromUserOrTarget: GuestSessionUser | string,
  _fromUsername?: string,
  _fromCharacterId?: string,
  targetQuery?: string,
  _fromPlayerId?: string
): Promise<{ toUid: string; toUsername: string; toPlayerId?: string }> {
  await ensureShaashboonSession();
  const target =
    typeof _fromUserOrTarget === 'string'
      ? _fromUserOrTarget.trim()
      : String(targetQuery ?? '').trim();

  const res = await apiFetch('/api/friends/request', {
    method: 'POST',
    body: JSON.stringify({ target }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    toUid?: string;
    toUsername?: string;
    toPlayerId?: string;
    messageAr?: string;
  };
  if (!res.ok || !json.toUid) {
    throw new Error(json.messageAr || 'تعذر إرسال طلب الصداقة.');
  }
  void refreshFriendsState();
  return {
    toUid: json.toUid,
    toUsername: json.toUsername || 'لاعب',
    toPlayerId: json.toPlayerId,
  };
}

export async function respondFriendRequest(
  req: FpsFriendRequest,
  accept: boolean,
  _toUsername?: string,
  _toCharacterId?: string,
  _toPlayerId?: string
): Promise<void> {
  await ensureShaashboonSession();
  const res = await apiFetch('/api/friends/respond', {
    method: 'POST',
    body: JSON.stringify({ requestId: req.id, accept }),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; messageAr?: string };
  if (!res.ok) {
    throw new Error(json.messageAr || 'تعذر تحديث طلب الصداقة.');
  }
  await refreshFriendsState();
}

export async function cancelOutgoingFriendRequest(requestId: string): Promise<void> {
  await ensureShaashboonSession();
  const res = await apiFetch(`/api/friends/request/${encodeURIComponent(requestId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { messageAr?: string };
    throw new Error(json.messageAr || 'تعذر إلغاء طلب الصداقة.');
  }
  await refreshFriendsState();
}

export async function removeFriendRecord(_myUid: string, friendUid: string): Promise<void> {
  await ensureShaashboonSession();
  const res = await apiFetch(`/api/friends/${encodeURIComponent(friendUid)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { messageAr?: string };
    throw new Error(json.messageAr || 'تعذر إزالة الصديق.');
  }
  await refreshFriendsState();
}

export async function createRecoveryBackupVaultApi(params: {
  vaultId: string;
  verifierHash: string;
  salt: string;
  iv: string;
  ciphertext: string;
}): Promise<GuestSessionUser> {
  await ensureShaashboonSession();
  const res = await apiFetch('/api/recovery/vault', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    guest?: GuestSessionUser;
    messageAr?: string;
  };
  if (!res.ok || !json.guest) {
    throw new Error(json.messageAr || 'تعذر حفظ نسخة الاسترداد المشفرة على الخادم.');
  }
  setActiveGuestSession(json.guest);
  return json.guest;
}

export async function restoreRecoveryBackupVaultApi(params: {
  vaultId: string;
  verifierHash: string;
}): Promise<{
  vault: { playerId: string; salt: string; iv: string; ciphertext: string };
  guest: GuestSessionUser;
  sessionToken: string;
}> {
  const devicePubJwk = await getDevicePublicJwk();
  const res = await apiFetch('/api/recovery/restore', {
    method: 'POST',
    body: JSON.stringify({
      ...params,
      devicePubJwk: devicePubJwk ?? undefined,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    vault?: { playerId: string; salt: string; iv: string; ciphertext: string };
    guest?: GuestSessionUser;
    sessionToken?: string;
    messageAr?: string;
  };
  if (!res.ok || !json.vault || !json.guest || !json.sessionToken) {
    throw new Error(json.messageAr || 'تعذر استعادة الحساب من خزنة الاسترداد.');
  }
  setActiveGuestSession(json.guest, json.sessionToken);
  return {
    vault: json.vault,
    guest: json.guest,
    sessionToken: json.sessionToken,
  };
}

export async function recordMatchResultOnline(params: {
  gameId: EcosystemGameId;
  roomCode: string;
  mode: string;
  won?: boolean;
  participants?: Array<{ uid: string; playerId?: string; displayName: string }>;
  summary?: Record<string, unknown>;
}): Promise<void> {
  try {
    await ensureShaashboonSession();
    await apiFetch('/api/matches/record', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  } catch {
    // Non-fatal metric persistence
  }
}
