import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';
import { SaveData } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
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
      const nextPayload = {
        username: cleanName,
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
      await updateDoc(doc(db, 'users', user.uid), nextPayload);
      const refreshed = await getDoc(doc(db, 'users', user.uid));
      return refreshed.data() as CloudUserAccount;
    } else {
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        username: cleanName,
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

