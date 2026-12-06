from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[1]
PDF = ROOT / "shuffl-docs" / "shuffl-spec-main" / "Full Flow Understanding" / "02 Screens.pdf"
MANIFEST = ROOT / "mobile" / "audit" / "reference-manifest.json"
OUTPUT = ROOT / "mobile" / "audit" / "logical-state-map.json"


def main() -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    by_id = {screen["id"]: screen for screen in manifest["screens"]}
    text = "\n".join(page.extract_text() or "" for page in PdfReader(str(PDF)).pages)

    rows: list[tuple[str, str]] = []
    for line in text.splitlines():
        match = re.match(r"^(\d{1,2})\.(\d{1,2})\s+(.+?)\s*$", line.strip())
        if match:
            screen_id = f"{int(match.group(1)):02d}.{int(match.group(2)):02d}"
            rows.append((screen_id, match.group(3)))

    occurrences = Counter(screen_id for screen_id, _ in rows)
    seen: Counter[str] = Counter()
    logical_states = []
    for index, (screen_id, name) in enumerate(rows, start=1):
        seen[screen_id] += 1
        reference = by_id.get(screen_id)
        logical_states.append(
            {
                "logicalIndex": index,
                "id": screen_id,
                "name": name,
                "occurrence": seen[screen_id],
                "occurrences": occurrences[screen_id],
                "referenceImage": reference["relativePath"] if reference else None,
                "referenceVerified": bool(reference and reference.get("verified")),
                "duplicateOf": screen_id if seen[screen_id] > 1 else None,
            }
        )

    output = {
        "source": "shuffl-docs/shuffl-spec-main/Full Flow Understanding/02 Screens.pdf",
        "pdfLogicalStateCount": 234,
        "logicalStateCount": len(logical_states),
        "uniqueImageReferenceCount": len(by_id),
        "duplicateLogicalStateCount": len(logical_states) - len(by_id),
        "states": logical_states,
    }
    OUTPUT.write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({key: output[key] for key in ("pdfLogicalStateCount", "logicalStateCount", "uniqueImageReferenceCount", "duplicateLogicalStateCount")}, indent=2))


if __name__ == "__main__":
    main()
