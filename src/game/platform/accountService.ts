import {
  CloudUserAccount,
  createRecoveryBackupVaultApi,
  ensureShaashboonSession,
  GuestSessionUser,
  guestToCloudAccount,
  restoreRecoveryBackupVaultApi,
  SHA_PLAYER_ID_REGEX,
  syncGuestSaveNow,
  updateGuestDisplayName,
} from './guestClient';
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
  user: GuestSessionUser,
  cloud: CloudUserAccount,
  localSave: SaveData
): ShaashboonAccountState {
  return {
    uid: user.uid,
    playerId: cloud.playerId || user.playerId || localSave.shaashboonAccount?.playerId || 'SHA-NEW001',
    displayName:
      cloud.displayName ||
      cloud.username ||
      user.displayName ||
      localSave.shaashboonAccount?.displayName ||
      'لاعب شعشبون',
    avatarId:
      cloud.accountAvatarId ||
      user.avatarId ||
      localSave.accountAvatarId ||
      localSave.selectedCharacterId ||
      'mc_flame_hood',
    createdAtIso:
      cloud.createdAtIso ||
      user.createdAtIso ||
      localSave.shaashboonAccount?.createdAtIso ||
      new Date().toISOString(),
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
    isAnonymous: true,
    googleLinked: false,
  };
}

/**
 * Automatically establishes an offline local Guest Account (zero forced login, zero Firebase, zero server)
 * and ensures a fixed immutable SHA-XXXXXX Player ID + editable display name exist.
 */
export async function bootstrapShaashboonAccount(
  localSave: SaveData,
  desiredDisplayName?: string
): Promise<{
  user: GuestSessionUser;
  cloud: CloudUserAccount;
  account: ShaashboonAccountState;
  isFirstAccountCreation: boolean;
}> {
  const cleanDesired = desiredDisplayName?.trim().slice(0, 24);
  let guest = await ensureShaashboonSession(
    cleanDesired && cleanDesired.length >= 2 ? cleanDesired : undefined,
    localSave.accountAvatarId || localSave.selectedCharacterId
  );

  if (cleanDesired && cleanDesired.length >= 2 && cleanDesired !== guest.displayName) {
    guest = await updateGuestDisplayName(cleanDesired);
  }

  // Hydrate sub-game save blobs stored locally on the device
  const blob = guest.saveBlob as
    | { jafaritoSave?: JafaritoSaveData; chainsSave?: ChainsSaveData }
    | null
    | undefined;
  if (blob?.jafaritoSave) {
    const curJaf = loadJafaritoSave();
    persistJafaritoSave({
      ...curJaf,
      ...blob.jafaritoSave,
      totalEscapes: Math.max(curJaf.totalEscapes, blob.jafaritoSave.totalEscapes ?? 0),
    });
  }
  if (blob?.chainsSave) {
    const curCh = loadChainsSave();
    persistChainsSave({
      ...curCh,
      ...blob.chainsSave,
      highestCheckpointIndex: Math.max(
        curCh.highestCheckpointIndex,
        blob.chainsSave.highestCheckpointIndex ?? 0
      ),
      completions: Math.max(curCh.completions, blob.chainsSave.completions ?? 0),
    });
  }

  const syncedGuest = await syncGuestSaveNow(localSave);
  const cloud = guestToCloudAccount(syncedGuest);

  return {
    user: syncedGuest,
    cloud,
    account: buildAccountStateFromCloudAndLocal(syncedGuest, cloud, localSave),
    isFirstAccountCreation: false,
  };
}

/**
 * Encrypts full cross-game progress + immutable SHA-XXXXXX identity into a local AES-GCM recovery vault on this device.
 */
export async function createRecoveryBackupVault(
  _user: GuestSessionUser,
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
  if (ciphertext.length > 96000) {
    throw new Error('حجم الحفظ يتجاوز الحد المسموح للنسخة الاحتياطية المشفرة.');
  }

  await createRecoveryBackupVaultApi({
    vaultId,
    verifierHash,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext,
  });

  return { recoveryKey, vaultId };
}

/**
 * Restores an existing SHA-XXXXXX account + all 4-game saves onto a wiped or new device
 * using the player's Recovery Key + PIN.
 */
export async function restoreAccountFromRecoveryVault(
  recoveryKeyInput: string,
  pin: string,
  currentSave: SaveData
): Promise<{
  user: GuestSessionUser;
  restoredSave: SaveData;
  account: ShaashboonAccountState;
}> {
  const normalizedKey = normalizeRecoveryKey(recoveryKeyInput);
  const cleanPin = pin.trim();
  if (normalizedKey.length < 12 || cleanPin.length < 4) {
    throw new Error('يرجى إدخال مفتاح الاسترداد والرمز السري (PIN) بشكل صحيح.');
  }

  const vaultId = await computeVaultId(normalizedKey);
  const verifierHash = await computeVerifierHash(normalizedKey, cleanPin);

  const { vault, guest } = await restoreRecoveryBackupVaultApi({
    vaultId,
    verifierHash,
  });

  let payload: RecoverySnapshotPayload;
  try {
    const salt = base64ToBytes(String(vault.salt ?? ''));
    const iv = base64ToBytes(String(vault.iv ?? ''));
    const cipherBytes = base64ToBytes(String(vault.ciphertext ?? ''));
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

  const recoveredPid = guest.playerId || String(payload.playerId || vault.playerId || '');
  const recoveredName = guest.displayName || (payload.displayName || 'لاعب شعشبون').trim().slice(0, 24);
  const recoveredAvatar = guest.avatarId || (payload.avatarId || 'mc_flame_hood').slice(0, 40);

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
    coins: Math.max(currentSave.coins, guest.coins ?? 0, payload.save?.coins ?? 0),
    highestUnlockedLevel: Math.max(
      currentSave.highestUnlockedLevel,
      guest.highestUnlockedLevel ?? 1,
      payload.save?.highestUnlockedLevel ?? 1
    ),
    accountAvatarId: recoveredAvatar,
    shaashboonAccount: {
      uid: guest.uid,
      playerId: recoveredPid,
      displayName: recoveredName,
      avatarId: recoveredAvatar,
      createdAtIso: guest.createdAtIso || payload.createdAtIso || new Date().toISOString(),
      onboardingCompleted: true,
      recoveryLinked: true,
      friendsCount: guest.friendsCount ?? payload.save?.shaashboonAccount?.friendsCount ?? 0,
    },
  };

  const syncedGuest = await syncGuestSaveNow(mergedSave, {
    jafaritoSave: payload.jafaritoSave,
    chainsSave: payload.chainsSave,
  });
  const cloud = guestToCloudAccount(syncedGuest);

  return {
    user: syncedGuest,
    restoredSave: mergedSave,
    account: buildAccountStateFromCloudAndLocal(syncedGuest, cloud, mergedSave),
  };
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
