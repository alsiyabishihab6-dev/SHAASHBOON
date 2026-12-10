import crypto from 'crypto';
import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';

export const SHA_PLAYER_ID_REGEX = /^SHA-[A-Z0-9]{6}$/;
const PLAYER_ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export interface GuestRow {
  uid: string;
  player_id: string;
  display_name: string;
  normalized_name: string;
  avatar_id: string;
  device_pub_jwk: string | null;
  session_token_hash: string;
  coins: number;
  highest_unlocked_level: number;
  selected_character_id: string;
  purchased_characters_json: string;
  total_enemies_defeated: number;
  total_bosses_defeated: number;
  total_secrets_found: number;
  save_blob_json: string | null;
  recovery_linked: number;
  created_at_ms: number;
  updated_at_ms: number;
}

export interface RecoveryVaultRow {
  vault_id: string;
  owner_uid: string;
  player_id: string;
  verifier_hash: string;
  salt: string;
  iv: string;
  ciphertext: string;
  created_at_ms: number;
  updated_at_ms: number;
}

export function isUniqueDisplayNamesEnabled(): boolean {
  return process.env.UNIQUE_DISPLAY_NAMES !== 'false';
}

export function normalizeDisplayNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
}

const dbPathRaw = process.env.DATABASE_PATH?.trim() || path.resolve(process.cwd(), 'data', 'shaashboon.sqlite');
const resolvedDbPath = path.resolve(dbPathRaw);
fs.mkdirSync(path.dirname(resolvedDbPath), { recursive: true });

export const sqliteDb = new DatabaseSync(resolvedDbPath);
sqliteDb.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS guests (
    uid TEXT PRIMARY KEY,
    player_id TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    avatar_id TEXT NOT NULL DEFAULT 'mc_flame_hood',
    device_pub_jwk TEXT,
    session_token_hash TEXT NOT NULL,
    coins INTEGER NOT NULL DEFAULT 120,
    highest_unlocked_level INTEGER NOT NULL DEFAULT 1,
    selected_character_id TEXT NOT NULL DEFAULT 'mc_flame_hood',
    purchased_characters_json TEXT NOT NULL DEFAULT '["mc_flame_hood"]',
    total_enemies_defeated INTEGER NOT NULL DEFAULT 0,
    total_bosses_defeated INTEGER NOT NULL DEFAULT 0,
    total_secrets_found INTEGER NOT NULL DEFAULT 0,
    save_blob_json TEXT,
    recovery_linked INTEGER NOT NULL DEFAULT 0,
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_guests_normalized_name ON guests(normalized_name);
  CREATE INDEX IF NOT EXISTS idx_guests_player_id ON guests(player_id);

  CREATE TABLE IF NOT EXISTS friends (
    uid TEXT NOT NULL,
    friend_uid TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL,
    PRIMARY KEY (uid, friend_uid),
    FOREIGN KEY (uid) REFERENCES guests(uid) ON DELETE CASCADE,
    FOREIGN KEY (friend_uid) REFERENCES guests(uid) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS friend_requests (
    id TEXT PRIMARY KEY,
    from_uid TEXT NOT NULL,
    to_uid TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    FOREIGN KEY (from_uid) REFERENCES guests(uid) ON DELETE CASCADE,
    FOREIGN KEY (to_uid) REFERENCES guests(uid) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_fr_to_uid ON friend_requests(to_uid, status);
  CREATE INDEX IF NOT EXISTS idx_fr_from_uid ON friend_requests(from_uid, status);

  CREATE TABLE IF NOT EXISTS recovery_vaults (
    vault_id TEXT PRIMARY KEY,
    owner_uid TEXT NOT NULL,
    player_id TEXT NOT NULL,
    verifier_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    iv TEXT NOT NULL,
    ciphertext TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    FOREIGN KEY (owner_uid) REFERENCES guests(uid) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS match_results (
    id TEXT PRIMARY KEY,
    game_id TEXT NOT NULL,
    room_code TEXT NOT NULL,
    mode TEXT NOT NULL,
    winner_uid TEXT,
    participants_json TEXT NOT NULL,
    summary_json TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_match_results_created ON match_results(created_at_ms DESC);
`);

// Runtime HMAC signing secret (env-configurable, cryptographic fallback in memory)
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function issueSessionToken(uid: string): { token: string; tokenHash: string } {
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = `${uid}.${nonce}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
  const token = `${payload}.${sig}`;
  return { token, tokenHash: sha256Hex(token) };
}

export function verifySessionToken(token: string | null | undefined): GuestRow | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;
  const [uid, nonce, sig] = parts;
  if (!uid || !nonce || !sig || sig.length !== 64) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${uid}.${nonce}`)
    .digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  const guest = getGuestByUid(uid);
  if (!guest) return null;
  const presentedHash = Buffer.from(sha256Hex(token.trim()), 'hex');
  const storedHash = Buffer.from(guest.session_token_hash, 'hex');
  if (presentedHash.length !== storedHash.length || !crypto.timingSafeEqual(presentedHash, storedHash)) {
    return null;
  }
  return guest;
}

export function getGuestByUid(uid: string): GuestRow | null {
  const row = sqliteDb.prepare('SELECT * FROM guests WHERE uid = ?').get(uid) as GuestRow | undefined;
  return row ?? null;
}

export function getGuestByPlayerId(playerId: string): GuestRow | null {
  const clean = playerId.trim().toUpperCase();
  const row = sqliteDb
    .prepare('SELECT * FROM guests WHERE player_id = ?')
    .get(clean) as GuestRow | undefined;
  return row ?? null;
}

export function getGuestByNormalizedName(name: string): GuestRow | null {
  const norm = normalizeDisplayNameKey(name);
  const row = sqliteDb
    .prepare('SELECT * FROM guests WHERE normalized_name = ? LIMIT 1')
    .get(norm) as GuestRow | undefined;
  return row ?? null;
}

export function findGuestByDeviceKey(devicePubJwkJson: string): GuestRow | null {
  const row = sqliteDb
    .prepare('SELECT * FROM guests WHERE device_pub_jwk = ? LIMIT 1')
    .get(devicePubJwkJson) as GuestRow | undefined;
  return row ?? null;
}

function generateUniquePlayerId(): string {
  for (let i = 0; i < 40; i++) {
    const bytes = crypto.randomBytes(6);
    let code = '';
    for (let j = 0; j < 6; j++) {
      code += PLAYER_ID_ALPHABET[bytes[j] % PLAYER_ID_ALPHABET.length];
    }
    const candidate = `SHA-${code}`;
    if (!getGuestByPlayerId(candidate)) {
      return candidate;
    }
  }
  return `SHA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function generateAutoGuestName(): string {
  for (let i = 0; i < 30; i++) {
    const num = 1000 + crypto.randomInt(9000);
    const candidate = `لاعب_${num}`;
    if (!getGuestByNormalizedName(candidate)) {
      return candidate;
    }
  }
  return `لاعب_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function checkDisplayNameAvailability(
  nameRaw: string,
  excludeUid?: string | null
): { valid: boolean; available: boolean; sanitized: string; reasonAr?: string } {
  const sanitized = sanitizeDisplayName(nameRaw);
  if (sanitized.length < 2) {
    return {
      valid: false,
      available: false,
      sanitized,
      reasonAr: 'يجب أن يتكون اسم اللاعب من حرفين على الأقل (حتى 24 حرفاً).',
    };
  }
  if (!isUniqueDisplayNamesEnabled()) {
    return { valid: true, available: true, sanitized };
  }
  const norm = normalizeDisplayNameKey(sanitized);
  const existing = excludeUid
    ? (sqliteDb
        .prepare('SELECT uid FROM guests WHERE normalized_name = ? AND uid != ? LIMIT 1')
        .get(norm, excludeUid) as { uid: string } | undefined)
    : (sqliteDb
        .prepare('SELECT uid FROM guests WHERE normalized_name = ? LIMIT 1')
        .get(norm) as { uid: string } | undefined);

  if (existing) {
    return {
      valid: true,
      available: false,
      sanitized,
      reasonAr: 'هذا الاسم مستخدم بالفعل من لاعب آخر، اختر اسماً مختلفاً.',
    };
  }
  return { valid: true, available: true, sanitized };
}

export function createGuestAccount(opts?: {
  devicePubJwk?: string | null;
  preferredName?: string | null;
  avatarId?: string | null;
}): { guest: GuestRow; token: string } {
  const uid = `gst_${crypto.randomBytes(10).toString('hex')}`;
  const playerId = generateUniquePlayerId();
  let displayName = generateAutoGuestName();
  if (opts?.preferredName) {
    const check = checkDisplayNameAvailability(opts.preferredName, null);
    if (check.valid && check.available) {
      displayName = check.sanitized;
    }
  }
  const avatarId = (opts?.avatarId || 'mc_flame_hood').slice(0, 40);
  const { token, tokenHash } = issueSessionToken(uid);
  const now = Date.now();

  sqliteDb
    .prepare(
      `INSERT INTO guests (
        uid, player_id, display_name, normalized_name, avatar_id,
        device_pub_jwk, session_token_hash,
        coins, highest_unlocked_level, selected_character_id, purchased_characters_json,
        total_enemies_defeated, total_bosses_defeated, total_secrets_found,
        save_blob_json, recovery_linked, created_at_ms, updated_at_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 120, 1, 'mc_flame_hood', '["mc_flame_hood"]', 0, 0, 0, NULL, 0, ?, ?)`
    )
    .run(
      uid,
      playerId,
      displayName,
      normalizeDisplayNameKey(displayName),
      avatarId,
      opts?.devicePubJwk ?? null,
      tokenHash,
      now,
      now
    );

  const guest = getGuestByUid(uid)!;
  return { guest, token };
}

export function rotateGuestSessionToken(uid: string, devicePubJwk?: string | null): {
  guest: GuestRow;
  token: string;
} {
  const { token, tokenHash } = issueSessionToken(uid);
  const now = Date.now();
  if (devicePubJwk) {
    sqliteDb
      .prepare('UPDATE guests SET session_token_hash = ?, device_pub_jwk = ?, updated_at_ms = ? WHERE uid = ?')
      .run(tokenHash, devicePubJwk, now, uid);
  } else {
    sqliteDb
      .prepare('UPDATE guests SET session_token_hash = ?, updated_at_ms = ? WHERE uid = ?')
      .run(tokenHash, now, uid);
  }
  return { guest: getGuestByUid(uid)!, token };
}

export function updateGuestDisplayName(
  uid: string,
  newNameRaw: string
): { ok: true; guest: GuestRow } | { ok: false; status: number; messageAr: string } {
  const sanitized = sanitizeDisplayName(newNameRaw);
  if (sanitized.length < 2) {
    return {
      ok: false,
      status: 400,
      messageAr: 'يجب أن يتكون اسم اللاعب من حرفين على الأقل (حتى 24 حرفاً).',
    };
  }
  const norm = normalizeDisplayNameKey(sanitized);

  sqliteDb.exec('BEGIN IMMEDIATE');
  try {
    if (isUniqueDisplayNamesEnabled()) {
      const conflict = sqliteDb
        .prepare('SELECT uid FROM guests WHERE normalized_name = ? AND uid != ? LIMIT 1')
        .get(norm, uid) as { uid: string } | undefined;
      if (conflict) {
        sqliteDb.exec('ROLLBACK');
        return {
          ok: false,
          status: 409,
          messageAr: 'هذا الاسم مستخدم بالفعل من لاعب آخر، اختر اسماً فريداً.',
        };
      }
    }
    const now = Date.now();
    sqliteDb
      .prepare('UPDATE guests SET display_name = ?, normalized_name = ?, updated_at_ms = ? WHERE uid = ?')
      .run(sanitized, norm, now, uid);
    sqliteDb.exec('COMMIT');
    const guest = getGuestByUid(uid);
    if (!guest) {
      return { ok: false, status: 404, messageAr: 'الحساب غير موجود.' };
    }
    return { ok: true, guest };
  } catch (err) {
    try {
      sqliteDb.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw err;
  }
}

export function updateGuestAvatar(uid: string, avatarId: string): GuestRow | null {
  const clean = avatarId.trim().slice(0, 40) || 'mc_flame_hood';
  sqliteDb
    .prepare('UPDATE guests SET avatar_id = ?, updated_at_ms = ? WHERE uid = ?')
    .run(clean, Date.now(), uid);
  return getGuestByUid(uid);
}

export function getFriendsCount(uid: string): number {
  const row = sqliteDb
    .prepare('SELECT COUNT(*) AS cnt FROM friends WHERE uid = ?')
    .get(uid) as { cnt: number } | undefined;
  return Number(row?.cnt ?? 0);
}

export function serializeGuestAccount(guest: GuestRow) {
  let purchasedCharacters: string[] = ['mc_flame_hood'];
  try {
    const parsed = JSON.parse(guest.purchased_characters_json);
    if (Array.isArray(parsed)) {
      purchasedCharacters = parsed.map((x) => String(x)).slice(0, 60);
    }
  } catch {
    purchasedCharacters = ['mc_flame_hood'];
  }
  let saveBlob: Record<string, unknown> | null = null;
  if (guest.save_blob_json) {
    try {
      saveBlob = JSON.parse(guest.save_blob_json) as Record<string, unknown>;
    } catch {
      saveBlob = null;
    }
  }
  return {
    uid: guest.uid,
    playerId: guest.player_id,
    displayName: guest.display_name,
    avatarId: guest.avatar_id,
    coins: guest.coins,
    highestUnlockedLevel: guest.highest_unlocked_level,
    selectedCharacterId: guest.selected_character_id,
    purchasedCharacters,
    totalEnemiesDefeated: guest.total_enemies_defeated,
    totalBossesDefeated: guest.total_bosses_defeated,
    totalSecretsFound: guest.total_secrets_found,
    friendsCount: getFriendsCount(guest.uid),
    recoveryLinked: Boolean(guest.recovery_linked),
    createdAtIso: new Date(guest.created_at_ms).toISOString(),
    updatedAtIso: new Date(guest.updated_at_ms).toISOString(),
    saveBlob,
  };
}

export function syncGuestCloudSave(
  uid: string,
  payload: {
    coins?: number;
    highestUnlockedLevel?: number;
    selectedCharacterId?: string;
    avatarId?: string;
    purchasedCharacters?: string[];
    totalEnemiesDefeated?: number;
    totalBossesDefeated?: number;
    totalSecretsFound?: number;
    saveBlob?: Record<string, unknown> | null;
  }
): GuestRow | null {
  const current = getGuestByUid(uid);
  if (!current) return null;

  let prevChars: string[] = ['mc_flame_hood'];
  try {
    const parsed = JSON.parse(current.purchased_characters_json);
    if (Array.isArray(parsed)) prevChars = parsed.map(String);
  } catch {
    prevChars = ['mc_flame_hood'];
  }
  const incomingChars = Array.isArray(payload.purchasedCharacters)
    ? payload.purchasedCharacters.map(String)
    : [];
  const mergedChars = Array.from(new Set([...prevChars, ...incomingChars])).slice(0, 60);
  if (mergedChars.length === 0) mergedChars.push('mc_flame_hood');

  const coins =
    typeof payload.coins === 'number' && Number.isFinite(payload.coins)
      ? Math.min(10_000_000, Math.max(0, Math.floor(payload.coins)))
      : current.coins;
  const highestLevel =
    typeof payload.highestUnlockedLevel === 'number' && Number.isFinite(payload.highestUnlockedLevel)
      ? Math.min(100, Math.max(current.highest_unlocked_level, Math.floor(payload.highestUnlockedLevel)))
      : current.highest_unlocked_level;
  const selectedChar =
    typeof payload.selectedCharacterId === 'string' && payload.selectedCharacterId.trim()
      ? payload.selectedCharacterId.trim().slice(0, 40)
      : current.selected_character_id;
  const avatarId =
    typeof payload.avatarId === 'string' && payload.avatarId.trim()
      ? payload.avatarId.trim().slice(0, 40)
      : current.avatar_id;
  const enemies =
    typeof payload.totalEnemiesDefeated === 'number' && Number.isFinite(payload.totalEnemiesDefeated)
      ? Math.max(current.total_enemies_defeated, Math.floor(payload.totalEnemiesDefeated))
      : current.total_enemies_defeated;
  const bosses =
    typeof payload.totalBossesDefeated === 'number' && Number.isFinite(payload.totalBossesDefeated)
      ? Math.max(current.total_bosses_defeated, Math.floor(payload.totalBossesDefeated))
      : current.total_bosses_defeated;
  const secrets =
    typeof payload.totalSecretsFound === 'number' && Number.isFinite(payload.totalSecretsFound)
      ? Math.max(current.total_secrets_found, Math.floor(payload.totalSecretsFound))
      : current.total_secrets_found;

  let nextSaveBlobJson = current.save_blob_json;
  if (payload.saveBlob && typeof payload.saveBlob === 'object') {
    const serialized = JSON.stringify(payload.saveBlob);
    if (serialized.length <= 200_000) {
      nextSaveBlobJson = serialized;
    }
  }

  sqliteDb
    .prepare(
      `UPDATE guests SET
        coins = ?,
        highest_unlocked_level = ?,
        selected_character_id = ?,
        avatar_id = ?,
        purchased_characters_json = ?,
        total_enemies_defeated = ?,
        total_bosses_defeated = ?,
        total_secrets_found = ?,
        save_blob_json = ?,
        updated_at_ms = ?
      WHERE uid = ?`
    )
    .run(
      coins,
      highestLevel,
      selectedChar,
      avatarId,
      JSON.stringify(mergedChars),
      enemies,
      bosses,
      secrets,
      nextSaveBlobJson,
      Date.now(),
      uid
    );

  return getGuestByUid(uid);
}

export function getPublicPlayerPreviewByQuery(queryInput: string) {
  const clean = queryInput.trim();
  if (clean.length < 2) return null;
  let upper = clean.toUpperCase();
  if (upper.startsWith('SHAASHBOON_ADD:')) upper = upper.slice('SHAASHBOON_ADD:'.length).trim();
  if (upper.startsWith('@')) upper = upper.slice(1).trim();
  if (!upper.startsWith('SHA-') && /^[A-Z0-9]{6}$/.test(upper)) {
    upper = `SHA-${upper}`;
  }

  let guest: GuestRow | null = null;
  if (SHA_PLAYER_ID_REGEX.test(upper)) {
    guest = getGuestByPlayerId(upper);
  }
  if (!guest) {
    guest = getGuestByNormalizedName(clean);
  }
  if (!guest) return null;

  return {
    uid: guest.uid,
    playerId: guest.player_id,
    displayName: guest.display_name,
    avatarId: guest.avatar_id,
    friendsCount: getFriendsCount(guest.uid),
    highestUnlockedLevel: guest.highest_unlocked_level,
    totalEnemiesDefeated: guest.total_enemies_defeated,
    totalBossesDefeated: guest.total_bosses_defeated,
    createdAtIso: new Date(guest.created_at_ms).toISOString(),
  };
}

export function getFriendsStateForUid(uid: string) {
  const friendRows = sqliteDb
    .prepare(
      `SELECT f.friend_uid, f.created_at_ms, g.player_id, g.display_name, g.avatar_id
       FROM friends f
       JOIN guests g ON g.uid = f.friend_uid
       WHERE f.uid = ?
       ORDER BY g.display_name ASC`
    )
    .all(uid) as Array<{
    friend_uid: string;
    created_at_ms: number;
    player_id: string;
    display_name: string;
    avatar_id: string;
  }>;

  const incomingRows = sqliteDb
    .prepare(
      `SELECT r.id, r.from_uid, r.to_uid, r.status, r.created_at_ms,
              gf.display_name AS from_name, gf.player_id AS from_pid,
              gt.display_name AS to_name, gt.player_id AS to_pid
       FROM friend_requests r
       JOIN guests gf ON gf.uid = r.from_uid
       JOIN guests gt ON gt.uid = r.to_uid
       WHERE r.to_uid = ? AND r.status = 'pending'
       ORDER BY r.created_at_ms DESC`
    )
    .all(uid) as Array<{
    id: string;
    from_uid: string;
    to_uid: string;
    status: string;
    created_at_ms: number;
    from_name: string;
    from_pid: string;
    to_name: string;
    to_pid: string;
  }>;

  const outgoingRows = sqliteDb
    .prepare(
      `SELECT r.id, r.from_uid, r.to_uid, r.status, r.created_at_ms,
              gf.display_name AS from_name, gf.player_id AS from_pid,
              gt.display_name AS to_name, gt.player_id AS to_pid
       FROM friend_requests r
       JOIN guests gf ON gf.uid = r.from_uid
       JOIN guests gt ON gt.uid = r.to_uid
       WHERE r.from_uid = ? AND r.status = 'pending'
       ORDER BY r.created_at_ms DESC`
    )
    .all(uid) as Array<{
    id: string;
    from_uid: string;
    to_uid: string;
    status: string;
    created_at_ms: number;
    from_name: string;
    from_pid: string;
    to_name: string;
    to_pid: string;
  }>;

  return {
    friends: friendRows.map((r) => ({
      uid: r.friend_uid,
      playerId: r.player_id,
      username: r.display_name,
      characterId: r.avatar_id,
      addedAt: new Date(r.created_at_ms).toISOString(),
    })),
    incomingRequests: incomingRows.map((r) => ({
      id: r.id,
      fromUid: r.from_uid,
      fromPlayerId: r.from_pid,
      fromUsername: r.from_name,
      toUid: r.to_uid,
      toPlayerId: r.to_pid,
      toUsername: r.to_name,
      status: 'pending' as const,
      createdAtMs: r.created_at_ms,
    })),
    outgoingRequests: outgoingRows.map((r) => ({
      id: r.id,
      fromUid: r.from_uid,
      fromPlayerId: r.from_pid,
      fromUsername: r.from_name,
      toUid: r.to_uid,
      toPlayerId: r.to_pid,
      toUsername: r.to_name,
      status: 'pending' as const,
      createdAtMs: r.created_at_ms,
    })),
  };
}

export function upsertRecoveryVault(params: {
  vaultId: string;
  ownerUid: string;
  playerId: string;
  verifierHash: string;
  salt: string;
  iv: string;
  ciphertext: string;
}): void {
  const now = Date.now();
  sqliteDb.exec('BEGIN IMMEDIATE');
  try {
    sqliteDb
      .prepare(
        `INSERT INTO recovery_vaults (
          vault_id, owner_uid, player_id, verifier_hash, salt, iv, ciphertext, created_at_ms, updated_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(vault_id) DO UPDATE SET
          owner_uid = excluded.owner_uid,
          player_id = excluded.player_id,
          verifier_hash = excluded.verifier_hash,
          salt = excluded.salt,
          iv = excluded.iv,
          ciphertext = excluded.ciphertext,
          updated_at_ms = excluded.updated_at_ms`
      )
      .run(
        params.vaultId,
        params.ownerUid,
        params.playerId,
        params.verifierHash,
        params.salt,
        params.iv,
        params.ciphertext,
        now,
        now
      );
    sqliteDb
      .prepare('UPDATE guests SET recovery_linked = 1, updated_at_ms = ? WHERE uid = ?')
      .run(now, params.ownerUid);
    sqliteDb.exec('COMMIT');
  } catch (err) {
    try {
      sqliteDb.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export function getRecoveryVaultById(vaultId: string): RecoveryVaultRow | null {
  const row = sqliteDb
    .prepare('SELECT * FROM recovery_vaults WHERE vault_id = ?')
    .get(vaultId) as RecoveryVaultRow | undefined;
  return row ?? null;
}

export function recordMatchResult(entry: {
  gameId: string;
  roomCode: string;
  mode: string;
  winnerUid?: string | null;
  participants: unknown[];
  summary: Record<string, unknown>;
}): void {
  const id = `m_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  sqliteDb
    .prepare(
      `INSERT INTO match_results (
        id, game_id, room_code, mode, winner_uid, participants_json, summary_json, created_at_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      entry.gameId.slice(0, 24),
      entry.roomCode.slice(0, 24),
      entry.mode.slice(0, 32),
      entry.winnerUid ?? null,
      JSON.stringify(entry.participants).slice(0, 8000),
      JSON.stringify(entry.summary).slice(0, 8000),
      Date.now()
    );
}

export function getRecentMatches(limitNum = 20) {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limitNum)));
  const rows = sqliteDb
    .prepare('SELECT * FROM match_results ORDER BY created_at_ms DESC LIMIT ?')
    .all(safeLimit) as Array<{
    id: string;
    game_id: string;
    room_code: string;
    mode: string;
    winner_uid: string | null;
    participants_json: string;
    summary_json: string;
    created_at_ms: number;
  }>;

  return rows.map((r) => {
    let participants: unknown[] = [];
    let summary: Record<string, unknown> = {};
    try {
      participants = JSON.parse(r.participants_json) as unknown[];
    } catch {
      participants = [];
    }
    try {
      summary = JSON.parse(r.summary_json) as Record<string, unknown>;
    } catch {
      summary = {};
    }
    return {
      id: r.id,
      gameId: r.game_id,
      roomCode: r.room_code,
      mode: r.mode,
      winnerUid: r.winner_uid,
      participants,
      summary,
      createdAtIso: new Date(r.created_at_ms).toISOString(),
    };
  });
}

export function signDeviceChallenge(devicePubJwkJson: string): {
  nonce: string;
  expiresAt: number;
  sig: string;
} {
  const nonce = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + 90_000;
  const keyHash = sha256Hex(devicePubJwkJson);
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`dev_chal:${nonce}:${expiresAt}:${keyHash}`)
    .digest('hex');
  return { nonce, expiresAt, sig };
}

export function verifyDeviceChallenge(
  nonce: string,
  expiresAt: number,
  sig: string,
  devicePubJwkJson: string
): boolean {
  if (!nonce || !sig || typeof expiresAt !== 'number' || Date.now() > expiresAt) {
    return false;
  }
  const keyHash = sha256Hex(devicePubJwkJson);
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`dev_chal:${nonce}:${expiresAt}:${keyHash}`)
    .digest('hex');
  const a = Buffer.from(sig.trim(), 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function sendFriendRequestTx(
  fromUid: string,
  targetQuery: string
):
  | { ok: true; requestId: string; toUid: string; toUsername: string; toPlayerId: string }
  | { ok: false; status: number; messageAr: string } {
  const sender = getGuestByUid(fromUid);
  if (!sender) {
    return { ok: false, status: 401, messageAr: 'جلسة اللاعب غير صالحة.' };
  }
  const target = getPublicPlayerPreviewByQuery(targetQuery);
  if (!target) {
    return { ok: false, status: 404, messageAr: 'لم يتم العثور على لاعب بهذا المعرّف (SHA-XXXXXX) أو الاسم.' };
  }
  if (target.uid === fromUid) {
    return { ok: false, status: 400, messageAr: 'لا يمكنك إضافة نفسك كصديق.' };
  }

  const alreadyFriend = sqliteDb
    .prepare('SELECT 1 FROM friends WHERE uid = ? AND friend_uid = ? LIMIT 1')
    .get(fromUid, target.uid);
  if (alreadyFriend) {
    return { ok: false, status: 409, messageAr: `${target.displayName} موجود بالفعل في قائمة أصدقائك!` };
  }

  const reversePending = sqliteDb
    .prepare("SELECT id FROM friend_requests WHERE from_uid = ? AND to_uid = ? AND status = 'pending' LIMIT 1")
    .get(target.uid, fromUid);
  if (reversePending) {
    return {
      ok: false,
      status: 409,
      messageAr: `${target.displayName} أرسل لك طلباً بالفعل — اقبله من تبويب الطلبات الواردة!`,
    };
  }

  const recentOutgoing = sqliteDb
    .prepare('SELECT MAX(created_at_ms) AS last_at FROM friend_requests WHERE from_uid = ?')
    .get(fromUid) as { last_at: number | null } | undefined;
  const now = Date.now();
  if (recentOutgoing?.last_at && now - recentOutgoing.last_at < 5000) {
    const waitSec = Math.max(1, Math.ceil((5000 - (now - recentOutgoing.last_at)) / 1000));
    return {
      ok: false,
      status: 429,
      messageAr: `انتظر ${waitSec} ثوانٍ قبل إرسال طلب صداقة جديد (حماية من الإزعاج).`,
    };
  }

  const reqId = `${fromUid}_${target.uid}`;
  const existingReq = sqliteDb
    .prepare('SELECT status FROM friend_requests WHERE id = ?')
    .get(reqId) as { status: string } | undefined;
  if (existingReq?.status === 'pending') {
    return { ok: false, status: 409, messageAr: `طلب الصداقة مُرسل بالفعل إلى ${target.displayName}.` };
  }

  sqliteDb.exec('BEGIN IMMEDIATE');
  try {
    sqliteDb.prepare('DELETE FROM friend_requests WHERE id = ?').run(reqId);
    sqliteDb
      .prepare(
        `INSERT INTO friend_requests (id, from_uid, to_uid, status, created_at_ms, updated_at_ms)
         VALUES (?, ?, ?, 'pending', ?, ?)`
      )
      .run(reqId, fromUid, target.uid, now, now);
    sqliteDb.exec('COMMIT');
    return {
      ok: true,
      requestId: reqId,
      toUid: target.uid,
      toUsername: target.displayName,
      toPlayerId: target.playerId,
    };
  } catch (err) {
    try {
      sqliteDb.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export function respondFriendRequestTx(
  actingUid: string,
  requestId: string,
  accept: boolean
):
  | { ok: true; fromUid: string; toUid: string; accepted: boolean }
  | { ok: false; status: number; messageAr: string } {
  const reqRow = sqliteDb
    .prepare('SELECT id, from_uid, to_uid, status FROM friend_requests WHERE id = ?')
    .get(requestId) as { id: string; from_uid: string; to_uid: string; status: string } | undefined;
  if (!reqRow) {
    return { ok: false, status: 404, messageAr: 'طلب الصداقة غير موجود.' };
  }
  if (reqRow.to_uid !== actingUid) {
    return { ok: false, status: 403, messageAr: 'غير مصرح لك بالرد على هذا الطلب.' };
  }

  const now = Date.now();
  sqliteDb.exec('BEGIN IMMEDIATE');
  try {
    if (accept) {
      sqliteDb
        .prepare('INSERT OR IGNORE INTO friends (uid, friend_uid, created_at_ms) VALUES (?, ?, ?)')
        .run(reqRow.to_uid, reqRow.from_uid, now);
      sqliteDb
        .prepare('INSERT OR IGNORE INTO friends (uid, friend_uid, created_at_ms) VALUES (?, ?, ?)')
        .run(reqRow.from_uid, reqRow.to_uid, now);
    }
    sqliteDb.prepare('DELETE FROM friend_requests WHERE id = ?').run(requestId);
    sqliteDb.prepare('DELETE FROM friend_requests WHERE id = ?').run(`${reqRow.to_uid}_${reqRow.from_uid}`);
    sqliteDb.exec('COMMIT');
    return { ok: true, fromUid: reqRow.from_uid, toUid: reqRow.to_uid, accepted: accept };
  } catch (err) {
    try {
      sqliteDb.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export function cancelFriendRequestTx(
  actingUid: string,
  requestId: string
): { ok: boolean; toUid?: string } {
  const reqRow = sqliteDb
    .prepare('SELECT from_uid, to_uid FROM friend_requests WHERE id = ?')
    .get(requestId) as { from_uid: string; to_uid: string } | undefined;
  if (!reqRow || reqRow.from_uid !== actingUid) {
    return { ok: false };
  }
  sqliteDb.prepare('DELETE FROM friend_requests WHERE id = ?').run(requestId);
  return { ok: true, toUid: reqRow.to_uid };
}

export function removeFriendTx(actingUid: string, friendUid: string): boolean {
  const res = sqliteDb
    .prepare('DELETE FROM friends WHERE (uid = ? AND friend_uid = ?) OR (uid = ? AND friend_uid = ?)')
    .run(actingUid, friendUid, friendUid, actingUid);
  return Number(res.changes ?? 0) > 0;
}
