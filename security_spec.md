# Battle-World — Security Specification

## 1. Data Invariants
1. **PII Isolation**: Public `/profiles/{userId}` and `/rooms/{roomCode}/players/{playerUid}` documents MUST NEVER contain `email`, `phone`, or auth tokens.
2. **Ownership Integrity**: Only the authenticated owner (`request.auth.uid == userId`) can create/update their profile, reserve their username, delete their match records, or mutate their own friend list.
3. **Unique Username Integrity**: `/usernames/{usernameLower}` documents can only be created if not already owned, must match `^[a-z0-9_\\-]{3,16}$`, and must store `uid == request.auth.uid`.
4. **Friend Request Safety**: Only the owner can view/delete entries under `/profiles/{userId}/friends/{friendId}`. Another verified player can create a `pending_in` request targeting `userId` only where `friendId == request.auth.uid` and `status == 'pending_in'`.
5. **Match History Isolation**: Match history under `/profiles/{userId}/matches/{matchId}` is readable/creatable strictly by `userId`, immutable after creation, and strictly typed/bounded.
6. **Online Room Authority (Google & Guest Players)**: `/rooms/{roomCode}` is looked up strictly by code (`allow list: if false`). Both verified Google users and signed-in anonymous Guest players (`isSignedIn()`) may host, join, and sync inside rooms. Only the `hostUid` can mutate room mode, `teamSize`, `mapTheme`, `status`, `seed`, or delete the room. Joining/leaving peers may only update `playerCount` and `updatedAt`. Permanent `/profiles`, `/usernames`, `/friends`, and `/matches` remain strictly verified-account-only (`isVerified()`).
7. **Room Player Scoping**: Players in `/rooms/{roomCode}/players/{playerUid}` may only create/update their own document (`request.auth.uid == playerUid`) with bounded physics/stat values. Only the player or room host may delete the player doc.
8. **WebRTC Signal Scoping**: Signals in `/rooms/{roomCode}/signals/{signalId}` are immutable, `fromUid` must match `request.auth.uid`, and only the recipient (`toUid`) or sender (`fromUid`) may read or delete them.
9. **Temporal & Schema Integrity**: Every `create` verifies `createdAt == request.time` (or `updatedAt == request.time`), `keys().hasAll(...)`, `keys().hasOnly(...)`, and explicit string/number bounds.

## 2. Adversarial Scenarios Blocked
- Shadow field injection / PII leak (`hasOnly`)
- Spoofing another player's `uid`, `hostUid`, or `fromUid`
- Listing/scraping all active private rooms (`allow list: if false` on `/rooms`)
- Non-host starting a match or altering `mode`/`teamSize`
- Eavesdropping on another peer's WebRTC SDP/ICE signal
- Poisoned room coordinates or out-of-range HP/RP values
- Hijacking another player's username reservation or match history
