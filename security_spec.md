# Firestore Security Specification — Shaashboon & Jafarito Online

## 1. Data Invariants
1. Every `/users/{userId}` document belongs strictly to `request.auth.uid == userId` (Google, Email/Password, or Firebase Anonymous Guest), stores `uid`, `username`, `usernameLower`, and `createdAt`, contains no admin/role privilege fields, and never stores or exposes PII (`email`).
2. Signed-in players may perform bounded exact lookups (`limit <= 5`) on `/users/{userId}` by `usernameLower` to find friends; direct `/users/{userId}` `get` reads remain strictly owner-only.
3. Once assigned, `/users/{userId}.playerId` is immutable (`^JAF-[A-Z0-9]{6}$`) and matches an owned `/playerIds/{playerId}` document.
4. Every `purchasedCharacters` list is bounded (`size() >= 1 && size() <= 60`) with string character IDs.
5. Every `/usernames/{usernameKey}` and `/playerIds/{playerId}` document binds `uid == request.auth.uid`, forbids `list` enumeration, and prevents hijacking existing claims owned by another user.
6. Confirmed `/users/{userId}/friends/{friendUid}` entries require an atomic pending `/friendRequests/{requestId}` transition to `'accepted'`.
7. `/onlineRooms/{roomDocId}` validates game ID (`shaashboon_25d`, `harb_fps`, `jafarito_3d`, `chains_3d`), bounded `maxPlayers`, room creator `hostUid == request.auth.uid`, and action-scoped updates where each player can only mutate their own entry in `players[request.auth.uid]` (via `players.diff(existing().players).affectedKeys().hasOnly([request.auth.uid])`), and only room members can update `meta`/`status`, send `latestEvent` (bound to `senderUid == request.auth.uid`), or delete the room.
8. `/roomInvites/{inviteId}` restricts `get`/`list`/`delete` strictly to `fromUid` or `toUid`, enforces `fromUid == request.auth.uid`, and forbids `update`.
9. `/onlinePresence/{uid}` restricts `create`/`update`/`delete` strictly to `isOwner(uid)` and bounds list queries (`limit <= 30`).

## 2. Adversarial "Dirty Dozen+" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/users/uid1`, `/usernames/u_hero`, `/onlineRooms/shaashboon_25d__R100`, or `/onlinePresence/uid1`.
2. Signed-in user `uid2` doing direct `get` on `/users/uid1`.
3. Unbounded collection scraping (`list` without `limit <= 5`) on `/users` or `limit > 25` on `/onlineRooms`.
4. Creating `/users/uid1` or `/usernames/u_hero` with mismatched `uid: "uid2"` (identity spoofing).
5. Creating `/users/uid1` with shadow field `isAdmin: true`, `role: "admin"`, or `email: "leak@example.com"`.
6. Overwriting an existing `/usernames/{usernameKey}` owned by `uid1` from `uid2`.
7. Updating `/users/uid1` or `/usernames/{usernameKey}` to mutate `uid` or `createdAt`.
8. Updating `/users/uid1` with `purchasedCharacters` exceeding 60 items or `coins: -100`.
9. Listing `/usernames` or `/playerIds` collections (`allow list` must deny scraping).
10. Creating `/onlineRooms/bad_room` with an invalid `game: "unknown"`, `hostUid != request.auth.uid`, or `maxPlayers: 999`.
11. Modifying another player's slot `players.uid1` in `/onlineRooms/...` from `uid2`, or sending `latestEvent.senderUid: "uid1"` from `uid2`.
12. Creating `/users/uid1/friends/uid2` without an accepted `/friendRequests/{requestId}` in the same batch, or creating `/roomInvites/{id}` spoofing `fromUid: "uid1"` from `uid2`.
