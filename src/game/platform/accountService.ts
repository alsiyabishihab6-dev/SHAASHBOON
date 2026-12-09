import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  CloudUserAccount,
  db,
  ensureShaashboonSession,
  fetchCloudAccount,
  handleFirestoreError,
  OperationType,
  registerOrUpdateUsernameAndSave,
  SHA_PLAYER_ID_REGEX,
} from '../firebase/firebaseClient';
import {
  loadChainsSave,
  loadJafaritoSave,
  persistChainsSave,
  persistJafaritoSave,
} from '../systems/saveSystem';
import { ChainsSaveData, JafaritoSaveData, SaveData } from '../types';

export interface ShaashboonAccountState {
  uid: string;
  playerId: string;
  displayName: string;
  avatarId: string;
  createdAtIso: string;
  coins: number;
  highestUnlockedLevel: number;
  totalEnemiesDefeated: number;
  totalBossesDefeated: number;
  totalSecretsFound: number;
  friendsCount: number;
  recoveryLinked: boolean;
  isAnonymous: boolean;
  googleLinked: boolean;
}

interface RecoverySnapshotPayload {
  version: number;
  playerId: string;
  displayName: string;
  avatarId: string;
  createdAtIso: string;
  save: SaveData;
  jafaritoSave: JafaritoSaveData;
  chainsSave: ChainsSaveData;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toHex(buf: ArrayBuffer): string {
  const view = new Uint8Array(buf);
  return Array.from(view, (b) => b.toString(16).padStart(2, '0')).join('');
}

function normalizeRecoveryKey(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function generateRecoveryKeyCode(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let chars = '';
  for (let i = 0; i < 16; i++) {
    chars += alphabet[bytes[i] % alphabet.length];
  }
  return `REC-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
}

async function computeVaultId(normalizedKey: string): Promise<string> {
  const data = new TextEncoder().encode(`SHA_VAULT_V1:${normalizedKey}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(digest);
}

async function computeVerifierHash(normalizedKey: string, pin: string): Promise<string> {
  const data = new TextEncoder().encode(`SHA_VERIFY_V1:${normalizedKey}:${pin.trim()}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(digest);
}

async function deriveAesKey(
  normalizedKey: string,
  pin: string,
  salt: Uint8Array
): Promise<CryptoKey> {
  const secretBytes = new TextEncoder().encode(`${normalizedKey}#${pin.trim()}`);
  const keyMaterial = await crypto.subtle.importKey('raw', secretBytes, 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function buildAccountStateFromCloudAndLocal(
  user: User,
  cloud: CloudUserAccount,
  localSave: SaveData
): ShaashboonAccountState {
  const createdMs = cloud.createdAt?.toMillis?.();
  return {
    uid: user.uid,
    playerId: cloud.playerId || localSave.shaashboonAccount?.playerId || 'SHA-NEW001',
    displayName: cloud.username || localSave.shaashboonAccount?.displayName || 'لاعب شعشبون',
    avatarId:
      cloud.accountAvatarId ||
      localSave.accountAvatarId ||
      localSave.selectedCharacterId ||
      'mc_flame_hood',
    createdAtIso: createdMs
      ? new Date(createdMs).toISOString()
      : localSave.shaashboonAccount?.createdAtIso || new Date().toISOString(),
    coins: Math.max(cloud.coins ?? 0, localSave.coins),
    highestUnlockedLevel: Math.max(
      cloud.highestUnlockedLevel ?? 1,
      localSave.highestUnlockedLevel
    ),
    totalEnemiesDefeated: Math.max(
      cloud.totalEnemiesDefeated ?? 0,
      localSave.totalEnemiesDefeated
    ),
    totalBossesDefeated: Math.max(
      cloud.totalBossesDefeated ?? 0,
      localSave.totalBossesDefeated ?? 0
    ),
    totalSecretsFound: Math.max(cloud.totalSecretsFound ?? 0, localSave.totalSecretsFound),
    friendsCount: cloud.friendsCount ?? localSave.shaashboonAccount?.friendsCount ?? 0,
    recoveryLinked: Boolean(cloud.recoveryLinked || localSave.shaashboonAccount?.recoveryLinked),
    isAnonymous: user.isAnonymous,
    googleLinked: user.providerData.some((p) => p.providerId === 'google.com'),
  };
}

/**
 * Automatically establishes Firebase Anonymous Auth and ensures a SHA-XXXXXX Player ID exists.
 */
export async function bootstrapShaashboonAccount(
  localSave: SaveData,
  desiredDisplayName?: string,
  desiredPlayerId?: string
): Promise<{
  user: User;
  cloud: CloudUserAccount;
  account: ShaashboonAccountState;
  isFirstAccountCreation: boolean;
}> {
  const user = await ensureShaashboonSession();
  const existing = await fetchCloudAccount(user.uid);
  const nameToUse = (
    desiredDisplayName ||
    existing?.username ||
    localSave.shaashboonAccount?.displayName ||
    localSave.googleProfile?.playerName ||
    'بطل شعشبون'
  )
    .trim()
    .slice(0, 24);

  const cloud = await registerOrUpdateUsernameAndSave(
    user,
    nameToUse.length >= 2 ? nameToUse : 'بطل شعشبون',
    localSave,
    desiredPlayerId || localSave.shaashboonAccount?.playerId
  );

  return {
    user,
    cloud,
    account: buildAccountStateFromCloudAndLocal(user, cloud, localSave),
    isFirstAccountCreation: !existing,
  };
}

/**
 * Encrypts full cross-game progress + SHA-XXXXXX identity into a zero-knowledge recovery vault in Firestore.
 */
export async function createRecoveryBackupVault(
  user: User,
  account: ShaashboonAccountState,
  localSave: SaveData,
  pin: string,
  customKey?: string
): Promise<{ recoveryKey: string; vaultId: string }> {
  const cleanPin = pin.trim();
  if (cleanPin.length < 4 || cleanPin.length > 24) {
    throw new Error('الرمز السري (PIN) يجب أن يتكون من 4 إلى 24 خانة.');
  }
  if (!SHA_PLAYER_ID_REGEX.test(account.playerId)) {
    throw new Error('معرّف SHAASHBOON ID غير جاهز بعد.');
  }

  const recoveryKey = customKey || generateRecoveryKeyCode();
  const normalizedKey = normalizeRecoveryKey(recoveryKey);
  const vaultId = await computeVaultId(normalizedKey);
  const verifierHash = await computeVerifierHash(normalizedKey, cleanPin);

  const payload: RecoverySnapshotPayload = {
    version: 1,
    playerId: account.playerId,
    displayName: account.displayName,
    avatarId: account.avatarId,
    createdAtIso: account.createdAtIso,
    save: localSave,
    jafaritoSave: loadJafaritoSave(),
    chainsSave: loadChainsSave(),
  };

  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const aesKey = await deriveAesKey(normalizedKey, cleanPin, salt);
  const plaintextBytes = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    aesKey,
    plaintextBytes
  );
  const ciphertext = bytesToBase64(new Uint8Array(encryptedBuf));
  if (ciphertext.length > 44000) {
    throw new Error('حجم الحفظ يتجاوز الحد المسموح للنسخة الاحتياطية المشفرة.');
  }

  const vaultRef = doc(db, 'recoveryVault', vaultId);
  const userRef = doc(db, 'users', user.uid);
  try {
    const existingVault = await getDoc(vaultRef);
    const batch = writeBatch(db);
    if (existingVault.exists()) {
      batch.update(vaultRef, {
        ownerUid: user.uid,
        playerId: account.playerId,
        verifierHash,
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        ciphertext,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(vaultRef, {
        ownerUid: user.uid,
        playerId: account.playerId,
        verifierHash,
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        ciphertext,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(userRef, {
      recoveryLinked: true,
      activeRecoveryVaultId: vaultId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { recoveryKey, vaultId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `recoveryVault/${vaultId}`);
  }
}

/**
 * Restores an existing SHA-XXXXXX account + all 4-game saves onto a wiped or new device
 * using the user's Recovery Key + PIN.
 */
export async function restoreAccountFromRecoveryVault(
  recoveryKeyInput: string,
  pin: string,
  currentSave: SaveData
): Promise<{
  user: User;
  restoredSave: SaveData;
  account: ShaashboonAccountState;
}> {
  const normalizedKey = normalizeRecoveryKey(recoveryKeyInput);
  const cleanPin = pin.trim();
  if (normalizedKey.length < 12 || cleanPin.length < 4) {
    throw new Error('يرجى إدخال مفتاح الاسترداد والرمز السري (PIN) بشكل صحيح.');
  }

  const user = await ensureShaashboonSession();
  const vaultId = await computeVaultId(normalizedKey);
  const vaultRef = doc(db, 'recoveryVault', vaultId);

  let snapData: Record<string, unknown> | undefined;
  try {
    const snap = await getDoc(vaultRef);
    if (!snap.exists()) {
      throw new Error('مفتاح الاسترداد غير موجود أو غير صحيح.');
    }
    snapData = snap.data() as Record<string, unknown>;
  } catch (err) {
    if (err instanceof Error && err.message.includes('غير موجود')) throw err;
    handleFirestoreError(err, OperationType.GET, `recoveryVault/${vaultId}`);
  }

  const verifierHash = await computeVerifierHash(normalizedKey, cleanPin);
  if (snapData?.verifierHash !== verifierHash) {
    throw new Error('الرمز السري (PIN) غير صحيح لهذا المفتاح.');
  }

  let payload: RecoverySnapshotPayload;
  try {
    const salt = base64ToBytes(String(snapData.salt ?? ''));
    const iv = base64ToBytes(String(snapData.iv ?? ''));
    const cipherBytes = base64ToBytes(String(snapData.ciphertext ?? ''));
    const aesKey = await deriveAesKey(normalizedKey, cleanPin, salt);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      aesKey,
      cipherBytes as unknown as BufferSource
    );
    payload = JSON.parse(new TextDecoder().decode(decrypted)) as RecoverySnapshotPayload;
  } catch {
    throw new Error('تعذر فك تشفير النسخة الاحتياطية. تحقق من المفتاح والرمز السري.');
  }

  const recoveredPid = String(payload.playerId || snapData.playerId || '');
  const recoveredName = (payload.displayName || 'بطل شعشبون').trim().slice(0, 24);
  const recoveredAvatar = (payload.avatarId || 'mc_flame_hood').slice(0, 40);

  if (!SHA_PLAYER_ID_REGEX.test(recoveredPid)) {
    throw new Error('بيانات المعرّف داخل النسخة الاحتياطية غير صالحة.');
  }

  if (payload.jafaritoSave) {
    persistJafaritoSave(payload.jafaritoSave);
  }
  if (payload.chainsSave) {
    persistChainsSave(payload.chainsSave);
  }

  const mergedSave: SaveData = {
    ...currentSave,
    ...(payload.save || {}),
    coins: Math.max(currentSave.coins, payload.save?.coins ?? 0),
    highestUnlockedLevel: Math.max(
      currentSave.highestUnlockedLevel,
      payload.save?.highestUnlockedLevel ?? 1
    ),
    accountAvatarId: recoveredAvatar,
    shaashboonAccount: {
      uid: user.uid,
      playerId: recoveredPid,
      displayName: recoveredName,
      avatarId: recoveredAvatar,
      createdAtIso: payload.createdAtIso || new Date().toISOString(),
      onboardingCompleted: true,
      recoveryLinked: true,
      friendsCount: payload.save?.shaashboonAccount?.friendsCount ?? 0,
    },
  };

  try {
    const userRef = doc(db, 'users', user.uid);
    const existingUser = await getDoc(userRef);
    const profRef = doc(db, 'publicProfiles', user.uid);
    const existingProf = await getDoc(profRef);
    const pidRef = doc(db, 'playerIds', recoveredPid);
    const existingPid = await getDoc(pidRef);

    const boundedChars =
      mergedSave.purchasedCharacters.length > 0
        ? mergedSave.purchasedCharacters.slice(0, 60)
        : ['mc_flame_hood'];

    const batch = writeBatch(db);
    batch.update(vaultRef, {
      ownerUid: user.uid,
      updatedAt: serverTimestamp(),
    });

    const userFields = {
      uid: user.uid,
      username: recoveredName,
      playerId: recoveredPid,
      coins: Math.min(10000000, Math.max(0, mergedSave.coins)),
      highestUnlockedLevel: Math.min(100, Math.max(1, mergedSave.highestUnlockedLevel)),
      selectedCharacterId: mergedSave.selectedCharacterId.slice(0, 40),
      accountAvatarId: recoveredAvatar,
      purchasedCharacters: boundedChars,
      totalEnemiesDefeated: Math.max(0, mergedSave.totalEnemiesDefeated),
      totalBossesDefeated: Math.max(0, mergedSave.totalBossesDefeated ?? 0),
      totalSecretsFound: Math.max(0, mergedSave.totalSecretsFound),
      friendsCount: mergedSave.shaashboonAccount?.friendsCount ?? 0,
      recoveryLinked: true,
      activeRecoveryVaultId: vaultId,
      updatedAt: serverTimestamp(),
    };
    if (existingUser.exists()) {
      batch.update(userRef, userFields);
    } else {
      batch.set(userRef, { ...userFields, createdAt: serverTimestamp() });
    }

    const profFields = {
      uid: user.uid,
      playerId: recoveredPid,
      displayName: recoveredName,
      avatarId: recoveredAvatar,
      friendsCount: mergedSave.shaashboonAccount?.friendsCount ?? 0,
      highestUnlockedLevel: Math.min(100, Math.max(1, mergedSave.highestUnlockedLevel)),
      totalEnemiesDefeated: Math.max(0, mergedSave.totalEnemiesDefeated),
      totalBossesDefeated: Math.max(0, mergedSave.totalBossesDefeated ?? 0),
      updatedAt: serverTimestamp(),
    };
    if (existingProf.exists()) {
      batch.update(profRef, profFields);
    } else {
      batch.set(profRef, { ...profFields, createdAt: serverTimestamp() });
    }

    if (!existingPid.exists()) {
      batch.set(pidRef, {
        uid: user.uid,
        playerId: recoveredPid,
        username: recoveredName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(pidRef, {
        uid: user.uid,
        username: recoveredName,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    const refreshedCloud = (await fetchCloudAccount(user.uid))!;
    return {
      user,
      restoredSave: mergedSave,
      account: buildAccountStateFromCloudAndLocal(user, refreshedCloud, mergedSave),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `recoveryVault/${vaultId}`);
  }
}

export async function shareShaashboonIdText(
  displayName: string,
  playerId: string
): Promise<'shared' | 'copied'> {
  const message = `أضفني في منصة ألعاب SHAASHBOON!\nالاسم: ${displayName}\nالمعرّف: ${playerId}`;
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: 'معرّف SHAASHBOON ID',
        text: message,
      });
      return 'shared';
    } catch {
      // Fallback to clipboard if share cancelled or unsupported
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(playerId);
  }
  return 'copied';
}
