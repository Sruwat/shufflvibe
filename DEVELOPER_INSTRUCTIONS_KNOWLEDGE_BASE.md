# SHFFL Developer Instructions Knowledge Base

> Source of truth: `C:\Users\shank\Downloads\00 Developer Instructions (read first).docx`
>
> Version in source: 1.0, 21 November 2026
>
> Scope: These instructions govern all future SHFFL implementation, review, QA, routing, visual matching, and product decisions in this repository.

## 1. Product identity

SHFFL (written `SH:FFL`) is a Delhi NCR going-out social app. Every day, each user plays a 12-card game and earns a daily vibe. The vibe helps users find suitable nights and people, but the app never decides where people go: the host adds every stop by hand.

The MVP is dark-mode only, English only, and Delhi NCR only.

## 2. Document authority and precedence

Use the documents in `shuffl-docs/shuffl-spec-main/Full Flow Understanding/` as the product specification.

Read and apply them in this order:

1. `00 Developer Instructions (read first).docx`
2. `06 Theme Suggestions`
3. `Day One Screens.pdf`
4. `01 The Full Flow (in order)` with `02 Screens.pdf`
5. `03 Routing and Motion (required)`
6. Remaining flow sections in order
7. `04 Back End Logic` and `Databases`
8. `07 Documents That You Need to Create`
9. `05 Reasonings` whenever a rule looks unusual

When sources disagree:

1. `03 Routing and Motion` decides route, appearance, and back behavior.
2. `01 The Full Flow` and the Flow Docs decide screen content and behavior.
3. `04 Back End Logic` and constants decide numbers and server rules.
4. Drawings/screens come last.

Text wins over drawings when they disagree. Screen images are visual references, not permission to revive retired behavior.

## 3. Retired concepts: do not build

Ignore old code or older documents that use these concepts:

- Rooms or capsules as the product name; use **Nights**. “Room” is internal terminology only.
- App-generated outing plans, refresh/customize/save-plan flows; hosts build nights manually.
- Play/Host/Join split; use Create/build on the SHFFL tab and Find Nights on the NIGHTS tab.
- A permanently visible active-cart bar; use the action bar only while something is active.
- Three-tab navigation, search on Home, or a “What your friends are up to” Home section.
- Drawing/merging a night shape.
- Six or 28 swipe cards, super-like, or tie-breaker screens; there are always 12 cards.
- Visitor profiles with stranger messaging/friend requests; use Profile View and the guest list.
- Old Your Mix or “nights that suit your vibe” flows; use Section 14 Find Nights and Tune.

## 4. Product rules that must remain true

- The daily vibe is earned from exactly 12 cards and resets at 01:30.
- The swipe gate cannot be skipped and must be completed before the rest of the app is available.
- A running night continues through 01:30; everything else locks until the next swipe.
- Hosts add every stop manually. Presets and preferences only rank suggestions.
- Locked nights cannot be edited; ending one and starting another is the only change path.
- Unverified users can look and plan, but actions that reach another user are locked.
- Messages, posts, and stories are friends-only.
- Guest lists are directional: being on someone’s list does not automatically put them on yours.
- There are no private nights in the MVP; locking makes a night visible in Find Nights.
- No venue or user media may be copied from Google, the web, social media, or reviews.
- Empty sections must never be blank: show the specified explanatory empty state and one useful action.
- First-user wording is data-driven from `empty_states.json`; do not hard-code it in UI code.

## 5. Navigation model

The main task bar has exactly four tabs, in this order:

1. `HOME`
2. `SHFFL`
3. `NIGHTS`
4. `PEOPLE`

There is no `MESSAGES` tab and no `YOU` tab. Messages open from People. Your Profile opens from the Home DP.

Navigation requirements:

- Each tab keeps its own history.
- Back returns to the previous screen in the same tab; it must not always jump to Home.
- Tab roots do not show a back arrow.
- Back closes the top sheet, pop-up, or overlay before leaving the underlying screen.
- The Android back gesture follows the same rule.
- Main tab changes cross-fade and preserve tab position.
- Welcome-flow screens and the daily swipe use a right-to-left slide-in.
- Every press has the specified squish/glow feedback.

### Route types

| Type | Appearance | Back behavior |
|---|---|---|
| PUSH | Grows from the tapped card/button | Own back or back gesture shrinks it back |
| OVERLAY | Grows over the whole phone; no task bar | Own back/close shrinks it back |
| SHEET | Slides up from bottom; Night Builder is a full sheet | Close, drag down, outside tap, or back slides down |
| POPUP | Scales in at centre | Buttons, outside tap, or back closes |
| TAB | Cross-fade; tab keeps its place | Root back goes to Home |
| INLINE | Same screen changes in place | No route change |
| SYSTEM | Phone-owned UI | Returns to previous app surface |

## 6. Main flow order

The full product contains 31 sections:

- A Start: Welcome, Daily Swipe, Your Vibe
- B Home: Home, Now Playing, Out Now, Invites, Notifications
- C Building a Night: Vinyl, Night Builder, Venue Pop-up, Co-hosts, Action Bar
- D The Night: Find Nights, Night Viewing, Night Screen, Leaving, Photos, Recap
- E People: People, Stories, Vibe Matches/Explore, Search, Profile View, Guest List/Invite Link, Messages, Posts
- F Safety and Account: Mute/Block/Report, Your Profile, Settings
- G Rules: Empty States and Day One

Screen identifiers such as `5.2` mean Section 5, Screen 2. Keep these identifiers stable in test IDs, screenshots, route audits, and visual QA.

## 7. First-day behavior

Build both server-driven situations:

- **A: SHFFL already has users** — nights, vibe matches, and Explore profiles exist; the new user has no friends yet.
- **B: Nobody else is on SHFFL** — all references to other people become `INVITE SOMEBODY` states.

There is no tester-mode switch. The server counts decide which state is shown. When other people arrive, the normal state returns automatically.

## 8. MVP exclusions

Do not add:

- Google Maps SDK, map tiles, or Directions API.
- Web version or light mode.
- Languages other than English.
- Payments, table bookings, or ticket sales.
- Google/web/social-media images, reviews, or ratings.
- Custom cover or custom place images while `allow_custom_images` is off.
- Live-act performance times.

Distances are straight-line distances computed by SHFFL.

## 9. Specific corrections from the source

Do not build these drawing-only or retired details:

- The rotate icon on the Vibe screen.
- `Posts in the vibe feed` setting.
- DP and mail icon in the Find Nights top row.
- `MORE NEARBY` in the builder; use the specified builder labels.
- Builder meter label `ENRG`; the final name is `LOUDNESS`.
- Tab label `YOU`; the fourth tab is `PEOPLE`.

## 10. Suggested implementation order

1. Accounts, OTP, face scan, swipe gate, vibe engine, and settings basics.
2. Home, four-tab navigation, empty states, and routing.
3. Venue data, vinyl screen, Night Builder, co-hosts, and locking.
4. Find Nights, Tune, Night Viewing, invites, asks, and waiting room.
5. Night screen, activity, call, chat, stop arrival, camera/gallery, leaving.
6. Recap, chips, posts, and stories.
7. People, guest lists, friends, invite links, matches, Explore, search, profiles, messages.
8. Safety, notifications, push behavior, and scheduled jobs.
9. Theme details, motion, haptics, empty/loading/error states, and full visual QA.

## 11. Preview and QA requirements

For previews:

- Capture each implemented screen beside its numbered reference screen.
- Record the routing checklist from `03 Routing and Motion`.
- Use a separate staging server/database and a separate staging app ID.
- Staging data may be seeded; production must never show sample content.
- Staging screens must show a small `TEST` label.
- Seed data should include verified test users, real engine-generated vibes, guest-list/friend edges, nights in multiple states, invites, posts, and stories.
- Also test an empty staging server for first-user screens.

## 12. Working rule for future agent turns

Before changing code:

1. Identify the relevant section and screen number.
2. Check routing/motion rules before adding navigation.
3. Check Back End Logic/constants before inventing data or text.
4. Check the database files before hard-coding copy, colours, names, or counts.
5. Preserve the four-tab footer and route history rules.
6. Verify behavior with tests and fixed-viewport screenshots.
7. Do not claim “100% exact” without screenshot-by-screenshot visual diff evidence.

When uncertain, collect a question with the relevant section and screen number instead of guessing.

## Final flow companion

The complete application flow and migration plan are maintained in FULL_FLOW_KNOWLEDGE_BASE.md, based on the final Full Flow DOCX. When working on the app, use both files; the attached Full Flow DOCX wins if there is any conflict.
