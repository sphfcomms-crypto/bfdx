# Bellglass Arcade — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Private Player Progress Isolation**: `/users/{userId}` is strictly owned by `userId`. No other signed-in user or guest may `get`, `list`, `create`, `update`, or `delete` another player's progress document.
2. **Identity & Immutability**: `uid` (on `/users/{userId}`) and `authorUid` / `id` / `createdAt` (on `/publishedStages/{stageId}` and `/publishedChapters/{chapterId}`) must match `request.auth.uid`, document path ID, and `request.time` at creation and remain immutable on every update.
3. **Verified Auth Gate for Writes**: All client writes require `request.auth != null && request.auth.token.email_verified == true`.
4. **No Shadow Fields**: Every `create` enforces `hasAll([...]) && hasOnly([...])` and every `update` enforces `incoming().diff(existing()).affectedKeys().hasOnly([...])` wrapped in a standalone `isValid[Entity]()` helper.
5. **Bounded Arrays & Strings**: Every string enforces `.size()` bounds; `cosmetics.unlockedIds` is capped at `<= 64`, `platforms` at `1..4`, `pieces` at `1..48`, `records` map at `<= 120` keys.
6. **Secure List Queries**: `/users` forbids `list` completely. `/publishedStages` and `/publishedChapters` enforce `resource.data.published == true || (isSignedIn() && resource.data.authorUid == request.auth.uid) || isAdmin()`.
7. **Admin Privilege Hardening**: `/admins/{userId}` denies all client writes. Bootstrapped admin check verifies BOTH `request.auth.token.email == 'sphfcomms@gmail.com'` AND `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Result in PERMISSION_DENIED)
1. **Cross-User Read (PII / Progress Leak)**: User B attempts `get(/users/userA)` -> DENIED.
2. **User Collection Enumeration**: User A attempts `list(/users)` -> DENIED.
3. **UID Spoofing on User Create**: User A attempts `create(/users/userA)` with `{ uid: "userB", ... }` -> DENIED.
4. **Shadow Field Injection (User Progress)**: User A attempts `update(/users/userA)` adding `{ isAdmin: true }` -> DENIED.
5. **Backdated Timestamp Spoofing**: User A sends `updatedAt: Timestamp(2020-01-01)` instead of `request.time` -> DENIED.
6. **Oversized String / Resource Poisoning**: User A sends `displayName` of 500 chars or path ID of 200 chars -> DENIED.
7. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to write `/publishedStages/lvl-custom-1` -> DENIED.
8. **Admin Email Spoofing**: Attacker with `email: "sphfcomms@gmail.com"` and `email_verified: false` tries to edit another author's stage -> DENIED.
9. **Unauthorized Stage Takeover**: User B attempts `update(/publishedStages/stage-by-A)` changing `title` or `authorUid` -> DENIED.
10. **Invalid Par / Ball Allowance**: Author sends `par: 15, maxShots: 4` (`maxShots < par`) or `pieces: []` -> DENIED.
11. **Draft Stage Scraping**: Guest or User B attempts `get(/publishedStages/draft-by-A)` where `published: false` -> DENIED.
12. **Self-Assigned Admin Escalation**: User A attempts `create(/admins/userA)` with `{ role: "admin" }` -> DENIED.
