#!/usr/bin/env python3
"""Export a .drawio XML diagram to a tightly cropped 3x Retina PNG via headless Chrome/Edge."""

from __future__ import annotations

import html
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageChops

BROWSER_CANDIDATES = (
    Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
    Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
)

MAX_ATTEMPTS = 4
MIN_NONWHITE_PIXELS = 500
NONWHITE_THRESHOLD = 245
PADDING_PX_3X = 30  # 10 CSS px at 3x device scale factor
OUTPUT_DPI = (288, 288)
WINDOW_SIZE = "1200,1600"
VIRTUAL_TIME_BUDGET_MS = "12000"
RENDER_TIMEOUT_SEC = 60


def find_browser() -> Path:
    for candidate in BROWSER_CANDIDATES:
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(
        "Could not find Chrome or Edge at expected Windows locations: "
        + ", ".join(str(p) for p in BROWSER_CANDIDATES)
    )


def build_viewer_html(xml_content: str) -> str:
    config = {
        "highlight": "#0000ff",
        "nav": False,
        "resize": True,
        "toolbar": None,
        "edit": None,
        "xml": xml_content,
    }
    data_mxgraph = html.escape(json.dumps(config, ensure_ascii=False), quote=True)
    return (
        "<!DOCTYPE html>\n"
        '<html lang="vi">\n'
        "<head>\n"
        '<meta charset="utf-8">\n'
        "<style>\n"
        "html,body{margin:0;padding:24px;background:#ffffff;}\n"
        "</style>\n"
        "</head>\n"
        "<body>\n"
        f'<div class="mxgraph" style="max-width:100%;" data-mxgraph="{data_mxgraph}"></div>\n'
        '<script src="https://viewer.diagrams.net/js/viewer-static.min.js"></script>\n'
        "</body>\n"
        "</html>\n"
    )


def count_nonwhite_pixels(rgb_img: Image.Image) -> int:
    """Count pixels where any RGB channel is strictly less than NONWHITE_THRESHOLD."""
    r, g, b = rgb_img.split()
    min_channel = ImageChops.darker(ImageChops.darker(r, g), b)
    histogram = min_channel.histogram()
    return sum(histogram[:NONWHITE_THRESHOLD])


def crop_to_content(rgb_img: Image.Image, pad_px: int = PADDING_PX_3X) -> Image.Image:
    white_bg = Image.new("RGB", rgb_img.size, (255, 255, 255))
    diff = ImageChops.difference(rgb_img, white_bg)
    bbox = diff.getbbox()
    if bbox is None:
        raise ValueError("Rendered screenshot is completely white (no content bbox).")
    left = max(0, bbox[0] - pad_px)
    top = max(0, bbox[1] - pad_px)
    right = min(rgb_img.width, bbox[2] + pad_px)
    bottom = min(rgb_img.height, bbox[3] + pad_px)
    return rgb_img.crop((left, top, right, bottom))


def format_css_dim(val: float) -> str:
    if abs(val - round(val)) < 1e-6:
        return str(int(round(val)))
    return f"{val:.1f}"


def export_drawio_to_png(input_path: Path, output_path: Path) -> int:
    if not input_path.is_file():
        print(f"ERROR Input file not found: {input_path}", file=sys.stderr)
        return 1

    browser = find_browser()
    xml_content = input_path.read_text(encoding="utf-8")
    viewer_html = build_viewer_html(xml_content)

    tmp_root = Path(tempfile.mkdtemp(prefix="drawio_export_"))
    try:
        html_path = tmp_root / "render.html"
        html_path.write_text(viewer_html, encoding="utf-8")
        html_uri = html_path.as_uri()

        last_error = "unknown failure"
        best_cropped: Image.Image | None = None
        best_nonwhite = 0

        for attempt in range(1, MAX_ATTEMPTS + 1):
            profile_dir = tmp_root / f"profile_{attempt}"
            profile_dir.mkdir(parents=True, exist_ok=True)
            shot_path = tmp_root / f"shot_{attempt}.png"

            cmd = [
                str(browser),
                "--headless=new",
                "--disable-gpu",
                "--hide-scrollbars",
                f"--user-data-dir={profile_dir}",
                "--force-device-scale-factor=3",
                f"--window-size={WINDOW_SIZE}",
                f"--virtual-time-budget={VIRTUAL_TIME_BUDGET_MS}",
                f"--screenshot={shot_path}",
                html_uri,
            ]

            try:
                proc = subprocess.run(
                    cmd,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    timeout=RENDER_TIMEOUT_SEC,
                    check=False,
                )
            except subprocess.TimeoutExpired:
                last_error = f"attempt {attempt}/{MAX_ATTEMPTS}: browser timed out after {RENDER_TIMEOUT_SEC}s"
                continue

            if proc.returncode != 0 or not shot_path.is_file():
                stderr_tail = proc.stderr.decode("utf-8", errors="replace").strip()[-240:]
                last_error = (
                    f"attempt {attempt}/{MAX_ATTEMPTS}: browser rc={proc.returncode}, "
                    f"screenshot_exists={shot_path.is_file()} {stderr_tail}"
                )
                continue

            with Image.open(shot_path) as raw_img:
                rgb_img = raw_img.convert("RGB")
                nonwhite = count_nonwhite_pixels(rgb_img)
                if nonwhite <= MIN_NONWHITE_PIXELS:
                    last_error = (
                        f"attempt {attempt}/{MAX_ATTEMPTS}: only {nonwhite} non-white pixels "
                        f"(<= {MIN_NONWHITE_PIXELS}); viewer may not have finished rendering"
                    )
                    continue
                cropped = crop_to_content(rgb_img, PADDING_PX_3X)
                best_cropped = cropped
                best_nonwhite = nonwhite
                break

        if best_cropped is None:
            print(f"ERROR Failed to export {input_path}: {last_error}", file=sys.stderr)
            return 1

        output_path.parent.mkdir(parents=True, exist_ok=True)
        best_cropped.save(output_path, format="PNG", dpi=OUTPUT_DPI)

        w_3x, h_3x = best_cropped.size
        w_1x = w_3x / 3.0
        h_1x = h_3x / 3.0
        print(
            f"OK {output_path} raw={w_3x}x{h_3x} "
            f"css_1x={format_css_dim(w_1x)}x{format_css_dim(h_1x)} "
            f"nonwhite={best_nonwhite}"
        )
        return 0
    finally:
        shutil.rmtree(tmp_root, ignore_errors=True)


def main(argv: list[str]) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")

    if len(argv) != 3:
        print(
            "Usage: python scripts/export-drawio-png.py <input.drawio> <output.png>",
            file=sys.stderr,
        )
        return 2

    input_path = Path(argv[1])
    output_path = Path(argv[2])
    try:
        return export_drawio_to_png(input_path, output_path)
    except Exception as exc:
        print(f"ERROR {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
