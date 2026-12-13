# Firestore Security Specification — Shaashboon & Jafarito Online

## 1. Data Invariants
1. Every `/users/{userId}` document belongs strictly to `request.auth.uid == userId` (authenticated via unified username/password Firebase Auth), stores `uid`, `username`, `usernameLower`, and `createdAt`, contains no admin/role privilege fields, and never stores or exposes PII (`email`).
2. Signed-in players may perform bounded exact lookups (`limit <= 5`) on `/users/{userId}` by `usernameLower` to find friends; direct `/users/{userId}` `get` reads remain strictly owner-only.
3. Once assigned, `/users/{userId}.playerId` is immutable (`^JAF-[A-Z0-9]{6}$`) and matches an owned `/playerIds/{playerId}` document.
4. Every `purchasedCharacters` list is bounded (`size() >= 1 && size() <= 60`) with string character IDs.
5. Every `/usernames/{usernameKey}` and `/playerIds/{playerId}` document binds `uid == request.auth.uid`, forbids `list` enumeration, and prevents hijacking existing claims owned by another user.
6. Confirmed `/users/{userId}/friends/{friendUid}` entries require an atomic pending `/friendRequests/{requestId}` transition to `'accepted'`.
7. `createdAt` and `uid` remain immutable after creation; `updatedAt` and `createdAt` must equal `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/users/uid1`.
2. Signed-in user `uid2` doing direct `get` on `/users/uid1`.
3. Unbounded collection scraping (`list` without `limit <= 5`) on `/users`.
4. Creating `/users/uid1` with mismatched `uid: "uid2"` (identity spoofing).
5. Creating `/users/uid1` with shadow field `isAdmin: true` or `role: "admin"` or `email: "leak@example.com"`.
6. Mutating `/users/uid1.playerId` once already set, or setting malformed `playerId: "BAD"`.
7. Updating `/users/uid1` to mutate `uid` or `createdAt` (immortal field tampering).
8. Updating `/users/uid1` with `purchasedCharacters` exceeding 60 items or `coins: -100`.
9. Listing `/usernames` or `/playerIds` collections (`allow list` must deny scraping).
10. Overwriting or claiming `/playerIds/JAF-AB12CD` owned by `uid1` from `uid2`, or mutating `playerId` / `uid` on `/playerIds`.
11. Creating a `/users/uid1/friends/uid2` link without an accepted `/friendRequests/{requestId}` in the same atomic batch.
12. Deleting `/users/uid1`, `/usernames/hero1`, or `/playerIds/JAF-AB12CD` directly.
