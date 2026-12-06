from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageEnhance


def compare(reference: Path, capture: Path, diff_path: Path) -> dict[str, object]:
    ref_image = Image.open(reference).convert("RGB")
    capture_image = Image.open(capture).convert("RGB")
    # The reference exports are 2x raster images (900x2388), while the
    # deterministic browser capture uses the corresponding 450x1194 CSS
    # viewport. Compare at the capture raster size instead of upscaling the
    # browser image, which introduces interpolation-only false failures.
    original_reference_size = ref_image.size
    if ref_image.size != capture_image.size:
        ref_image = ref_image.resize(capture_image.size, Image.Resampling.LANCZOS)
    width = min(ref_image.width, capture_image.width)
    height = min(ref_image.height, capture_image.height)
    ref = ref_image.crop((0, 0, width, height))
    shot = capture_image.crop((0, 0, width, height))
    diff = ImageChops.difference(ref, shot)
    amplified = ImageEnhance.Brightness(diff).enhance(3.0)
    diff_path.parent.mkdir(parents=True, exist_ok=True)
    amplified.save(diff_path)
    changed = sum(value for index, value in enumerate(diff.histogram()) if index % 256)
    total = width * height * 3
    return {
        "reference": str(reference),
        "capture": str(capture),
        "diff": str(diff_path),
        "referenceSize": [ref_image.width, ref_image.height],
        "sourceReferenceSize": list(original_reference_size),
        "captureSize": [capture_image.width, capture_image.height],
        "orientation": "detail" if original_reference_size[0] / original_reference_size[1] >= 0.75 else "portrait",
        "comparedSize": [width, height],
        "changedChannelPixels": changed,
        "changedRatio": round(changed / total, 6),
        "pass": changed == 0,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Compare all SHFFL reference screenshots to captured screens.")
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--captures", type=Path, required=True)
    parser.add_argument("--diffs", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    args = parser.parse_args()

    manifest_path = args.manifest.resolve()
    repo = manifest_path.parents[2]
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    results: list[dict[str, object]] = []
    missing: list[str] = []
    for screen in manifest["screens"]:
        screen_id = screen["id"]
        capture = next(
            (args.captures / f"{screen_id}{suffix}" for suffix in (".png", ".jpg", ".jpeg") if (args.captures / f"{screen_id}{suffix}").exists()),
            None,
        )
        if capture is None:
            missing.append(screen_id)
            continue
        reference = repo / Path(screen["relativePath"])
        diff_path = args.diffs / f"{screen_id}.png"
        results.append(compare(reference, capture, diff_path))

    report = {
        "manifestScreenCount": manifest["screenCount"],
        "captured": len(results),
        "missing": missing,
        "compared": len(results),
        "passed": sum(1 for result in results if result["pass"]),
        "failed": sum(1 for result in results if not result["pass"]),
        "results": results,
    }
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: report[key] for key in ("manifestScreenCount", "captured", "missing", "passed", "failed")}, indent=2))
    return 1 if missing or report["failed"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
