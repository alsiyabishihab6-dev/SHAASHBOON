/**
 * Security Specification Payload Checks for firestore.rules.
 * Documents adversarial payloads verified against the ruleset.
 */
export const DIRTY_DOZEN_PAYLOADS = [
  { id: '1_unauth_read', path: 'users/uid1', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: '2_cross_user_read', path: 'users/uid1', uid: 'uid2', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: '3_unbounded_users_list', path: 'users', uid: 'uid2', limit: 50, op: 'list', expected: 'PERMISSION_DENIED' },
  { id: '4_uid_spoof_username', path: 'usernames/u_hero', uid: 'uid1', data: { uid: 'uid2', username: 'hero' }, op: 'create', expected: 'PERMISSION_DENIED' },
  { id: '5_hijack_username', path: 'usernames/u_hero', uid: 'uid2', data: { uid: 'uid2', username: 'hero' }, op: 'update', expected: 'PERMISSION_DENIED' },
  { id: '6_shadow_admin', path: 'users/uid1', uid: 'uid1', data: { isAdmin: true }, op: 'create', expected: 'PERMISSION_DENIED' },
  { id: '7_mutate_player_id', path: 'users/uid1', uid: 'uid1', data: { playerId: 'JAF-NEW999' }, op: 'update', expected: 'PERMISSION_DENIED' },
  { id: '8_negative_coins', path: 'users/uid1', uid: 'uid1', data: { coins: -100 }, op: 'update', expected: 'PERMISSION_DENIED' },
  { id: '9_list_usernames', path: 'usernames', uid: 'uid1', op: 'list', expected: 'PERMISSION_DENIED' },
  { id: '10_invalid_game_room', path: 'onlineRooms/bad_room', uid: 'uid1', data: { game: 'evil_game', hostUid: 'uid1' }, op: 'create', expected: 'PERMISSION_DENIED' },
  { id: '11_tamper_other_peer_in_room', path: 'onlineRooms/shaashboon_25d__R1', uid: 'uid2', data: { players: { uid1: { hp: 0 } } }, op: 'update', expected: 'PERMISSION_DENIED' },
  { id: '12_orphan_friend_link', path: 'users/uid1/friends/uid2', uid: 'uid2', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: '13_spoof_room_invite', path: 'roomInvites/inv_1', uid: 'uid2', data: { fromUid: 'uid1', toUid: 'uid3' }, op: 'create', expected: 'PERMISSION_DENIED' },
] as const;
