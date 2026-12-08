# Firestore Security Specification — Shaashboon & Jafarito Online

## 1. Data Invariants
1. Every `/users/{userId}` document belongs strictly to `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`), contains no admin/role privilege fields, and never exposes PII (`email`) to non-owners.
2. Once assigned, `/users/{userId}.playerId` is immutable (`^JAF-[A-Z0-9]{6}$`) and matches an owned `/playerIds/{playerId}` document.
3. Every `purchasedCharacters` list is bounded (`size() >= 1 && size() <= 60`) with string character IDs.
4. Every `/usernames/{usernameKey}` and `/playerIds/{playerId}` document binds `uid == request.auth.uid`, forbids `list` enumeration, and prevents hijacking existing claims owned by another user.
5. Confirmed `/users/{userId}/friends/{friendUid}` entries require an atomic pending `/friendRequests/{requestId}` transition to `'accepted'`.
6. `createdAt` and `uid` remain immutable after creation; `updatedAt` and `createdAt` must equal `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/users/uid1`.
2. Signed-in user `uid2` reading `/users/uid1` (PII isolation failure).
3. Unverified email user writing `/users/uid1` or `/playerIds/JAF-AB12CD`.
4. Creating `/users/uid1` with mismatched `uid: "uid2"` (identity spoofing).
5. Creating `/users/uid1` with shadow field `isAdmin: true` or `role: "admin"`.
6. Mutating `/users/uid1.playerId` once already set, or setting malformed `playerId: "BAD"`.
7. Updating `/users/uid1` to mutate `uid` or `createdAt` (immortal field tampering).
8. Updating `/users/uid1` with `purchasedCharacters` exceeding 60 items or `coins: -100`.
9. Listing `/users`, `/usernames`, or `/playerIds` collections (`allow list` must deny scraping).
10. Overwriting or claiming `/playerIds/JAF-AB12CD` owned by `uid1` from `uid2`, or mutating `playerId` / `uid` on `/playerIds`.
11. Creating a `/users/uid1/friends/uid2` link without an accepted `/friendRequests/{requestId}` in the same atomic batch.
12. Deleting `/users/uid1`, `/usernames/hero1`, or `/playerIds/JAF-AB12CD` directly.
