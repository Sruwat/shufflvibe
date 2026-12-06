# SHUFFL Phase 1 Product Lock

Date: 2026-11-03
Status: locked for implementation where the source brief is complete

## 1. Person-to-person vibe matching

- The People Feed compares the latest stored daily-vibe factor scores for two discoverable users.
- Each shared numeric factor is normalized to a 0–100 difference.
- Compatibility is `100 - average absolute factor difference`.
- `80–100`: Strong vibe match.
- `60–79`: Good vibe match.
- `0–59`: Different but discoverable.
- A user without a current stored vibe remains discoverable only when normal privacy rules allow it; no compatibility score is shown.
- Room chemistry is not used as a substitute for person-to-person chemistry.

## 2. Privacy and location

- Location sharing is off by default.
- Presence requires global privacy permission and per-plan consent.
- SHUFFL shares approximate relative presence, never raw latitude/longitude with room members.
- Foreground updates are allowed while the active room is open.
- Background tracking requires a separate device permission and explicit active-plan state; it must stop when the plan closes, consent is revoked, or the session expires.

## 3. Joined-user lifecycle

```text
invited → requested → accepted → active → removed
                    ↘ declined
```

- A room member may invite a discoverable friend.
- The host remains the only user who accepts or declines room join requests.
- Accepted members can view the frozen plan, participate in the room conversation, propose venues, and invite friends.
- Members cannot host or close a room they do not own.
- Blocks, privacy settings and discoverability are evaluated before invitations or People Feed exposure.

## 4. Proposals and notifications

- Room proposals are persisted with proposer, room, kind, payload, status and timestamps.
- The host decides venue proposals.
- Notifications are persisted for invitations, join requests, decisions, proposals, messages and room membership changes.
- Room notification views filter by room ID and preserve unread state until explicitly read.

## 5. Production configuration

- Production requires MySQL; SQLite is not an acceptable production fallback.
- Production requires a non-placeholder admin token and explicit CORS origins.
- Password registration requires a configured SMTP provider and email verification.
- Public domains, SMTP credentials and deployment target are environment inputs; they are not invented in source.

## 6. Home item 16 source gap

- The supplied Home specification ends after “What your friends are up to section which will have”.
- No continuation was available in the local attachments.
- The missing Home content remains unavailable as a documented requirement.
- An assumption-based friends activity implementation is documented in `decisions/HOME_ITEM_16_ASSUMPTION.md` and is intentionally reversible when the original continuation is supplied.
