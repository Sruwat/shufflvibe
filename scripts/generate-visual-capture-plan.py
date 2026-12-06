from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image


def main() -> int:
    parser = argparse.ArgumentParser(description="Create per-reference browser viewports for SHFFL visual capture.")
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    repo = args.manifest.resolve().parents[2]
    plan = []
    for item in manifest["screens"]:
        reference = repo / Path(item["relativePath"])
        width, height = Image.open(reference).size
        # Portrait references are 2x exports of the canonical 450x1194 CSS viewport.
        # Detail references retain their native aspect ratio and use the same 2x scale.
        if width / height < 0.75:
            viewport = {"width": 450, "height": 1194, "kind": "portrait"}
        else:
            viewport = {"width": round(width / 2), "height": round(height / 2), "kind": "detail"}
        plan.append({"id": item["id"], "reference": str(reference), "referenceSize": [width, height], **viewport})
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps({"screens": plan}, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"screens": len(plan), "detail": sum(x["kind"] == "detail" for x in plan), "portrait": sum(x["kind"] == "portrait" for x in plan)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
