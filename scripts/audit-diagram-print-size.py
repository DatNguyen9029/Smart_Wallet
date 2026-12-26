#!/usr/bin/env python3
"""Audit .drawio font sizes and 3x PNG dimensions for >= 10pt printed readability in Word."""

from __future__ import annotations

import html
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DIAGRAMS_DIR = ROOT / "docs" / "thesis" / "diagrams"
FIGURES_DIR = ROOT / "docs" / "thesis" / "figures"

ALL_DIAGRAM_NAMES = (
    "hinh_3_1_architecture",
    "hinh_3_2_uc_overview",
    "hinh_3_3_uc_ai_flow",
    "hinh_3_4_activity_ai",
    "hinh_3_5_sequence_confirm",
    "hinh_3_6_state_draft",
    "hinh_3_7_class_adapter",
    "hinh_3_8_erd_schemas",
    "hinh_3_9_uc_finance_core",
    "hinh_3_10_uc_admin_research",
    "hinh_3_11_activity_rules_engine",
    "hinh_3_12_activity_budget_csv",
    "hinh_3_13_sequence_auth_rls",
    "hinh_3_14_activity_research_consent",
    "hinh_4_1_wav_pipeline",
    "hinh_4_2_deployment_topology",
    "hinh_4_3_testing_pipeline",
    "hinh_5_1_eval_protocol",
    "hinh_5_4_abba_user_study",
)

MIN_FONT_PX = 15.0
DEFAULT_DRAWIO_FONT_PX = 12.0
MAX_W_1X = 645.0
MAX_H_1X = 810.0
MAX_WORD_WIDTH_CM = 15.2
MAX_WORD_HEIGHT_CM = 19.5
MIN_PRINTED_PT = 10.0

TAG_RE = re.compile(r"<[^>]+>")
INLINE_FONT_SIZE_RE = re.compile(r"font-size\s*:\s*(\d+(?:\.\d+)?)\s*(?:px|pt)", re.IGNORECASE)


def parse_style(style_str: str) -> dict[str, str]:
    result: dict[str, str] = {}
    for token in style_str.split(";"):
        token = token.strip()
        if not token or "=" not in token:
            continue
        k, v = token.split("=", 1)
        result[k.strip()] = v.strip()
    return result


def extract_visible_text(raw_value: str) -> str:
    unescaped = html.unescape(raw_value)
    stripped = TAG_RE.sub("", unescaped)
    return html.unescape(stripped).strip()


def compute_word_dims(w_1x: float, h_1x: float) -> tuple[float, float]:
    natural_w_cm = (w_1x / 96.0) * 2.54
    width_cm = min(MAX_WORD_WIDTH_CM, natural_w_cm * 1.05)
    height_cm = width_cm * (h_1x / w_1x)
    if height_cm > MAX_WORD_HEIGHT_CM:
        height_cm = MAX_WORD_HEIGHT_CM
        width_cm = height_cm * (w_1x / h_1x)
    return width_cm, height_cm


def audit_pair(drawio_path: Path, png_path: Path) -> bool:
    label = drawio_path.stem
    issues: list[str] = []

    if not drawio_path.is_file():
        print(f"FAIL {label}: missing drawio file ({drawio_path})")
        return False
    if not png_path.is_file():
        print(f"FAIL {label}: missing PNG file ({png_path})")
        return False

    try:
        tree = ET.parse(drawio_path)
        root = tree.getroot()
    except ET.ParseError as exc:
        print(f"FAIL {label}: invalid XML ({exc})")
        return False

    font_sizes: list[float] = []
    offending_cells: list[str] = []

    for cell in root.findall(".//mxCell"):
        raw_value = cell.attrib.get("value", "")
        if not raw_value:
            continue
        visible = extract_visible_text(raw_value)
        if not visible:
            continue

        cell_id = cell.attrib.get("id", "<no-id>")
        style = parse_style(cell.attrib.get("style", ""))

        if "fontSize" not in style:
            font_sizes.append(DEFAULT_DRAWIO_FONT_PX)
            offending_cells.append(f"{cell_id}(missing fontSize)")
        else:
            try:
                fs = float(style["fontSize"])
                font_sizes.append(fs)
                if fs < MIN_FONT_PX:
                    offending_cells.append(f"{cell_id}(fontSize={fs:g})")
            except ValueError:
                font_sizes.append(DEFAULT_DRAWIO_FONT_PX)
                offending_cells.append(f"{cell_id}(bad fontSize={style['fontSize']})")

        unescaped_value = html.unescape(raw_value)
        for match in INLINE_FONT_SIZE_RE.finditer(unescaped_value):
            inline_fs = float(match.group(1))
            font_sizes.append(inline_fs)
            if inline_fs < MIN_FONT_PX:
                offending_cells.append(f"{cell_id}(inline={inline_fs:g})")

    if offending_cells:
        issues.append("cells=" + ",".join(offending_cells))

    min_font_px = min(font_sizes) if font_sizes else 0.0
    if not font_sizes:
        issues.append("no text-bearing mxCell found")

    try:
        with Image.open(png_path) as im:
            w_3x, h_3x = im.size
    except Exception as exc:
        print(f"FAIL {label}: cannot read PNG ({exc})")
        return False

    w_1x = w_3x / 3.0
    h_1x = h_3x / 3.0

    if w_1x <= 0 or h_1x <= 0:
        print(f"FAIL {label}: invalid PNG dimensions {w_3x}x{h_3x}")
        return False

    if w_1x > MAX_W_1X:
        issues.append(f"W_1x={w_1x:.1f}>{MAX_W_1X:g}")
    if h_1x > MAX_H_1X:
        issues.append(f"H_1x={h_1x:.1f}>{MAX_H_1X:g}")

    width_cm, height_cm = compute_word_dims(w_1x, h_1x)
    min_printed_pt = min_font_px * ((width_cm / 2.54) * 72.0) / w_1x

    if min_printed_pt < MIN_PRINTED_PT:
        issues.append(f"min_printed_pt={min_printed_pt:.2f}<{MIN_PRINTED_PT:g}")

    status = "PASS" if not issues else "FAIL"
    detail = f" | {'; '.join(issues)}" if issues else ""
    print(
        f"{status} {label}: "
        f"css_1x={w_1x:.1f}x{h_1x:.1f} "
        f"word={width_cm:.2f}x{height_cm:.2f}cm "
        f"min_font_px={min_font_px:g} "
        f"min_printed_pt={min_printed_pt:.2f}"
        f"{detail}"
    )
    return not issues


def main(argv: list[str]) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")

    if len(argv) == 2 and argv[1] == "--all":
        pairs = [
            (DIAGRAMS_DIR / f"{name}.drawio", FIGURES_DIR / f"{name}.png")
            for name in ALL_DIAGRAM_NAMES
        ]
    elif len(argv) == 3:
        pairs = [(Path(argv[1]), Path(argv[2]))]
    else:
        print(
            "Usage:\n"
            "  python scripts/audit-diagram-print-size.py <input.drawio> <input.png>\n"
            "  python scripts/audit-diagram-print-size.py --all",
            file=sys.stderr,
        )
        return 2

    all_ok = True
    for drawio_path, png_path in pairs:
        if not audit_pair(drawio_path, png_path):
            all_ok = False
    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
