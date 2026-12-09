# Firestore Security Specification — SHAASHBOON Ecosystem

## 1. Data Invariants
1. Every `/users/{userId}` document belongs strictly to `request.auth.uid == userId` (`isSignedIn()` supporting Firebase Anonymous Authentication and optional linked providers), contains no privilege/admin fields, and never exposes PII to other users.
2. `/users/{userId}.playerId` follows `^SHA-[A-Z0-9]{6}$` and can be updated atomically by its owner when deleting their old `/playerIds/{oldId}` claim and creating the new `/playerIds/{newId}` claim in the same batch.
3. `/publicProfiles/{userId}` contains ONLY non-PII display data (`uid`, `playerId`, `displayName`, `avatarId`, `friendsCount`, `highestUnlockedLevel`, `totalEnemiesDefeated`, `totalBossesDefeated`, `createdAt`, `updatedAt`), permits `get` by signed-in users for friend profile preview, and strictly forbids `list`.
4. `/playerIds/{playerId}` enforces `^SHA-[A-Z0-9]{6}$`, binds `uid == request.auth.uid`, forbids `list` scraping, and allows delete only by owner (`existing().uid == request.auth.uid`) or verified recovery transfer via `recoveryVault`.
5. `/recoveryVault/{vaultId}` stores only client-encrypted ciphertext (`salt`, `iv`, `ciphertext`, `verifierHash`), strictly forbids `list`, and validates owner or recovery claim.
6. `/friendRequests/{requestId}` enforces sender identity (`fromUid == request.auth.uid`), prevents self-requests, requires atomic per-user 5-second rate-limit timestamp update (`lastFriendReqAt`), and enforces bidirectional `/friends` creation when accepting.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/users/uid1`.
2. Signed-in user `uid2` reading private `/users/uid1`.
3. Signed-in user creating `/users/uid1` with mismatched `uid: "uid2"` (identity spoofing).
4. Creating `/users/uid1` with shadow field `isAdmin: true` or `role: "admin"`.
5. Setting malformed `playerId: "BAD"` or `JAF-123` instead of `SHA-[A-Z0-9]{6}`.
6. Updating `/users/uid1` to mutate `uid` or `createdAt`.
7. Updating `/users/uid1` with `purchasedCharacters` exceeding 60 items or `coins: -100`.
8. Listing `/users`, `/publicProfiles`, `/usernames`, `/playerIds`, or `/recoveryVault` (`allow list` must deny scraping).
9. Overwriting or claiming `/playerIds/SHA-AB12CD` owned by `uid1` from `uid2` without a verified `recoveryVault` ownership transfer.
10. Creating a `/friendRequests` spam burst faster than the 5-second cooldown (`lastFriendReqAt` check).
11. Creating a `/users/uid1/friends/uid2` link without an accepted `/friendRequests/{requestId}` in the same atomic batch.
12. Deleting `/users/uid1` or `/usernames/hero1` directly.
