"""Phase 1 product decisions that must stay consistent across API surfaces."""

VIBE_MATCH_STRONG_MIN = 80
VIBE_MATCH_GOOD_MIN = 60
LOCATION_SHARING_DEFAULT = False
APPROXIMATE_PRESENCE_ONLY = True
ROOM_MEMBER_INVITE_STATES = ("invited", "requested", "accepted", "declined", "active", "removed")


def vibe_match_label(score: int) -> str:
    if score >= VIBE_MATCH_STRONG_MIN:
        return "Strong vibe match"
    if score >= VIBE_MATCH_GOOD_MIN:
        return "Good vibe match"
    return "Different but discoverable"
