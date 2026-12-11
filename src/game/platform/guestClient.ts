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
  loadSaveData,
} from '../systems/saveSystem';

export const SHA_PLAYER_ID_REGEX = /^SHA-[A-Z0-9]{6}$/;

const OFFLINE_GUEST_STORAGE_KEY = 'shaashboon_offline_guest_v1';
const OFFLINE_FRIENDS_STORAGE_KEY = 'shaashboon_offline_friends_v1';
const OFFLINE_VAULTS_STORAGE_KEY = 'shaashboon_offline_vaults_v1';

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

interface StoredVaultRecord {
  vaultId: string;
  verifierHash: string;
  playerId: string;
  salt: string;
  iv: string;
  ciphertext: string;
  guest: GuestSessionUser;
}

let currentGuestUser: GuestSessionUser | null = null;
const authListeners = new Set<(user: GuestSessionUser | null) => void>();
const friendsListeners = new Set<(snapshot: FriendsStateSnapshot) => void>();

function safeRandomBytes(len: number): Uint8Array {
  const bytes = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytes;
}

function generateImmutablePlayerId(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = safeRandomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `SHA-${suffix}`;
}

function generateLocalUid(): string {
  const bytes = safeRandomBytes(12);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `guest_${hex}`;
}

function readStoredGuest(): GuestSessionUser | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(OFFLINE_GUEST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuestSessionUser>;
    if (!parsed || typeof parsed.uid !== 'string' || !SHA_PLAYER_ID_REGEX.test(String(parsed.playerId ?? ''))) {
      return null;
    }
    return {
      uid: parsed.uid,
      playerId: parsed.playerId!,
      displayName: String(parsed.displayName || 'بطل شعشبون').slice(0, 24),
      avatarId: String(parsed.avatarId || 'mc_flame_hood'),
      coins: Number(parsed.coins ?? 120),
      highestUnlockedLevel: Number(parsed.highestUnlockedLevel ?? 1),
      selectedCharacterId: String(parsed.selectedCharacterId || 'mc_flame_hood'),
      purchasedCharacters: Array.isArray(parsed.purchasedCharacters)
        ? parsed.purchasedCharacters
        : ['mc_flame_hood'],
      totalEnemiesDefeated: Number(parsed.totalEnemiesDefeated ?? 0),
      totalBossesDefeated: Number(parsed.totalBossesDefeated ?? 0),
      totalSecretsFound: Number(parsed.totalSecretsFound ?? 0),
      friendsCount: Number(parsed.friendsCount ?? 0),
      recoveryLinked: Boolean(parsed.recoveryLinked),
      createdAtIso: parsed.createdAtIso || new Date().toISOString(),
      updatedAtIso: parsed.updatedAtIso || new Date().toISOString(),
      saveBlob: parsed.saveBlob ?? null,
    };
  } catch {
    return null;
  }
}

function writeStoredGuest(guest: GuestSessionUser): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(OFFLINE_GUEST_STORAGE_KEY, JSON.stringify(guest));
  } catch {
    // Ignore storage quota issues
  }
}

function readFriendsState(): FriendsStateSnapshot {
  if (typeof localStorage === 'undefined') {
    return { friends: [], incomingRequests: [], outgoingRequests: [] };
  }
  try {
    const raw = localStorage.getItem(OFFLINE_FRIENDS_STORAGE_KEY);
    if (!raw) return { friends: [], incomingRequests: [], outgoingRequests: [] };
    const parsed = JSON.parse(raw) as Partial<FriendsStateSnapshot>;
    return {
      friends: Array.isArray(parsed.friends) ? parsed.friends : [],
      incomingRequests: Array.isArray(parsed.incomingRequests) ? parsed.incomingRequests : [],
      outgoingRequests: Array.isArray(parsed.outgoingRequests) ? parsed.outgoingRequests : [],
    };
  } catch {
    return { friends: [], incomingRequests: [], outgoingRequests: [] };
  }
}

function writeFriendsState(snap: FriendsStateSnapshot): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(OFFLINE_FRIENDS_STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // Ignore quota errors
    }
  }
  for (const listener of friendsListeners) {
    try {
      listener(snap);
    } catch {
      // Ignore listener failure
    }
  }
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

export function getActiveSessionToken(): string | null {
  return currentGuestUser ? `offline_${currentGuestUser.uid}` : null;
}

export function getActiveGuestUser(): GuestSessionUser | null {
  return currentGuestUser;
}

export function setActiveGuestSession(guest: GuestSessionUser): void {
  currentGuestUser = { ...guest };
  writeStoredGuest(currentGuestUser);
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

export function normalizePlayerIdInput(raw: string): string {
  let upper = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!upper.startsWith('SHA-') && /^[A-Z0-9]{6}$/.test(upper)) {
    upper = `SHA-${upper}`;
  }
  return upper;
}

export async function fetchGuestConfig(): Promise<{ uniqueDisplayNames: boolean }> {
  return { uniqueDisplayNames: false };
}

export async function ensureShaashboonSession(
  preferredName?: string,
  avatarId?: string
): Promise<GuestSessionUser> {
  if (currentGuestUser) {
    return currentGuestUser;
  }

  const stored = readStoredGuest();
  if (stored) {
    setActiveGuestSession(stored);
    return stored;
  }

  const localSave = loadSaveData();
  const savedAcc = localSave.shaashboonAccount;
  const nowIso = new Date().toISOString();

  const playerId =
    savedAcc?.playerId && SHA_PLAYER_ID_REGEX.test(savedAcc.playerId)
      ? savedAcc.playerId
      : generateImmutablePlayerId();
  const uid = savedAcc?.uid || generateLocalUid();
  const numTag = playerId.slice(-4);
  const displayName =
    (preferredName && preferredName.trim().length >= 2
      ? preferredName.trim()
      : savedAcc?.displayName || `بطل_${numTag}`
    ).slice(0, 24);

  const guest: GuestSessionUser = {
    uid,
    playerId,
    displayName,
    avatarId: avatarId || savedAcc?.avatarId || localSave.accountAvatarId || localSave.selectedCharacterId || 'mc_flame_hood',
    coins: localSave.coins,
    highestUnlockedLevel: localSave.highestUnlockedLevel,
    selectedCharacterId: localSave.selectedCharacterId,
    purchasedCharacters: localSave.purchasedCharacters,
    totalEnemiesDefeated: localSave.totalEnemiesDefeated,
    totalBossesDefeated: localSave.totalBossesDefeated ?? 0,
    totalSecretsFound: localSave.totalSecretsFound,
    friendsCount: readFriendsState().friends.length,
    recoveryLinked: Boolean(savedAcc?.recoveryLinked),
    createdAtIso: savedAcc?.createdAtIso || nowIso,
    updatedAtIso: nowIso,
    saveBlob: null,
  };

  setActiveGuestSession(guest);
  return guest;
}

export async function fetchCloudAccount(_uid?: string): Promise<CloudUserAccount | null> {
  const guest = await ensureShaashboonSession();
  return guestToCloudAccount(guest);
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
      uniqueEnabled: false,
    };
  }
  if (clean.length > 24) {
    return {
      valid: false,
      available: false,
      sanitized: clean.slice(0, 24),
      reasonAr: 'الحد الأقصى لاسم اللاعب هو 24 حرفاً.',
      uniqueEnabled: false,
    };
  }
  return {
    valid: true,
    available: true,
    sanitized: clean,
    uniqueEnabled: false,
  };
}

export async function updateGuestDisplayName(displayName: string): Promise<GuestSessionUser> {
  const guest = await ensureShaashboonSession();
  const clean = displayName.trim().slice(0, 24);
  if (clean.length < 2) {
    throw new Error('يجب أن يتكون اسم اللاعب من حرفين على الأقل.');
  }
  const updated: GuestSessionUser = {
    ...guest,
    displayName: clean,
    updatedAtIso: new Date().toISOString(),
  };
  setActiveGuestSession(updated);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('shaashboon:profile-updated', { detail: updated }));
  }
  return updated;
}

export async function updateGuestAvatar(avatarId: string): Promise<GuestSessionUser> {
  const guest = await ensureShaashboonSession();
  const updated: GuestSessionUser = {
    ...guest,
    avatarId: avatarId.trim() || 'mc_flame_hood',
    updatedAtIso: new Date().toISOString(),
  };
  setActiveGuestSession(updated);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('shaashboon:profile-updated', { detail: updated }));
  }
  return updated;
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
  const guest = await ensureShaashboonSession();
  const jafaritoSave = extraSaves?.jafaritoSave ?? loadJafaritoSave();
  const chainsSave = extraSaves?.chainsSave ?? loadChainsSave();
  const friendsSnap = readFriendsState();

  const updated: GuestSessionUser = {
    ...guest,
    coins: localSave.coins,
    highestUnlockedLevel: localSave.highestUnlockedLevel,
    selectedCharacterId: localSave.selectedCharacterId,
    avatarId: localSave.accountAvatarId || localSave.selectedCharacterId || guest.avatarId,
    purchasedCharacters: localSave.purchasedCharacters.slice(0, 60),
    totalEnemiesDefeated: localSave.totalEnemiesDefeated,
    totalBossesDefeated: localSave.totalBossesDefeated ?? 0,
    totalSecretsFound: localSave.totalSecretsFound,
    friendsCount: friendsSnap.friends.length,
    updatedAtIso: new Date().toISOString(),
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
  setActiveGuestSession(updated);
  return updated;
}

export async function syncCloudProgress(
  _user: GuestSessionUser,
  _usernameOrDisplayName: string,
  localSave: SaveData
): Promise<void> {
  await syncGuestSaveNow(localSave);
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
  const normalized = normalizePlayerIdInput(clean);
  const guest = await ensureShaashboonSession();
  if (
    normalized === guest.playerId ||
    clean.toLowerCase() === guest.displayName.toLowerCase()
  ) {
    return {
      uid: guest.uid,
      playerId: guest.playerId,
      displayName: guest.displayName,
      avatarId: guest.avatarId,
      highestUnlockedLevel: guest.highestUnlockedLevel,
      totalEnemiesDefeated: guest.totalEnemiesDefeated,
      totalBossesDefeated: guest.totalBossesDefeated,
      friendsCount: guest.friendsCount,
    };
  }
  const fr = readFriendsState().friends.find(
    (f) =>
      f.playerId === normalized ||
      f.username.toLowerCase() === clean.toLowerCase()
  );
  if (!fr) return null;
  return {
    uid: fr.uid,
    playerId: fr.playerId || 'SHA-NEARBY',
    displayName: fr.username,
    avatarId: fr.characterId || 'mc_flame_hood',
    highestUnlockedLevel: 1,
    totalEnemiesDefeated: 0,
    totalBossesDefeated: 0,
    friendsCount: 0,
  };
}

export async function refreshFriendsState(): Promise<FriendsStateSnapshot> {
  const snap = readFriendsState();
  writeFriendsState(snap);
  return snap;
}

export function addOrUpdateLocalNearbyFriend(peer: {
  uid: string;
  playerId?: string;
  displayName: string;
  avatarId?: string;
}): void {
  const snap = readFriendsState();
  const nextFriends = snap.friends.filter((f) => f.uid !== peer.uid);
  nextFriends.unshift({
    uid: peer.uid,
    username: peer.displayName,
    playerId: peer.playerId,
    characterId: peer.avatarId || 'mc_flame_hood',
    addedAt: new Date().toISOString(),
  });
  writeFriendsState({
    ...snap,
    friends: nextFriends.slice(0, 60),
  });
}

export function subscribeFriendsList(
  _uid: string,
  cb: (friends: FriendWithAvatar[]) => void
): () => void {
  const snap = readFriendsState();
  cb(snap.friends);
  const l = (next: FriendsStateSnapshot) => cb(next.friends);
  friendsListeners.add(l);
  return () => {
    friendsListeners.delete(l);
  };
}

export function subscribeIncomingFriendRequests(
  _uid: string,
  cb: (reqs: FpsFriendRequest[]) => void
): () => void {
  const snap = readFriendsState();
  cb(snap.incomingRequests);
  const l = (next: FriendsStateSnapshot) => cb(next.incomingRequests);
  friendsListeners.add(l);
  return () => {
    friendsListeners.delete(l);
  };
}

export function subscribeOutgoingFriendRequests(
  _uid: string,
  cb: (reqs: FpsFriendRequest[]) => void
): () => void {
  const snap = readFriendsState();
  cb(snap.outgoingRequests);
  const l = (next: FriendsStateSnapshot) => cb(next.outgoingRequests);
  friendsListeners.add(l);
  return () => {
    friendsListeners.delete(l);
  };
}

export async function sendFriendRequest(
  _fromUserOrTarget: GuestSessionUser | string,
  _fromUsername?: string,
  _fromCharacterId?: string,
  targetQuery?: string,
  _fromPlayerId?: string
): Promise<{ toUid: string; toUsername: string; toPlayerId?: string }> {
  const guest = await ensureShaashboonSession();
  const targetRaw =
    typeof _fromUserOrTarget === 'string'
      ? _fromUserOrTarget.trim()
      : String(targetQuery ?? '').trim();
  if (targetRaw.length < 2) {
    throw new Error('أدخل معرّف اللاعب (SHA-XXXXXX) أو اسمه أولاً.');
  }
  const normalized = normalizePlayerIdInput(targetRaw);
  if (normalized === guest.playerId || targetRaw.toLowerCase() === guest.displayName.toLowerCase()) {
    throw new Error('لا يمكنك إضافة نفسك إلى قائمة الأصدقاء.');
  }
  const toPlayerId = SHA_PLAYER_ID_REGEX.test(normalized) ? normalized : undefined;
  const toUid = `local_${toPlayerId || targetRaw.toLowerCase().replace(/\s+/g, '_')}`;
  const toUsername = targetRaw.slice(0, 24);

  const snap = readFriendsState();
  if (!snap.friends.some((f) => f.uid === toUid || (toPlayerId && f.playerId === toPlayerId))) {
    snap.friends.unshift({
      uid: toUid,
      username: toUsername,
      playerId: toPlayerId,
      characterId: 'mc_flame_hood',
      addedAt: new Date().toISOString(),
    });
    writeFriendsState(snap);
  }
  return { toUid, toUsername, toPlayerId };
}

export async function respondFriendRequest(
  req: FpsFriendRequest,
  accept: boolean,
  _toUsername?: string,
  _toCharacterId?: string,
  _toPlayerId?: string
): Promise<void> {
  const snap = readFriendsState();
  const nextIncoming = snap.incomingRequests.filter((r) => r.id !== req.id);
  const nextFriends = [...snap.friends];
  if (accept && !nextFriends.some((f) => f.uid === req.fromUid)) {
    nextFriends.unshift({
      uid: req.fromUid,
      username: req.fromUsername,
      playerId: req.fromPlayerId,
      characterId: 'mc_flame_hood',
      addedAt: new Date().toISOString(),
    });
  }
  writeFriendsState({
    ...snap,
    friends: nextFriends,
    incomingRequests: nextIncoming,
  });
}

export async function cancelOutgoingFriendRequest(requestId: string): Promise<void> {
  const snap = readFriendsState();
  writeFriendsState({
    ...snap,
    outgoingRequests: snap.outgoingRequests.filter((r) => r.id !== requestId),
  });
}

export async function removeFriendRecord(_myUid: string, friendUid: string): Promise<void> {
  const snap = readFriendsState();
  writeFriendsState({
    ...snap,
    friends: snap.friends.filter((f) => f.uid !== friendUid),
  });
}

function readStoredVaults(): Record<string, StoredVaultRecord> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(OFFLINE_VAULTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StoredVaultRecord>) : {};
  } catch {
    return {};
  }
}

export async function createRecoveryBackupVaultApi(params: {
  vaultId: string;
  verifierHash: string;
  salt: string;
  iv: string;
  ciphertext: string;
}): Promise<GuestSessionUser> {
  const guest = await ensureShaashboonSession();
  const updated: GuestSessionUser = { ...guest, recoveryLinked: true };
  setActiveGuestSession(updated);
  if (typeof localStorage !== 'undefined') {
    const all = readStoredVaults();
    all[params.vaultId] = {
      vaultId: params.vaultId,
      verifierHash: params.verifierHash,
      playerId: updated.playerId,
      salt: params.salt,
      iv: params.iv,
      ciphertext: params.ciphertext,
      guest: updated,
    };
    try {
      localStorage.setItem(OFFLINE_VAULTS_STORAGE_KEY, JSON.stringify(all));
    } catch {
      // ignore
    }
  }
  return updated;
}

export async function restoreRecoveryBackupVaultApi(params: {
  vaultId: string;
  verifierHash: string;
}): Promise<{
  vault: { playerId: string; salt: string; iv: string; ciphertext: string };
  guest: GuestSessionUser;
  sessionToken: string;
}> {
  const all = readStoredVaults();
  const rec = all[params.vaultId];
  if (!rec || rec.verifierHash !== params.verifierHash) {
    throw new Error('لم يتم العثور على نسخة استرداد محلية مطابقة لهذا المفتاح أو الرمز السري.');
  }
  setActiveGuestSession(rec.guest);
  return {
    vault: {
      playerId: rec.playerId,
      salt: rec.salt,
      iv: rec.iv,
      ciphertext: rec.ciphertext,
    },
    guest: rec.guest,
    sessionToken: `offline_${rec.guest.uid}`,
  };
}

export async function recordMatchResultOnline(_params: {
  gameId: EcosystemGameId;
  roomCode: string;
  mode: string;
  won?: boolean;
  participants?: Array<{ uid: string; playerId?: string; displayName: string }>;
  summary?: Record<string, unknown>;
}): Promise<void> {
  // Offline mode: match results are already saved locally in each game's SaveData
}
