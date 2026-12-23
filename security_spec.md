# My-Somleng Firestore Security Specification

## Collections & Access Boundaries
- **`/users/{userId}`** — Private owner-only PII & credits document.
  - `read`: Only authenticated user where `request.auth.uid == userId`.
  - `create`: Only authenticated, email-verified user where `request.auth.uid == userId`, `uid == userId`, `email == request.auth.token.email`, `plan == 'free'`, `creditsBalance == 1000`, `totalCreditsUsed == 0`, and timestamps equal `request.time`.
  - `update`: Only authenticated, email-verified owner (`request.auth.uid == userId`), immutable `uid`/`email`/`createdAt`, strict `affectedKeys().hasOnly(...)`, `updatedAt == request.time`, valid `plan` enum, bounded `creditsBalance` (`0 <= x <= 100000`), and monotonic `totalCreditsUsed`.
  - `delete`: Denied from client SDK to preserve ledger integrity.
- **`/users/{userId}/creditLogs/{logId}`** — Private append-only credit activity ledger.
  - `read`: Owner only (`request.auth.uid == userId`).
  - `create`: Verified owner only, `uid == userId`, valid `action` enum, bounded `delta`, bounded `label`, `createdAt == request.time`.
  - `update`: Denied (append-only immutable ledger).
  - `delete`: Verified owner only (allows clearing personal log view if desired).
- **`/users/{userId}/customVoices/{voiceId}`** — Private saved AI Voice Design profiles (no raw audio blobs).
  - `read`: Owner only (`request.auth.uid == userId`).
  - `create` / `update`: Verified owner only, `uid == userId`, strict field whitelist, valid `baseVoice` enum (`Kore`, `Puck`, `Charon`, `Fenrir`, `Zephyr`), bounded string lengths, `source` enum (`recorded`, `uploaded`, `designed`), `traits` map capped to <= 12 keys, immutable `createdAt`.
  - `delete`: Verified owner only.

## Default Deny
- Top-level catch-all `match /{document=**} { allow read, write: if false; }` denies all unlisted paths (including any base64 audio blob paths).

## Dirty Dozen Test Matrix
1. Unauthenticated read of `/users/alice` -> DENIED.
2. User `bob` reading `/users/alice` -> DENIED.
3. Unverified email user creating `/users/alice` -> DENIED.
4. Creating `/users/alice` with `creditsBalance: 99999` or `plan: 'pro'` -> DENIED.
5. Updating `/users/alice` with spoofed `uid` or `email` -> DENIED.
6. Updating `/users/alice` with extra injected field `isAdmin: true` -> DENIED.
7. Updating `/users/alice` with client-forged `updatedAt` != `request.time` -> DENIED.
8. Updating `/users/alice/creditLogs/log1` -> DENIED (immutable ledger).
9. Creating `/users/alice/creditLogs/log1` with invalid `action` or oversized `label` -> DENIED.
10. Creating `/users/alice/customVoices/v1` with unknown `baseVoice` -> DENIED.
11. Creating `/users/alice/customVoices/v1` with oversized `stylePrompt` (> 600 chars) -> DENIED.
12. Reading/writing arbitrary path `/admin/secrets` -> DENIED.
