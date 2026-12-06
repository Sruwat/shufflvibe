# Home item 16 — inferred completion

Date: 2026-11-03
Status: implemented as an assumption because the supplied source ends mid-sentence

The available Home specification ends after:

> “Below this will be the ‘What your friends are up to’ section which will have”

The missing continuation was not available in the attachment cache. SHUFFL therefore uses this explicit, reversible completion:

## Home friends section

- Show accepted friends in a horizontally scrollable activity shelf.
- Each friend card opens that person’s visitor profile.
- Show the friend’s current discoverability state without inventing live activity when no activity record exists.
- Show Stories as a separate feed for shared moments.
- Show pending room/gathering invites as a separate actionable card.
- Show conversations/messages as a separate card.
- When no accepted friends exist, show “Find your people” and open People Search.
- Do not expose exact location on Home.
- Do not fabricate a friend’s current vibe, room or story; only render data returned by the corresponding API.

## Acceptance criteria

- Home renders profile, notifications, people search, Now Playing, friends activity, stories, invites and messages entry points.
- Empty and populated friend states are both meaningful.
- Friend cards carry the selected user ID into the visitor profile and direct-message flow.
- This inferred behavior must be replaced if the missing original specification is supplied.
