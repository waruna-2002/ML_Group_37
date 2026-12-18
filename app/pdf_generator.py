"""Automated PDF quality inspection report builder with charts and snapshots."""

from pathlib import Path
from typing import Dict, Optional

import cv2
from fpdf import FPDF
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from src.config import CLASS_NAMES

APP_DIR = Path(__file__).resolve().parent
GENERATED_REPORTS_DIR = APP_DIR / "generated_reports"

CATEGORY_ACTIONS = {
    "unripe": "Not ready for harvest or sale; retain on vine or allow controlled ripening.",
    "ripe": "Market-ready Grade A produce; suitable for fresh distribution and retail.",
    "overripe": "Short shelf life; prioritize immediate local sale or sauce/paste processing.",
    "spoiled": "Quality reject; remove immediately to prevent fungal or bacterial spread.",
}


def _render_distribution_chart(counts: Dict[str, int], chart_path: Path) -> None:
    """Create a horizontal bar chart showing counts and percentages across the 4 categories."""
    labels = [c.capitalize() for c in CLASS_NAMES]
    values = [int(counts.get(c, 0)) for c in CLASS_NAMES]
    total = sum(values)
    colors = ["#3cb44b", "#eb5a28", "#ffa500", "#8228a0"]

    fig, ax = plt.subplots(figsize=(6.8, 3.0))
    bars = ax.barh(labels, values, color=colors, edgecolor="#222222", height=0.55)
    max_val = max(values + [1])
    ax.set_xlim(0, max_val * 1.28)
    ax.set_xlabel("Tomato Count")
    ax.set_title("Inspection Category Distribution")
    ax.grid(True, axis="x", alpha=0.3)

    for bar, val in zip(bars, values):
        pct = (val / total * 100.0) if total > 0 else 0.0
        ax.text(
            val + (max_val * 0.02),
            bar.get_y() + bar.get_height() / 2.0,
            f"{val} ({pct:.1f}%)",
            va="center",
            fontsize=9,
            fontweight="bold",
        )

    plt.tight_layout()
    chart_path.parent.mkdir(parents=True, exist_ok=True)
    plt.savefig(chart_path, dpi=150)
    plt.close(fig)


def generate_inspection_pdf(
    session_id: int,
    inspector_name: str,
    scan_mode: str,
    environment: str,
    created_at: str,
    counts: Dict[str, int],
    spoiled_threshold: float,
    model_status: str,
    snapshot_bgr=None,
    existing_snapshot_path: Optional[Path] = None,
    output_dir: Optional[Path] = None,
) -> Path:
    """Build and save a downloadable PDF report summarizing tomato counts and grading."""
    out_root = output_dir or GENERATED_REPORTS_DIR
    out_root.mkdir(parents=True, exist_ok=True)

    chart_path = out_root / f"chart_session_{session_id}.png"
    _render_distribution_chart(counts, chart_path)

    snap_file: Optional[Path] = None
    if snapshot_bgr is not None:
        snap_file = out_root / f"snapshot_session_{session_id}.jpg"
        cv2.imwrite(str(snap_file), snapshot_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    elif existing_snapshot_path and existing_snapshot_path.exists():
        snap_file = existing_snapshot_path

    total = sum(int(counts.get(c, 0)) for c in CLASS_NAMES)
    ripe_cnt = int(counts.get("ripe", 0))
    spoiled_cnt = int(counts.get("spoiled", 0))
    marketable_pct = (ripe_cnt / total * 100.0) if total > 0 else 0.0
    reject_pct = (spoiled_cnt / total * 100.0) if total > 0 else 0.0

    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=14)
    pdf.add_page()

    # Header banner
    pdf.set_fill_color(24, 78, 52)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Arial", "B", 15)
    pdf.cell(0, 12, "  TomatoVision - Quality & Yield Inspection Report", ln=1, fill=True)

    pdf.set_text_color(30, 30, 30)
    pdf.ln(3)

    # Metadata section
    pdf.set_font("Arial", "B", 11)
    pdf.cell(0, 7, "1. Session Metadata", ln=1)
    pdf.set_font("Arial", "", 9.5)

    meta_rows = [
        ("Session ID", f"#{session_id}"),
        ("Inspector", inspector_name),
        ("Date & Time", created_at),
        ("Input Mode", scan_mode),
        ("Inspection Setting", environment),
        ("Spoilage Threshold", f"{spoiled_threshold:.2f} (Cost-Sensitive)"),
        ("AI Engine Status", model_status),
    ]
    for key, val in meta_rows:
        pdf.set_font("Arial", "B", 9.5)
        pdf.cell(46, 6, f"{key}:", border=0)
        pdf.set_font("Arial", "", 9.5)
        safe_val = str(val).encode("latin-1", "replace").decode("latin-1")
        pdf.cell(0, 6, safe_val, ln=1)

    pdf.ln(3)

    # Summary KPI row
    pdf.set_font("Arial", "B", 11)
    pdf.cell(0, 7, "2. Tomato Count and Ripeness Breakdown", ln=1)

    pdf.set_fill_color(235, 242, 238)
    pdf.set_font("Arial", "B", 9.5)
    pdf.cell(32, 7, "Category", border=1, fill=True)
    pdf.cell(22, 7, "Count", border=1, align="C", fill=True)
    pdf.cell(26, 7, "Share (%)", border=1, align="C", fill=True)
    pdf.cell(110, 7, "Recommended Handling Action", border=1, fill=True, ln=1)

    pdf.set_font("Arial", "", 9)
    for cls_name in CLASS_NAMES:
        cnt = int(counts.get(cls_name, 0))
        pct = (cnt / total * 100.0) if total > 0 else 0.0
        pdf.cell(32, 7, cls_name.capitalize(), border=1)
        pdf.cell(22, 7, str(cnt), border=1, align="C")
        pdf.cell(26, 7, f"{pct:.1f}%", border=1, align="C")
        pdf.cell(110, 7, CATEGORY_ACTIONS[cls_name], border=1, ln=1)

    pdf.set_font("Arial", "B", 9.5)
    pdf.cell(32, 7, "TOTAL", border=1, fill=True)
    pdf.cell(22, 7, str(total), border=1, align="C", fill=True)
    pdf.cell(26, 7, "100.0%" if total > 0 else "0.0%", border=1, align="C", fill=True)
    pdf.cell(
        110,
        7,
        f"Marketable Ripe: {marketable_pct:.1f}% | Spoiled Rejects: {reject_pct:.1f}%",
        border=1,
        fill=True,
        ln=1,
    )

    pdf.ln(4)

    # Embedded distribution chart
    pdf.set_font("Arial", "B", 11)
    pdf.cell(0, 7, "3. Visual Distribution Chart", ln=1)
    if chart_path.exists():
        pdf.image(str(chart_path), x=15, w=155)
        try:
            chart_path.unlink()
        except OSError:
            pass

    # Embedded annotated frame snapshot if available
    if snap_file and snap_file.exists():
        pdf.ln(2)
        pdf.set_font("Arial", "B", 11)
        pdf.cell(0, 7, "4. Annotated Inspection Snapshot", ln=1)
        pdf.image(str(snap_file), x=25, w=130)

    pdf.ln(3)
    pdf.set_font("Arial", "I", 8)
    pdf.set_text_color(90, 90, 90)
    pdf.multi_cell(
        0,
        4.2,
        "Responsible AI Note (SLTC CCS4340 ML_Group_37): Counts and ripeness grades are automated "
        "visual estimates from visible camera angles. Hidden-side defects or severe leaf occlusion "
        "should be verified manually during critical sorting decisions.",
    )

    pdf_out = out_root / f"TomatoVision_Report_Session_{session_id}.pdf"
    pdf.output(str(pdf_out))
    return pdf_out
