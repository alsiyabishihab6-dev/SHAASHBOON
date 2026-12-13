import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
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
  usernameLower?: string;
  playerId?: string;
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

// Synchronous SHA-256 hex digest for deterministic bounded-length email fallback on long Arabic usernames
function sha256HexSync(bytes: Uint8Array): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H, (word) => word.toString(16).padStart(8, '0')).join('');
}

/**
 * Deterministically converts any Arabic or English username into an internal Hex email
 * matching `u_<hex>@shaashboon.app` (bounded within RFC 64-char local-part limit).
 */
export function usernameToInternalEmail(username: string): string {
  const cleanLower = username.trim().toLowerCase();
  const encoder = new TextEncoder();
  const utf8Bytes = encoder.encode(cleanLower);
  const rawHex = Array.from(utf8Bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  if (rawHex.length > 0 && rawHex.length <= 60) {
    return `u_${rawHex}@shaashboon.app`;
  }
  const digestHex = sha256HexSync(utf8Bytes).slice(0, 58);
  return `u_${digestHex}@shaashboon.app`;
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export function formatFirebaseAuthErrorAr(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/email-already-in-use' || msg.includes('email-already-in-use')) {
    return 'اسم المستخدم مستخدم بالفعل، اختر اسماً آخر أو اضغط «تسجيل الدخول».';
  }
  if (code === 'auth/user-not-found' || msg.includes('user-not-found')) {
    return 'اسم المستخدم غير موجود، يمكنك إنشاء حساب جديد.';
  }
  if (code === 'auth/wrong-password' || msg.includes('wrong-password')) {
    return 'كلمة المرور غير صحيحة.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/invalid-login-credentials' ||
    msg.includes('invalid-credential') ||
    msg.includes('invalid-login-credentials')
  ) {
    return 'اسم المستخدم غير موجود أو كلمة المرور غير صحيحة.';
  }
  if (code === 'auth/weak-password' || msg.includes('weak-password')) {
    return 'كلمة المرور ضعيفة، يجب أن تتكون من 6 أحرف على الأقل.';
  }
  if (code === 'auth/invalid-email' || msg.includes('invalid-email')) {
    return 'اسم المستخدم غير صالح، يرجى كتابة اسم واضح من حرفين على الأقل.';
  }
  if (code === 'auth/too-many-requests' || msg.includes('too-many-requests')) {
    return 'تم تنفيذ محاولات كثيرة، يرجى الانتظار قليلاً ثم المحاولة مجدداً.';
  }
  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return 'خدمة تسجيل الدخول بالاسم وكلمة المرور غير مفعّلة في إعدادات Firebase (Email/Password).';
  }
  if (
    code === 'auth/network-request-failed' ||
    msg.includes('network-request-failed') ||
    msg.includes('Failed to fetch')
  ) {
    return 'تعذر الاتصال بالخادم، تحقق من اتصال الإنترنت.';
  }
  return msg;
}

export async function registerWithUsername(
  username: string,
  password: string,
  localSave: SaveData
): Promise<{ user: User; account: CloudUserAccount }> {
  const cleanName = username.trim().slice(0, 24);
  if (cleanName.length < 2) {
    throw new Error('يجب أن يتكون اسم المستخدم من حرفين على الأقل.');
  }
  if (password.length < 6) {
    throw new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
  }

  const email = usernameToInternalEmail(cleanName);
  let user: User;
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    user = cred.user;
  } catch (err) {
    throw new Error(formatFirebaseAuthErrorAr(err));
  }

  await updateProfile(user, { displayName: cleanName }).catch(() => {});
  const account = await registerOrUpdateUsernameAndSave(user, cleanName, localSave);
  return { user, account };
}

export async function signInWithUsername(
  username: string,
  password: string,
  localSave: SaveData
): Promise<{ user: User; account: CloudUserAccount }> {
  const cleanName = username.trim().slice(0, 24);
  if (cleanName.length < 2) {
    throw new Error('يجب أن يتكون اسم المستخدم من حرفين على الأقل.');
  }
  if (password.length < 6) {
    throw new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
  }

  const email = usernameToInternalEmail(cleanName);
  let user: User;
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    user = cred.user;
  } catch (err) {
    throw new Error(formatFirebaseAuthErrorAr(err));
  }

  const resolvedName = (user.displayName && user.displayName.trim().slice(0, 24)) || cleanName;
  if (user.displayName !== resolvedName) {
    await updateProfile(user, { displayName: resolvedName }).catch(() => {});
  }

  const existing = await fetchCloudAccount(user.uid).catch(() => null);
  if (!existing || !existing.usernameLower) {
    const account = await registerOrUpdateUsernameAndSave(
      user,
      existing?.username || resolvedName,
      localSave
    );
    return { user, account };
  }

  return { user, account: existing };
}

export async function signOutAccount(): Promise<void> {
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
  const cleanLower = cleanName.toLowerCase();

  if (user.displayName !== cleanName) {
    await updateProfile(user, { displayName: cleanName }).catch(() => {});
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
      const prevRaw = existingUser.data() as Record<string, unknown>;
      const prev = prevRaw as unknown as CloudUserAccount;
      const mergedChars = Array.from(
        new Set([...(prev.purchasedCharacters || []), ...boundedChars])
      ).slice(0, 60);
      const assignedPid =
        prev.playerId && /^JAF-[A-Z0-9]{6}$/.test(prev.playerId)
          ? prev.playerId
          : await findAvailablePlayerId(user.uid);
      const nextPayload: Record<string, unknown> = {
        username: cleanName,
        usernameLower: cleanLower,
        playerId: assignedPid,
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
      if ('email' in prevRaw) {
        nextPayload.email = deleteField();
      }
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
        usernameLower: cleanLower,
        playerId: assignedPid,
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
  const cleanName = username.trim().slice(0, 24);
  if (cleanName.length < 2) return;
  const boundedChars = localSave.purchasedCharacters.slice(0, 60);
  if (boundedChars.length === 0) boundedChars.push('mc_flame_hood');
  const avatarId = (localSave.accountAvatarId || localSave.selectedCharacterId || 'mc_flame_hood').slice(0, 40);
  try {
    const existingUser = await getDoc(doc(db, 'users', user.uid));
    if (!existingUser.exists()) return;
    const prevRaw = existingUser.data() as Record<string, unknown>;
    const payload: Record<string, unknown> = {
      username: cleanName,
      usernameLower: cleanName.toLowerCase(),
      coins: Math.min(10000000, Math.max(0, localSave.coins)),
      highestUnlockedLevel: Math.min(100, Math.max(1, localSave.highestUnlockedLevel)),
      selectedCharacterId: localSave.selectedCharacterId.slice(0, 40),
      accountAvatarId: avatarId,
      purchasedCharacters: boundedChars,
      totalEnemiesDefeated: Math.max(0, localSave.totalEnemiesDefeated),
      totalBossesDefeated: Math.max(0, localSave.totalBossesDefeated ?? 0),
      totalSecretsFound: Math.max(0, localSave.totalSecretsFound),
      updatedAt: serverTimestamp(),
    };
    if ('email' in prevRaw) {
      payload.email = deleteField();
    }
    await updateDoc(doc(db, 'users', user.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function lookupRegisteredPlayerByUsername(
  queryName: string
): Promise<{ uid: string; username: string; playerId?: string } | null> {
  const cleanName = queryName.trim().slice(0, 24);
  if (cleanName.length < 2) return null;
  const cleanLower = cleanName.toLowerCase();

  try {
    const q = query(
      collection(db, 'users'),
      where('usernameLower', '==', cleanLower),
      limit(5)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const docData = snap.docs[0].data() as {
        uid?: string;
        username?: string;
        playerId?: string;
      };
      if (docData?.uid && docData?.username) {
        return {
          uid: docData.uid,
          username: docData.username,
          playerId: docData.playerId,
        };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }

  const key = normalizeUsernameKey(cleanName);
  try {
    const snap = await getDoc(doc(db, 'usernames', key));
    if (!snap.exists()) return null;
    const data = snap.data() as { uid?: string; username?: string };
    if (!data?.uid || !data?.username) return null;
    return { uid: data.uid, username: data.username };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${key}`);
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
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `playerIds/${upperPid}`);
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
    throw new Error('سجّل دخولك باسم مستخدم صحيح أولاً قبل إرسال طلبات الصداقة.');
  }
  const target = await lookupPlayerByIdOrUsername(targetUsernameOrId);
  if (!target) {
    throw new Error('لم يتم العثور على لاعب مسجل بهذا الاسم.');
  }
  if (target.uid === user.uid) {
    throw new Error('لا يمكنك إضافة نفسك كصديق.');
  }

  const friendCheckPath = `users/${user.uid}/friends/${target.uid}`;
  try {
    const existingFriend = await getDoc(doc(db, 'users', user.uid, 'friends', target.uid));
    if (existingFriend.exists()) {
      throw new Error(`${target.username} موجود بالفعل في قائمة أصدقائك!`);
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('بالفعل')) throw err;
    handleFirestoreError(err, OperationType.GET, friendCheckPath);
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
    // If reverse document does not exist or cannot be read prior to creation, proceed carefully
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
