from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageEnhance


def compare(reference: Path, capture: Path, output: Path) -> dict:
    ref = Image.open(reference).convert("RGB")
    shot = Image.open(capture).convert("RGB")
    width = min(ref.width, shot.width)
    height = min(ref.height, shot.height)
    ref = ref.crop((0, 0, width, height))
    shot = shot.crop((0, 0, width, height))
    diff = ImageChops.difference(ref, shot)
    amplified = ImageEnhance.Brightness(diff).enhance(3.0)
    output.parent.mkdir(parents=True, exist_ok=True)
    amplified.save(output)
    histogram = diff.histogram()
    changed = sum(value for index, value in enumerate(histogram) if index % 256)
    total = width * height * 3
    return {
        "reference": str(reference),
        "capture": str(capture),
        "diff": str(output),
        "referenceSize": [Image.open(reference).width, Image.open(reference).height],
        "captureSize": [Image.open(capture).width, Image.open(capture).height],
        "comparedSize": [width, height],
        "changedChannelPixels": changed,
        "changedRatio": round(changed / total, 6),
        "pass": changed == 0,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, required=True)
    parser.add_argument("--capture", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    result = compare(args.reference, args.capture, args.output)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
