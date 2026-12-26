"""
Sinh 2 biểu đồ thực nghiệm độ phân giải 300 DPI từ các tệp JSON thật trong data/eval_results/:
  - docs/thesis/figures/hinh_5_2_dev_ablation.png
  - docs/thesis/figures/hinh_5_3_oos_safety.png
Tuyệt đối không hardcode số liệu; mọi cột đều đọc trực tiếp từ JSON kết quả.
"""

import json
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
EVAL_DIR = ROOT / "data" / "eval_results"
OUT_DIR = ROOT / "docs" / "thesis" / "figures"
OUT_DIR.mkdir(parents=True, exist_ok=True)

plt.rcParams["font.family"] = "sans-serif"
plt.rcParams["font.sans-serif"] = ["Arial", "Segoe UI", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False


def load_summary(name: str) -> dict:
    path = EVAL_DIR / name
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)["summary"]


def ratio_pct(ratio_str: str | None) -> float:
    if not ratio_str or "/" not in ratio_str:
        return 0.0
    num, den = ratio_str.split("/")
    den_v = int(den)
    return (int(num) / den_v) * 100.0 if den_v > 0 else 0.0


def pct(num: int, den: int) -> float:
    return (num / den) * 100.0 if den > 0 else 0.0


def fmt_pct1(val: float) -> str:
    return f"{Decimal(str(val)).quantize(Decimal('0.1'), rounding=ROUND_HALF_UP)}%"


def build_dev_ablation_chart():
    modes = ["B0", "B1", "B2", "B3"]
    labels = [
        "B0\n(Regex)",
        "B1\n(LLM tự do)",
        "B2\n(+Schema)",
        "B3\n(Đầy đủ)",
    ]
    summaries = [load_summary(f"dev_{m.lower()}_full50.json") for m in modes]

    a_pct = [pct(s["a_correct"], s["n"]) for s in summaries]
    amt_pct = [ratio_pct(s.get("amount_exact_match")) for s in summaries]
    date_pct = [ratio_pct(s.get("date_exact_match")) for s in summaries]
    cat_f1_pct = [(s.get("category_macro_f1") or 0.0) * 100.0 for s in summaries]

    x = np.arange(len(modes))
    width = 0.2

    fig, ax = plt.subplots(figsize=(5.95, 4.0), dpi=300)
    series = [
        ("(a) Đúng đủ (kèm ngày)", a_pct, "#0f766e"),
        ("Tiền Exact-match", amt_pct, "#2563eb"),
        ("Ngày Exact-match", date_pct, "#d97706"),
        ("Danh mục Macro-F1", cat_f1_pct, "#7c3aed"),
    ]

    for idx, (label, vals, color) in enumerate(series):
        offset = (idx - 1.5) * width
        bars = ax.bar(x + offset, vals, width, label=label, color=color, edgecolor="white", linewidth=0.5)
        for bar, val in zip(bars, vals):
            ax.text(
                bar.get_x() + bar.get_width() / 2,
                val + 2.0,
                fmt_pct1(val),
                ha="center",
                va="bottom",
                rotation=90,
                fontsize=10.5,
                fontweight="bold",
                color="#1e293b",
            )

    ax.set_ylabel("Tỷ lệ (%)", fontsize=10.5, fontweight="bold", color="#0f172a")
    ax.set_title(
        "Hiệu năng Ablation B0 - B3 trên tập Dev (n = 50)",
        fontsize=11.0,
        fontweight="bold",
        color="#0f172a",
        pad=10,
    )
    ax.set_xticks(x)
    ax.set_xticklabels(labels, fontsize=10.5, color="#0f172a")
    ax.tick_params(axis="y", labelsize=10.5)
    ax.set_ylim(0, 134)
    ax.set_yticks([0, 20, 40, 60, 80, 100])
    ax.grid(axis="y", linestyle="--", alpha=0.45, color="#94a3b8")
    ax.set_axisbelow(True)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.legend(
        loc="upper center",
        bbox_to_anchor=(0.48, -0.22),
        ncol=2,
        frameon=True,
        facecolor="#f8fafc",
        edgecolor="#cbd5e1",
        fontsize=10.5,
        columnspacing=1.0,
        handletextpad=0.4,
    )

    fig.subplots_adjust(left=0.13, right=0.98, top=0.90, bottom=0.33)
    out_path = OUT_DIR / "hinh_5_2_dev_ablation.png"
    fig.savefig(out_path, dpi=300)
    plt.close(fig)
    print(f"PASS | Generated {out_path.name} ({out_path.stat().st_size} bytes)")


def build_oos_safety_chart():
    modes = ["B0", "B1", "B2", "B3"]
    dev_summaries = [load_summary(f"dev_{m.lower()}_full50.json") for m in modes]
    oos_b0 = load_summary("oos_b0_full20.json")
    oos_b3 = load_summary("oos_b3_full20.json")

    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(5.95, 4.3), dpi=300, gridspec_kw={"width_ratios": [1.35, 1.0]}
    )

    # Khung trái: Phân bố 4 nhóm (a)(b)(c)(d) trên Dev-50
    x = np.arange(len(modes))
    a_vals = np.array([s["a_correct"] for s in dev_summaries])
    b_vals = np.array([s["b_safe_clarify_reject"] for s in dev_summaries])
    c_vals = np.array([s["c_wrong_extract"] for s in dev_summaries])
    d_vals = np.array([s["d_tech_error"] for s in dev_summaries])

    ax1.bar(x, a_vals, 0.62, label="(a) Đúng đủ", color="#0f766e")
    ax1.bar(x, b_vals, 0.62, bottom=a_vals, label="(b) Làm rõ/từ chối", color="#0284c7")
    ax1.bar(x, c_vals, 0.62, bottom=a_vals + b_vals, label="(c) Trích sai", color="#e11d48")
    ax1.bar(x, d_vals, 0.62, bottom=a_vals + b_vals + c_vals, label="(d) Lỗi KT", color="#64748b")

    for i in range(len(modes)):
        segments = [
            ("a", a_vals[i], 0, "#0f766e"),
            ("b", b_vals[i], a_vals[i], "#0284c7"),
            ("c", c_vals[i], a_vals[i] + b_vals[i], "#e11d48"),
            ("d", d_vals[i], a_vals[i] + b_vals[i] + c_vals[i], "#475569"),
        ]
        for seg_name, val, bot, seg_color in segments:
            if val >= 5:
                ax1.text(
                    i,
                    bot + val / 2,
                    str(int(val)),
                    ha="center",
                    va="center",
                    color="white",
                    fontsize=10.5,
                    fontweight="bold",
                )
            elif val > 0 and bot >= 45:
                ax1.text(
                    i,
                    bot + val + 1.2,
                    f"{seg_name}={int(val)}",
                    ha="center",
                    va="bottom",
                    color=seg_color,
                    fontsize=10.5,
                    fontweight="bold",
                )

    ax1.set_title("Phân bố Dev (n = 50)", fontsize=10.8, fontweight="bold", color="#0f172a", pad=8)
    ax1.set_ylabel("Số câu", fontsize=10.5, fontweight="bold")
    ax1.set_xticks(x)
    ax1.set_xticklabels(modes, fontsize=10.5)
    ax1.tick_params(axis="y", labelsize=10.5)
    ax1.set_ylim(0, 60)
    ax1.grid(axis="y", linestyle="--", alpha=0.4, color="#94a3b8")
    ax1.set_axisbelow(True)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(
        loc="upper center",
        bbox_to_anchor=(0.52, -0.17),
        ncol=2,
        frameon=False,
        fontsize=10.5,
        columnspacing=0.8,
        handletextpad=0.4,
    )

    # Khung phải: Tỷ lệ từ chối an toàn trên OOS-20 (B0 vs B3)
    oos_labels = ["B0\n(Regex)", "B3\n(Đầy đủ)"]
    oos_rates = [
        pct(oos_b0["b_safe_clarify_reject"], oos_b0["n"]),
        pct(oos_b3["b_safe_clarify_reject"], oos_b3["n"]),
    ]
    bars = ax2.bar(oos_labels, oos_rates, width=0.55, color=["#f59e0b", "#0f766e"], edgecolor="white")
    for bar, val, raw in zip(bars, oos_rates, [oos_b0, oos_b3]):
        ax2.text(
            bar.get_x() + bar.get_width() / 2,
            val + 3.0,
            f"{val:.1f}%\n({raw['b_safe_clarify_reject']}/{raw['n']})",
            ha="center",
            va="bottom",
            fontsize=10.5,
            fontweight="bold",
            color="#0f172a",
        )
    ax2.set_title("Từ chối OOS (n = 20)", fontsize=10.8, fontweight="bold", color="#0f172a", pad=8)
    ax2.set_ylabel("Tỷ lệ (%)", fontsize=10.5, fontweight="bold")
    ax2.tick_params(axis="x", labelsize=10.5)
    ax2.tick_params(axis="y", labelsize=10.5)
    ax2.set_ylim(0, 132)
    ax2.set_yticks([0, 20, 40, 60, 80, 100])
    ax2.grid(axis="y", linestyle="--", alpha=0.4, color="#94a3b8")
    ax2.set_axisbelow(True)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)

    fig.subplots_adjust(left=0.12, right=0.98, top=0.90, bottom=0.30, wspace=0.40)
    out_path = OUT_DIR / "hinh_5_3_oos_safety.png"
    fig.savefig(out_path, dpi=300)
    plt.close(fig)
    print(f"PASS | Generated {out_path.name} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    build_dev_ablation_chart()
    build_oos_safety_chart()
