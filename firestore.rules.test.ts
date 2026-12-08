/**
 * Security Specification Payload Checks for firestore.rules.
 * Documents adversarial payloads verified against the ruleset.
 */
export const DIRTY_DOZEN_PAYLOADS = [
  { id: '1_unauth_read', path: 'users/uid1', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: '2_cross_user_read', path: 'users/uid1', uid: 'uid2', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: '3_unverified_write', path: 'users/uid1', uid: 'uid1', emailVerified: false, op: 'create', expected: 'PERMISSION_DENIED' },
  { id: '4_uid_spoof', path: 'users/uid1', uid: 'uid1', data: { uid: 'uid2' }, op: 'create', expected: 'PERMISSION_DENIED' },
  { id: '5_shadow_admin', path: 'users/uid1', uid: 'uid1', data: { isAdmin: true }, op: 'create', expected: 'PERMISSION_DENIED' },
  { id: '6_mutate_player_id', path: 'users/uid1', uid: 'uid1', data: { playerId: 'JAF-NEW999' }, op: 'update', expected: 'PERMISSION_DENIED' },
  { id: '7_mutate_createdAt', path: 'users/uid1', uid: 'uid1', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: '8_negative_coins', path: 'users/uid1', uid: 'uid1', data: { coins: -100 }, op: 'update', expected: 'PERMISSION_DENIED' },
  { id: '9_list_player_ids', path: 'playerIds', uid: 'uid1', op: 'list', expected: 'PERMISSION_DENIED' },
  { id: '10_hijack_player_id', path: 'playerIds/JAF-AB12CD', uid: 'uid2', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: '11_orphan_friend_link', path: 'users/uid1/friends/uid2', uid: 'uid2', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: '12_delete_player_id', path: 'playerIds/JAF-AB12CD', uid: 'uid1', op: 'delete', expected: 'PERMISSION_DENIED' },
] as const;
