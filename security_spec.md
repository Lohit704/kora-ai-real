# Kora Firestore Security Specification

## 1. Data Invariants
1. **Owner-Only Isolation**: Every `/users/{userId}` document and `/users/{userId}/private/{docId}` document belongs exclusively to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **PII Isolation**: User `email` and auth `provider` metadata are isolated strictly in `/users/{userId}/private/account`. Non-PII workspace preferences live in `/users/{userId}`.
3. **Immutable Identity & Timestamps**: `uid` and `createdAt` can never change after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Strict Schema Enforcement**: Every write rejects unknown ("shadow") fields and enforces string bounds, enum allowlists, and regex ID guards matching `firebase-blueprint.json`.
5. **No Collection Scraping**: `list` is denied on both `/users` and `/users/{userId}/private`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/uid_alice` -> DENIED
2. Cross-user read of `/users/uid_bob` while authenticated as `uid_alice` -> DENIED
3. Cross-user read of `/users/uid_bob/private/account` while authenticated as `uid_alice` -> DENIED
4. List query on `/users` collection -> DENIED
5. List query on `/users/uid_alice/private` subcollection -> DENIED
6. Unverified email write to `/users/uid_alice` (`email_verified: false`) -> DENIED
7. Identity spoofing on create: `{ uid: "uid_bob", ... }` at `/users/uid_alice` -> DENIED
8. Shadow field injection on create: `{ ..., isAdmin: true }` at `/users/uid_alice` -> DENIED
9. Shadow field injection on update: `{ ..., role: "owner" }` at `/users/uid_alice` -> DENIED
10. Invalid enum value on update: `{ model: "arbitrary-model" }` at `/users/uid_alice` -> DENIED
11. Oversized string poisoning: `{ systemInstruction: "<3000 chars>" }` -> DENIED
12. Fake client timestamp: `{ createdAt: "2020-01-01T00:00:00Z" }` instead of `request.time` -> DENIED
