# SHFFL production-safe v1 defaults

These defaults complete gaps where the supplied Home/room brief does not define
an executable rule. They are configuration and policy defaults, not claims that
the original brief specified these values.

- Room discovery has two sections: `Your Mix` and `Nights That Suit Your Vibe`.
- Person compatibility continues to use the locked factor-distance formula in
  `PHASE_1_PRODUCT_LOCK.md`; room chemistry is never substituted for it.
- Activity is configurable. The initial display defaults to messages weighted
  2x, join requests 1x and likes 1x; score 2 is active and score 8 is hot.
- A room with no activity in the current activity window is displayed as quiet
  and may be marked stale by the server when its last event is outside the
  configured stale window.
- Discovery distance is approximate-area filtering only. Raw GPS is never
  returned to clients or room members.
- Calls are voice-only LiveKit rooms with no recording.
- Room art supports bundled presets and basic image upload/crop. Advanced
  drawing, stickers and effects are outside v1.
- Location remains foreground, consented and approximate. Background tracking
  is intentionally excluded from this release.
- The missing continuation of Home item 16 remains represented by the
  reversible assumption in `HOME_ITEM_16_ASSUMPTION.md`.
