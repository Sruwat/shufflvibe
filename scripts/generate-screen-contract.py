from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image


TAB_ROUTES = {"discover", "shuffl", "rooms", "people"}


def route_for(screen_id: str) -> str:
    section, number = screen_id.split(".")
    n = int(number)
    s = int(section)
    if screen_id == "01.01": return "welcome"
    if s == 1 and n in {2, 3, 4, 5, 6, 7, 9, 12}: return "profile"
    if screen_id == "01.08": return "reveal"
    if screen_id == "01.10": return "preferenceIntro"
    if screen_id == "01.11": return "preferences"
    if screen_id == "01.13": return "profileHome"
    if s == 2 and n <= 3: return "dailyCheckin"
    if s == 2: return "discover"
    if s == 3: return "feature"
    if s == 4: return "peopleSearch" if screen_id == "04.02" else "discover"
    if s in {5, 6, 7, 8, 15, 18, 19, 21, 24, 25, 26, 27, 28, 30, 31}: return "feature"
    if 9 <= s <= 13: return "shuffl"
    if s == 14: return "rooms" if screen_id in {"14.01", "14.08"} else "peopleSearch"
    if s == 20 or s == 22: return "people"
    if s == 23: return "peopleSearch"
    if s == 29: return "profileHome"
    return "feature"


def feature_for(screen_id: str) -> str | None:
    s = int(screen_id[:2])
    if screen_id == "31.01" or s == 5: return "nowPlaying"
    if screen_id == "31.03": return "nightsEmpty"
    if s == 6: return "outNow"
    if s == 7: return "invites"
    if screen_id in {"08.02", "08.03", "30.06"}: return "notifications"
    if 15 <= s <= 15: return "nightViewing"
    if s in {18, 19}: return "pinboard"
    if s == 21: return "stories"
    if s == 24: return "visitor"
    if s == 25: return "gathering"
    if s == 26: return "inbox" if screen_id != "26.02" else "visitor"
    if s == 27: return "posts"
    if s == 28: return "blockNight" if screen_id == "28.03" else "report"
    if s == 30:
        return {"30.01": "settings", "30.02": "settings", "30.03": "blocked", "30.04": "muted", "30.05": "privacy"}.get(screen_id, "notifications")
    if s == 3: return "colourCard"
    return None


def presentation_for(route: str, screen_id: str) -> str:
    if screen_id == "01.01": return "SYSTEM"
    if route in TAB_ROUTES: return "TAB"
    if screen_id in {"01.10", "01.11"}: return "SHEET"
    if screen_id in {"02.05", "28.06", "28.08"}: return "OVERLAY"
    return "PUSH"


def actions_for(screen_id: str, route: str) -> list[dict[str, str]]:
    section = int(screen_id[:2])
    if screen_id == "01.01": return [{"label": "CONTINUE", "type": "PUSH", "target": "01.02"}]
    if section == 1: return [{"label": "CONTINUE", "type": "PUSH", "target": "next"}]
    if section == 2: return [{"label": "SWIPE", "type": "INLINE", "target": "next-card"}]
    if route in TAB_ROUTES: return [{"label": route, "type": "TAB", "target": route}]
    if section == 14: return [{"label": "OPEN NIGHT", "type": "PUSH", "target": "15.01"}]
    if section in {28, 30}: return [{"label": "OPEN", "type": "PUSH", "target": "next"}]
    return [{"label": "PRIMARY ACTION", "type": "PUSH", "target": "next"}]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    repo = args.manifest.resolve().parents[2]
    screens = []
    for item in manifest["screens"]:
        screen_id = item["id"]
        reference = repo / Path(item["relativePath"])
        width, height = Image.open(reference).size
        detail = width / height >= 0.75
        route = route_for(screen_id)
        screens.append({
            "id": screen_id,
            "section": int(screen_id[:2]),
            "reference": item["relativePath"],
            "route": route,
            "featureMode": feature_for(screen_id),
            "presentation": presentation_for(route, screen_id),
            "viewport": {"width": round(width / 2) if detail else 450, "height": round(height / 2) if detail else 1194, "kind": "detail" if detail else "portrait"},
            "fixture": {"auditId": screen_id, "onboardingComplete": int(screen_id[:2]) >= 2},
            "actions": actions_for(screen_id, route),
        })
    result = {"schemaVersion": 1, "source": "Full Flow Understanding + reference-manifest.json", "screenCount": len(screens), "screens": screens}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"screenCount": len(screens), "portrait": sum(x["viewport"]["kind"] == "portrait" for x in screens), "detail": sum(x["viewport"]["kind"] == "detail" for x in screens)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
