# Verse Brawl — Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: Public `/profiles/{userId}` documents MUST NEVER contain `email`, `phone`, or auth tokens.
2. **Ownership Integrity**: Only the authenticated owner (`request.auth.uid == userId`) can create/update their profile, reserve their username, delete their match records, or mutate their own friend list.
3. **Unique Username Integrity**: `/usernames/{usernameLower}` documents can only be created if not already owned, must match `^[a-z0-9_\\-]{3,16}$`, and must store `uid == request.auth.uid`.
4. **Friend Request Safety**: Only the owner can view/delete entries under `/profiles/{userId}/friends/{friendId}`. Another verified player can create a `pending_in` request targeting `userId` only where `friendId == request.auth.uid` and `status == 'pending_in'`.
5. **Match History Isolation**: Match history under `/profiles/{userId}/matches/{matchId}` is readable/creatable strictly by `userId`, immutable after creation, and strictly typed/bounded.
6. **Temporal & Schema Integrity**: Every `create` verifies `createdAt == request.time`, `keys().hasAll(...)`, `keys().hasOnly(...)`, and explicit string/number bounds. Every `update` validates the entity helper and `affectedKeys().hasOnly(...)`.

## 2. "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Profile**: Creating `/profiles/u1` with extra `isAdmin: true`. -> `PERMISSION_DENIED` (`hasOnly`).
2. **PII Leak Attempt**: Creating `/profiles/u1` with `email: "a@b.com"`. -> `PERMISSION_DENIED` (`hasOnly`).
3. **Identity Spoofing on Profile**: User `u1` creating `/profiles/u2` with `uid: "u2"`. -> `PERMISSION_DENIED` (`uid == request.auth.uid`).
4. **Invalid Username Length/Chars**: `username: "ab"` or `"bad name!"`. -> `PERMISSION_DENIED` (`matches` & `size`).
5. **Username Hijacking**: User `u2` overwriting `/usernames/ace` owned by `u1`. -> `PERMISSION_DENIED` (`existing().uid == request.auth.uid`).
6. **Negative or Poisoned RP**: Updating `/profiles/u1` with `rp: -500` or `rp: 999999999`. -> `PERMISSION_DENIED` (numeric bounds).
7. **Forged Timestamp**: Creating `/profiles/u1/matches/m1` with `createdAt: "2020-01-01"`. -> `PERMISSION_DENIED` (`request.time`).
8. **Reading Another Player's Friends**: User `u2` reading `/profiles/u1/friends/f1`. -> `PERMISSION_DENIED` (`owner`).
9. **Spoofed Friend Acceptance**: User `u2` creating `/profiles/u1/friends/u2` with `status: "accepted"`. -> `PERMISSION_DENIED` (only `pending_in` allowed).
10. **Reading Another Player's Match History**: User `u2` listing `/profiles/u1/matches`. -> `PERMISSION_DENIED` (`owner`).
11. **Mutating Completed Match Record**: Updating `/profiles/u1/matches/m1` after creation. -> `PERMISSION_DENIED` (`allow update: if false`).
12. **ID Poisoning**: Creating `/profiles/u1/matches/` with a 500-char doc ID. -> `PERMISSION_DENIED` (`isValidId`).
