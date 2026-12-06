# SHFFL Full Flow Knowledge Base

> Final product-flow source of truth: `C:\Users\shank\Downloads\01 The Full Flow (in order).docx`
>
> Status: authoritative product flow for the complete application. Existing code, old screenshots, older specs, and legacy route names must be migrated to this flow.
>
> Companion rules: `DEVELOPER_INSTRUCTIONS_KNOWLEDGE_BASE.md`

## 1. Authority

This file is the implementation-facing summary of the final Full Flow document. The attached DOCX remains canonical if this summary omits detail. The last attached Full Flow document wins over earlier app behavior and specifications.

When sources disagree, use this order: Routing and Motion decides routes and back behavior; Full Flow decides screen content and behavior; Back End Logic and Databases decide server rules, numbers, colors, and copy; drawings come last. Text wins over drawings.

## 2. Product model

SHFFL (`SH:FFL`) is a Delhi NCR going-out social app. Every user plays a 12-card daily swipe game and earns a vibe for the SHFFL day, which runs from 01:30 to 01:30. The app helps people discover nights and people that fit their vibe. Hosts manually add every stop; the app never decides the plan.

The product has seven parts and 31 sections:

- **A · Start:** 1 Welcome, 2 Daily Swipe, 3 Your Vibe
- **B · Home:** 4 Home, 5 Now Playing, 6 Out Now, 7 Invites, 8 Notifications
- **C · Building a Night:** 9 Vinyl, 10 Night Builder, 11 Venue Pop-up, 12 Co-hosts, 13 Action Bar
- **D · The Night:** 14 Find Nights, 15 Night Viewing, 16 Night Screen, 17 Leaving, 18 Photos, 19 Recap
- **E · People:** 20 People, 21 Stories, 22 Vibe Matches/Explore, 23 People Search, 24 Profile View, 25 Guest List/Friends/Invite Link, 26 Messages, 27 Posts
- **F · Safety and Account:** 28 Mute/Block/Report, 29 Your Profile, 30 Settings
- **G · Universal Rules:** 31 Empty States and Day One

## 3. Full user flow

### Section 1 — Welcome Flow

First-run order is fixed: Welcome → Name → Picture → Face scan (skippable) → Mobile number → OTP → What this is for → 12-card swipe game → Vibe reveal → Pronouns → Before the sliders → Preference sliders → You’re ready → People.

No task bar appears during welcome. Progress saves after every step and resumes at the first unfinished step. Picture is required. Face scan may be skipped. Username is unique and server-validated. OTP creates the account only after confirmation. `GO` finishes the flow and opens People.

### Section 2 — Daily Swipe Gate

The 12-card game is mandatory once per SHFFL day. It cannot be skipped or replayed after completion. The gate owns the screen and has no task bar. It shows the logo, reset line, deck, 12-segment progress, four swipe directions, saved latency, and resume behavior.

Strong swipes are Up/Down; mild swipes are Left/Right. After the final card, submit answers to the server, show Vibe Reveal, then open Home or the held invite target. At 01:30 a running night stays open but everything else locks until the next swipe; the server decides the lock.

### Section 3 — Your Vibe

Opened by tapping the vibe name in Home. It shows seeded vibe art, energy band, vibe name, named-by factor, description, friends with the same vibe, and an optional first-word match row. It has a task bar and returns to Home. The old rotate icon is not a control.

### Section 4 — Home

Home is one vertical scroll in this fixed order: top row (DP, vibe, bell, settings), Now Playing, Out Now, Invites, Action Bar when active, then the four-tab task bar. Empty sections remain visible with their specified empty state. First-day behavior is server-count driven, not a tester switch. Pull-to-refresh and live updates are required.

### Sections 5–8 — Home subsections

- **Now Playing:** locked active nights the user belongs to; crate-style carousel; live chip; past-night list; recap rows; precise no-current-night states.
- **Out Now:** friend/guest-list nights that are building, locked, or running; LIVE NOW, STARTS, BUILDING tags; ASK TO JOIN has visible waiting, accepted, and declined states.
- **Invites:** night invites, join-together asks, co-host invites; active/ignored sheet; accept, accept-and-send, ignore, decline confirmation, expiry, and gone states.
- **Notifications:** bell sheet, unread badge, grouped rows, mark all read, 30-day retention, day-one empty state, and exact target per notification.

### Sections 9–13 — Building a Night

- **Vinyl:** SHFFL tab root; sealed → opened/building → locked; name, description, cover, time, co-hosts; manual building; lock requirements; locked nights cannot be edited; end-night is confirmed.
- **Night Builder:** full bottom sheet with preset question, stop chain, venue sheet, custom place flow, meters, minimize/resume, saved progress, and remove-stop confirmation. Presets only rank suggestions.
- **Venue Pop-up:** 92% sheet, no task bar, hero/media states, room description, energy/crowd, preference fit, friends to bring, share, and context-specific add/remove action.
- **Co-hosts:** invite friends, show readiness, proposals, restrictions, lock behavior, and deletion behavior.
- **Action Bar:** fixed above task bar only while a call, request, now-playing night, or building night is active. Priority: Call → Request → Now Playing → Building.

### Sections 14–19 — Find, Join, Run, and Close

- **Find Nights:** NIGHTS root; perfect-mix header, Tune controls, search, coverflow/detail panel, server-ranked public locked/running nights, empty states, privacy rules.
- **Night Viewing:** night art, plan, blend, host/people, join alone, join with friends, accept, accept-and-send, waiting room, full/ended states, verification lock.
- **Night Screen:** running and locked-not-started states; blend, cover, plan, next stop, people, activity, messages, plan flip, call, add people, requests, show all, leave.
- **Leaving:** member, running member, co-host, host-with-co-host, host-without-co-host flows. Leaving never changes stops or plan; only blend/name/color can recalculate.
- **Photos:** camera only from reached-stop prompt; preview, save, private gallery, limits, and visibility rules.
- **Recap:** overlay, not a route; gallery, ordered stops, people, chips, share-to-story, close.

### Sections 20–27 — People and Social Graph

- **People:** stories row, friend requests, search, Vibe Matches, Explore, posts division, and no-friends states.
- **Stories:** camera-only, 24-hour expiry, friends-only visibility, viewer, replies, menu, recap-as-story, media switch.
- **Vibe Matches/Explore:** separate ranking surfaces; friends and guest-list people are excluded from stranger discovery.
- **People Search:** username/vibe-word search; public/private rules; suggestions, results, no-result.
- **Profile View:** profile art, vibe/type, preferences, status chip, guest-list/friend states, actions, stranger visibility restrictions.
- **Guest List/Friends/Invite Link:** one-way asks, accept/decline, mutual friendship, invite link, link join behavior, exact button states.
- **Messages:** friends-only list, agree bar, direct/group chat, new group, build-from-chat, calls, empty states. Night chat stays on Night Screen.
- **Posts:** post only from a night gallery; permanent and friends-only; sealed/opened post, comments, likes, older/latest navigation, profile posts. Recap sharing makes a story, never a post.

### Sections 28–31 — Safety, Account, and Universal Rules

- **Mute, Block, Report:** profile menu; muted invites go to Ignored; block removes graph visibility and handles same-night removal; report has reason, night, and sent states.
- **Your Profile:** color field, main card, preferences, nights, groove, friends, unreleased nights, verification card, picture/bio editing, type/color progression, first-day state, Side A/Side B nights.
- **Settings:** safety, blocked, muted, visibility, notifications, account, help/about, search, sign out. Do not add excluded settings.
- **Empty states:** no screen may be blank. Every empty state explains what fills it and offers one relevant action. First-user wording is loaded from `empty_states.json`; server counts decide the situation.

## 4. Universal routing and motion

| Route type | Required behavior |
|---|---|
| PUSH | Grows from tapped control; own back returns to source |
| OVERLAY | Full-phone surface with no task bar; close/back returns to source |
| SHEET | Slides from bottom; close, drag, outside tap, or back dismisses |
| POPUP | Scales in at center; action/outside/back dismisses |
| TAB | Cross-fade; each tab preserves its own history |
| INLINE | Same screen changes without route |
| SYSTEM | Native picker/camera/share/time UI |

Back closes the topmost sheet, popup, or overlay first. It must not globally jump to Home. Welcome and swipe transitions slide in from the right. Every press uses the required squish/glow feedback.

## 5. Target architecture for the current app

Current prototype structure:

- `mobile/app/index.tsx`: monolithic router plus many screen implementations.
- `mobile/src/store.ts`: one Zustand store containing current flow and legacy `rooms`, `plans`, `playMenu`, and generic `feature` modes.
- `mobile/src/featureScreens.tsx`: generic feature hub and several parity placeholders.
- `mobile/src/ShufflNightScreen.tsx`: current SHFFL/night prototype.
- `mobile/src/AppNav.tsx`: shared four-tab footer.
- `mobile/src/services.ts`: client service boundary and demo fallbacks.
- `backend/app/*`: API/domain layer.
- `mobile/audit/reference-manifest.json`: 215 visual references.

### Required migration

1. **Lock contracts:** stable section/screen IDs, final nouns, per-tab history, topmost overlay stack, no footer on sheets/overlays/popups.
2. **Split state domains:** auth, vibe, profile, home, night, discovery, runningNight, people, social, safety. Keep a compatibility adapter during migration.
3. **Replace generic routing:** use section-specific route objects carrying `sourceRoute`, `routeType`, `section`, `screenId`, and `backTarget`.
4. **Align API nouns:** users, profiles, vibes, nights, stops, venues, invites, guest lists, friendships, stories, posts, comments, messages, calls, galleries, recaps, notifications, safety, settings.
5. **Implement in order:** accounts/vibe → Home/navigation → night building → finding/joining → running night → recap/social → People → safety/notifications → motion/QA.

### Target route tree

```text
welcome/*
gate/*
home
home/vibe
home/notifications
home/invites
shffl/*
shffl/builder/*
shffl/venue/*
nights/*
nights/view/*
nights/waiting/*
night/*
night/recap
people/*
people/profile/*
people/messages/*
people/posts/*
profile/*
settings/*
safety/*
```

## 6. Current gap audit

The prototype has useful foundations: Expo React Native, four-tab footer, onboarding pieces, daily assessment engine, service abstraction, backend venue/profile/room APIs, and reference audit tooling. It is not final-flow complete because:

- route history is not modeled per tab;
- legacy rooms/plans/play terminology remains;
- many sections are generic feature screens or parity placeholders;
- Home does not yet fully implement the fixed section order and server-count matrix;
- Vinyl, Builder, co-host, lock, Find Nights, Night Viewing, waiting room, Night Screen, recap, guest list, posts, stories, and safety need final-flow-specific state machines;
- visual verification is incomplete and `verified: false` must remain honest.

## 7. Implementation plan

### Phase 0 — Contracts and navigation

Create the route registry, section/screen IDs, per-tab history, overlay stack, route-type transitions, back targets, and task-bar visibility rules. Remove user-facing legacy labels first.

### Phase 1 — Start and daily gate

Finish the exact welcome order, account persistence, OTP/verification states, 12-card gate, vibe reveal, pronouns, preferences, resume-after-close, daily reset, and 01:30 lock.

### Phase 2 — Home and first-day matrix

Implement fixed Home ordering, Now Playing, Out Now, Invites, Notifications, Action Bar, server counts, first-user copy from databases, loading/error/retry states, and live refresh.

### Phase 3 — Build a night

Replace the current generic plan flow with Vinyl → Builder → Venue Pop-up → Co-hosts → Lock → Locked Vinyl. Add manual stop ordering, schedule rules, cover/time sheets, proposals, and destructive confirmations.

### Phase 4 — Find and run nights

Implement Find Nights/Tune, Night Viewing, join-with-friends, waiting room, Night Screen overlays, call, plan flip, requests, add people, photos, leaving, and recap.

### Phase 5 — People and social

Implement People, Stories, Vibe Matches, Explore, Search, Profile View, guest lists, friends, invite links, Messages, Posts, comments, likes, and notification targets.

### Phase 6 — Safety and completion

Implement mute/block/report, visibility, notifications, settings, account/help, all empty/loading/error states, motion/haptics/theme details, backend reset jobs, and complete screenshot diff QA.

## 8. Definition of done

Do not claim “100% exact” until every Section 1–31 route is reachable from documented controls, every numbered screen has a stable ID, back/sheet/overlay/tab-history behavior matches the routing doc, server/database copy drives data, all empty/loading/error/first-user states work, and fixed-viewport screenshots for all 215 references pass visual review. Mobile tests, typecheck, lint, backend tests, and API smoke tests must also pass.

## 9. Persistent working rule

Use this file as persistent SHFFL context in future turns. For every change, identify the section and screen number, preserve existing user edits, use `apply_patch`, run proportional tests, and update this plan when architecture changes. If this summary and the attached Full Flow DOCX differ, the DOCX wins and this file must be corrected.
