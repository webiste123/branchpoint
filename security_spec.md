# BranchPoint Firestore Security Specification

## Data Invariants
1. Sessions are keyed strictly by a 6-digit numeric PIN (`^[0-9]{6}$`). Collection listing on `/sessions` is forbidden (`allow list: if false`) so sessions cannot be scraped.
2. Sessions require a `hostKey` (`12..64` alphanumeric/dash/underscore chars) on creation, immutable after creation (`incoming().hostKey == existing().hostKey`), and only callers presenting matching `hostKey` may update/end the session.
3. `createdAt` and `updatedAt` are strictly validated against `request.time`.
4. Participants require an active parent session (`get(.../sessions/$(sessionCode)).data.isActive == true`) to create or update records.
5. Participants require a `participantKey` (`8..64` chars) immutable after creation (`incoming().participantKey == existing().participantKey`) so one participant cannot overwrite another participant's answers or score.
6. Terminal state locking: once a participant record reaches `status == 'completed'`, no subsequent updates are allowed.
7. All strings, maps, and arrays (`decisions`) have explicit `.size()` bounds to prevent oversized writes or resource exhaustion.
8. No PII fields (`email`, `phone`, `address`) are stored in `/sessions` or `/participants`.

## Dirty Dozen Adversarial Payloads (Must All Fail)
1. Shadow field injection on session creation (`{ ...validSession, isAdmin: true }`).
2. Invalid 6-digit PIN path (`/sessions/admin_pin_long_junk_id`).
3. Oversized string or array poisoning (`playerName` > 64 chars or `decisions.size() > 60`).
4. Session collection enumeration (`getDocs(collection(db, 'sessions'))`).
5. Updating/ending a session without matching `hostKey` (`incoming.hostKey != existing.hostKey`).
6. Creating a participant under an inactive or nonexistent session (`isActive == false`).
7. Updating a participant's score after `existing.status == 'completed'` (terminal state bypass).
8. Updating another participant's record with a spoofed `participantKey`.
9. Client-forged timestamp (`createdAt: new Date(0)` instead of `serverTimestamp()`).
10. Invalid `status` enum value (`status: 'hacked'`).
11. Negative numeric score spoofing (`totalPoints: -500` or `correctCount: 99999`).
12. Deleting sessions or participant records from the client (`deleteDoc`).
