# Firestore Security Specification — Shaashboon

## 1. Data Invariants
1. Every `/users/{userId}` document belongs strictly to `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`), contains no admin/role privilege fields, and never exposes PII to non-owners.
2. Every `purchasedCharacters` list is bounded (`size() >= 1 && size() <= 60`) with string character IDs.
3. Every `/usernames/{usernameKey}` document binds `uid == request.auth.uid` and prevents hijacking existing usernames owned by another user.
4. `createdAt` and `uid` remain immutable after creation; `updatedAt` and `createdAt` must equal `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/users/uid1`.
2. Signed-in user `uid2` reading `/users/uid1` (PII isolation failure).
3. Unverified email user writing `/users/uid1`.
4. Creating `/users/uid1` with mismatched `uid: "uid2"` (identity spoofing).
5. Creating `/users/uid1` with shadow field `isAdmin: true` or `role: "admin"`.
6. Creating `/users/uid1` with forged `createdAt` not equal to `request.time`.
7. Updating `/users/uid1` to mutate `uid` or `createdAt` (immortal field tampering).
8. Updating `/users/uid1` with `purchasedCharacters` exceeding 60 items or `coins: -100`.
9. Listing `/users` collection (`allow list` must deny collection scraping).
10. Overwriting an existing `/usernames/hero1` owned by `uid1` from `uid2`.
11. Injecting oversized >128 char document ID into `/users/{userId}` or `/usernames/{usernameKey}`.
12. Deleting `/users/uid1` or `/usernames/hero1` directly.
