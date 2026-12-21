"""Single-page A4 PDF quality inspection report builder with KPI strip, chart, and snapshot."""

from pathlib import Path
from typing import Dict, Optional, Tuple

import cv2
from fpdf import FPDF
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from src.config import CLASS_NAMES

APP_DIR = Path(__file__).resolve().parent
GENERATED_REPORTS_DIR = APP_DIR / "generated_reports"

CATEGORY_ACTIONS = {
    "unripe": "Not ready for sale; keep on vine or allow controlled post-harvest ripening.",
    "ripe": "Market-ready Grade A produce; suitable for fresh retail distribution.",
    "overripe": "Short shelf life; prioritize immediate local sale or paste processing.",
    "spoiled": "Quality reject; isolate immediately to prevent rot spreading in storage.",
}


def _clean_latin1(text: str) -> str:
    """Sanitize strings safely for standard PDF Latin-1 core fonts."""
    return str(text).encode("latin-1", "replace").decode("latin-1")


def _render_distribution_chart(counts: Dict[str, int], chart_path: Path) -> None:
    """Render a compact high-DPI horizontal bar chart for side-by-side A4 placement."""
    labels = [c.capitalize() for c in CLASS_NAMES]
    values = [int(counts.get(c, 0)) for c in CLASS_NAMES]
    total = sum(values)
    colors = ["#2ea043", "#e5532d", "#d97706", "#7e22ce"]

    fig, ax = plt.subplots(figsize=(5.4, 3.4))
    bars = ax.barh(labels, values, color=colors, edgecolor="#1e2923", height=0.52)
    max_val = max(values + [1])
    ax.set_xlim(0, max_val * 1.34)
    ax.set_xlabel("Unique Tomato Count", fontsize=9)
    ax.set_title("Category Share Breakdown", fontsize=10, fontweight="bold")
    ax.grid(True, axis="x", alpha=0.3)

    for bar, val in zip(bars, values):
        pct = (val / total * 100.0) if total > 0 else 0.0
        ax.text(
            val + (max_val * 0.025),
            bar.get_y() + bar.get_height() / 2.0,
            f"{val} ({pct:.1f}%)",
            va="center",
            fontsize=8.5,
            fontweight="bold",
        )

    plt.tight_layout()
    chart_path.parent.mkdir(parents=True, exist_ok=True)
    plt.savefig(chart_path, dpi=160)
    plt.close(fig)


def _fit_box_dimensions(
    image_path: Path,
    max_w_mm: float,
    max_h_mm: float,
) -> Tuple[float, float]:
    """Compute proportional PDF image width and height inside a fixed bounding box."""
    img = cv2.imread(str(image_path))
    if img is None or img.shape[0] == 0 or img.shape[1] == 0:
        return max_w_mm, max_h_mm
    h_px, w_px = img.shape[:2]
    aspect = w_px / float(h_px)
    w_mm = max_w_mm
    h_mm = w_mm / aspect
    if h_mm > max_h_mm:
        h_mm = max_h_mm
        w_mm = h_mm * aspect
    return round(w_mm, 2), round(h_mm, 2)


def generate_inspection_pdf(
    session_id,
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
    """Generate a clean single-page A4 PDF report containing metadata, table, chart, and snapshot."""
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
    unripe_cnt = int(counts.get("unripe", 0))
    ripe_cnt = int(counts.get("ripe", 0))
    overripe_cnt = int(counts.get("overripe", 0))
    spoiled_cnt = int(counts.get("spoiled", 0))

    pct_of = lambda v: (v / total * 100.0) if total > 0 else 0.0

    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_margins(left=12, top=12, right=12)
    pdf.set_auto_page_break(auto=False)
    pdf.add_page()

    # 1. Top Header Banner (186mm usable width)
    logo_path = APP_DIR / "static" / "logo.png"
    has_logo = logo_path.exists()
    text_prefix = "              " if has_logo else "  "

    pdf.set_fill_color(19, 56, 38)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Arial", "B", 14)
    pdf.cell(186, 9, f"{text_prefix}TomatoVision - Quality & Yield Inspection Report", ln=1, fill=True)
    pdf.set_font("Arial", "", 8.5)
    pdf.set_fill_color(29, 111, 66)
    pdf.cell(
        186,
        5.5,
        f"{text_prefix}SLTC CCS4340 Machine Learning (ML_Group_37)  |  Session #{session_id}  |  {_clean_latin1(created_at)}",
        ln=1,
        fill=True,
    )
    if has_logo:
        pdf.image(str(logo_path), x=14.5, y=13.5, w=11.5, h=11.5)

    pdf.set_text_color(24, 36, 29)
    pdf.ln(3.5)

    # 2. Four Executive KPI Summary Cards
    kpis = [
        ("TOTAL COUNTED", str(total), (235, 243, 238)),
        ("MARKETABLE RIPE", f"{ripe_cnt} ({pct_of(ripe_cnt):.1f}%)", (253, 239, 234)),
        ("URGENT OVERRIPE", f"{overripe_cnt} ({pct_of(overripe_cnt):.1f}%)", (254, 246, 231)),
        ("SPOILED REJECTS", f"{spoiled_cnt} ({pct_of(spoiled_cnt):.1f}%)", (244, 236, 251)),
    ]
    y_kpi = pdf.get_y()
    card_w = 44.25
    gap = 3.0
    for idx, (label, val_str, rgb) in enumerate(kpis):
        x_pos = 12.0 + idx * (card_w + gap)
        pdf.set_fill_color(*rgb)
        pdf.set_draw_color(205, 216, 209)
        pdf.rect(x_pos, y_kpi, card_w, 15.0, style="DF")
        pdf.set_xy(x_pos + 2.5, y_kpi + 2.2)
        pdf.set_font("Arial", "B", 7.2)
        pdf.set_text_color(88, 105, 95)
        pdf.cell(card_w - 5.0, 4.0, label, ln=1)
        pdf.set_xy(x_pos + 2.5, y_kpi + 7.0)
        pdf.set_font("Arial", "B", 11.5)
        pdf.set_text_color(24, 36, 29)
        pdf.cell(card_w - 5.0, 6.0, val_str)

    pdf.set_xy(12, y_kpi + 18.5)

    # 3. Compact Two-Column Metadata Section
    pdf.set_font("Arial", "B", 10.5)
    pdf.cell(186, 6.5, "1. Inspection Session Metadata", ln=1)

    meta_pairs = [
        ("Inspector", inspector_name, "Inspection Setting", environment),
        ("Input Mode", scan_mode, "Spoilage Threshold", f"{spoiled_threshold:.2f} (Cost-Sensitive)"),
        ("Unripe Hold Count", f"{unripe_cnt} ({pct_of(unripe_cnt):.1f}%)", "AI Engine Status", model_status),
    ]
    pdf.set_draw_color(215, 224, 218)
    for k1, v1, k2, v2 in meta_pairs:
        pdf.set_fill_color(247, 250, 248)
        pdf.set_font("Arial", "B", 8.5)
        pdf.cell(33, 6.2, f" {k1}:", border=1, fill=True)
        pdf.set_font("Arial", "", 8.5)
        pdf.cell(57, 6.2, f" {_clean_latin1(v1)[:34]}", border=1)
        pdf.set_font("Arial", "B", 8.5)
        pdf.cell(35, 6.2, f" {k2}:", border=1, fill=True)
        pdf.set_font("Arial", "", 8.2)
        pdf.cell(61, 6.2, f" {_clean_latin1(v2)[:38]}", border=1, ln=1)

    pdf.ln(3.5)

    # 4. Ripeness & Quality Breakdown Table
    pdf.set_font("Arial", "B", 10.5)
    pdf.cell(186, 6.5, "2. Tomato Count and Ripeness Grading Table", ln=1)

    pdf.set_fill_color(228, 239, 232)
    pdf.set_font("Arial", "B", 8.8)
    pdf.cell(28, 6.8, " Category", border=1, fill=True)
    pdf.cell(20, 6.8, "Count", border=1, align="C", fill=True)
    pdf.cell(24, 6.8, "Share (%)", border=1, align="C", fill=True)
    pdf.cell(114, 6.8, " Recommended Agricultural Action", border=1, fill=True, ln=1)

    pdf.set_font("Arial", "", 8.5)
    for idx, cls_name in enumerate(CLASS_NAMES):
        cnt = int(counts.get(cls_name, 0))
        row_fill = idx % 2 == 1
        pdf.set_fill_color(250, 252, 250)
        pdf.cell(28, 6.5, f" {cls_name.capitalize()}", border=1, fill=row_fill)
        pdf.cell(20, 6.5, str(cnt), border=1, align="C", fill=row_fill)
        pdf.cell(24, 6.5, f"{pct_of(cnt):.1f}%", border=1, align="C", fill=row_fill)
        pdf.cell(114, 6.5, f" {CATEGORY_ACTIONS[cls_name]}", border=1, fill=row_fill, ln=1)

    pdf.set_fill_color(228, 239, 232)
    pdf.set_font("Arial", "B", 8.8)
    pdf.cell(28, 6.8, " TOTAL", border=1, fill=True)
    pdf.cell(20, 6.8, str(total), border=1, align="C", fill=True)
    pdf.cell(24, 6.8, "100.0%" if total > 0 else "0.0%", border=1, align="C", fill=True)
    pdf.cell(
        114,
        6.8,
        f" Marketable Grade A: {pct_of(ripe_cnt):.1f}%  |  Quality Rejects: {pct_of(spoiled_cnt):.1f}%",
        border=1,
        fill=True,
        ln=1,
    )

    pdf.ln(4.0)

    # 5. Side-by-Side Visual Chart and Annotated Snapshot (fits on Page 1)
    y_vis_title = pdf.get_y()
    pdf.set_font("Arial", "B", 10.5)
    pdf.cell(92, 6.5, "3. Visual Distribution Chart")
    pdf.set_xy(108, y_vis_title)
    pdf.cell(90, 6.5, "4. Annotated Inspection Snapshot", ln=1)

    y_vis_top = pdf.get_y() + 1.0
    box_h = 62.0

    # Draw framing panels for visual evidence
    pdf.set_draw_color(210, 220, 214)
    pdf.rect(12.0, y_vis_top, 92.0, box_h)
    pdf.rect(108.0, y_vis_top, 90.0, box_h)

    if chart_path.exists():
        cw, ch = _fit_box_dimensions(chart_path, max_w_mm=89.0, max_h_mm=box_h - 3.0)
        cx = 12.0 + (92.0 - cw) / 2.0
        cy = y_vis_top + (box_h - ch) / 2.0
        pdf.image(str(chart_path), x=cx, y=cy, w=cw, h=ch)
        try:
            chart_path.unlink()
        except OSError:
            pass

    if snap_file and snap_file.exists():
        sw, sh = _fit_box_dimensions(snap_file, max_w_mm=87.0, max_h_mm=box_h - 3.0)
        sx = 108.0 + (90.0 - sw) / 2.0
        sy = y_vis_top + (box_h - sh) / 2.0
        pdf.image(str(snap_file), x=sx, y=sy, w=sw, h=sh)
    else:
        pdf.set_xy(112.0, y_vis_top + 26.0)
        pdf.set_font("Arial", "I", 8.5)
        pdf.set_text_color(120, 130, 125)
        pdf.cell(82.0, 6.0, "No snapshot frame captured in this session.", align="C")

    # 6. Bottom Responsible AI Disclaimer Box on the same single A4 page
    y_footer = y_vis_top + box_h + 4.5
    pdf.set_xy(12.0, y_footer)
    pdf.set_fill_color(245, 248, 246)
    pdf.set_draw_color(210, 220, 214)
    pdf.set_text_color(75, 88, 80)
    pdf.set_font("Arial", "I", 7.8)
    pdf.multi_cell(
        186.0,
        4.3,
        "Responsible AI & Limitation Note (SLTC CCS4340 ML_Group_37): Automated fruit counts and "
        "ripeness categories are estimated from visible camera angles. Hidden-side rot lesions, "
        "heavy leaf occlusion, or extreme glare should be verified manually during critical sorting.",
        border=1,
        fill=True,
    )

    pdf_out = out_root / f"TomatoVision_Report_Session_{session_id}.pdf"
    pdf.output(str(pdf_out))
    return pdf_out
