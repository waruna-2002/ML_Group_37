"""Industry-grade single-page A4 Quality Assurance PDF report builder for TomatoVision."""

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

GRADE_SPECS = {
    "unripe": ("G-UNR", "Green / Breaker", "Hold on vine or controlled ripening room"),
    "ripe": ("G-RPE", "Grade A Marketable", "Approve for fresh retail packing & dispatch"),
    "overripe": ("G-OVR", "Soft / Peak Red", "Priority local sale or paste/sauce processing"),
    "spoiled": ("G-SPL", "Rot / Defect Reject", "Isolate immediately to prevent lot spoilage"),
}


def _clean_latin1(text: str) -> str:
    """Sanitize strings safely for standard PDF Latin-1 core fonts."""
    return str(text).encode("latin-1", "replace").decode("latin-1")


def _compute_lot_grade(
    total: int,
    ripe_pct: float,
    overripe_pct: float,
    spoiled_pct: float,
) -> Tuple[str, str, Tuple[int, int, int], str]:
    """Return commercial lot badge, disposition code, RGB accent, and QA recommendation."""
    if total <= 0:
        return (
            "NO FRUIT DETECTED",
            "RE-INSPECT LOT",
            (71, 84, 103),
            "No tomatoes were counted in this capture. Verify camera angle, lighting, and focus, then run a fresh inspection.",
        )
    if spoiled_pct >= 15.0:
        return (
            "HOLD - HIGH DEFECT",
            "QUARANTINE & RE-SORT",
            (143, 36, 29),
            f"Defect reject rate ({spoiled_pct:.1f}%) exceeds the 15.0% commercial tolerance threshold. "
            "Hold this lot immediately, remove spoiled fruit, and sanitize crates before packing.",
        )
    if ripe_pct >= 65.0 and spoiled_pct < 5.0:
        return (
            "GRADE A - EXPORT READY",
            "APPROVE FOR DISPATCH",
            (92, 141, 118),
            f"Lot meets Grade A commercial standards with {ripe_pct:.1f}% marketable ripe fruit and low spoilage ({spoiled_pct:.1f}%). "
            "Cleared for direct retail packing and cold-chain dispatch.",
        )
    return (
        "GRADE B - SORT REQUIRED",
        "SORT BEFORE PACKING",
        (217, 155, 38),
        f"Mixed maturity profile ({ripe_pct:.1f}% ripe, {overripe_pct:.1f}% overripe, {spoiled_pct:.1f}% spoiled). "
        "Route lot through grading line to separate Grade A retail stock from processing and hold-ripening crates.",
    )


def _render_distribution_chart(counts: Dict[str, int], chart_path: Path) -> None:
    """Render a clean commercial-style horizontal bar chart matching app brand tokens."""
    labels = [c.capitalize() for c in CLASS_NAMES]
    values = [int(counts.get(c, 0)) for c in CLASS_NAMES]
    total = sum(values)
    colors = ["#D99B26", "#E07A6B", "#D93829", "#8F241D"]

    fig, ax = plt.subplots(figsize=(5.4, 3.3), facecolor="#FFFFFF")
    ax.set_facecolor("#FFFFFF")
    bars = ax.barh(labels, values, color=colors, edgecolor="none", height=0.52)
    max_val = max(values + [1])
    ax.set_xlim(0, max_val * 1.38)
    ax.invert_yaxis()
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.spines["left"].set_color("#CBD5E1")
    ax.spines["bottom"].set_color("#CBD5E1")
    ax.tick_params(axis="both", colors="#334155", labelsize=8.5)
    ax.set_xlabel("Unique Tomato Count", fontsize=8.5, color="#475467", fontweight="bold")
    ax.grid(True, axis="x", linestyle="--", alpha=0.35, color="#94A3B8")
    ax.set_axisbelow(True)

    for bar, val in zip(bars, values):
        pct = (val / total * 100.0) if total > 0 else 0.0
        ax.text(
            val + (max_val * 0.03),
            bar.get_y() + bar.get_height() / 2.0,
            f"{val} ({pct:.1f}%)",
            va="center",
            fontsize=8.5,
            fontweight="bold",
            color="#101828",
        )

    plt.tight_layout(pad=0.8)
    chart_path.parent.mkdir(parents=True, exist_ok=True)
    plt.savefig(chart_path, dpi=180, facecolor="#FFFFFF")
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
    """Generate a single-page A4 commercial Quality Assurance inspection certificate PDF."""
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
    ripe_pct = pct_of(ripe_cnt)
    overripe_pct = pct_of(overripe_cnt)
    spoiled_pct = pct_of(spoiled_cnt)

    badge_text, disposition, badge_rgb, qa_note = _compute_lot_grade(
        total=total,
        ripe_pct=ripe_pct,
        overripe_pct=overripe_pct,
        spoiled_pct=spoiled_pct,
    )

    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_margins(left=12, top=11, right=12)
    pdf.set_auto_page_break(auto=False)
    pdf.add_page()

    # 1. Commercial Letterhead Header (186mm usable width)
    pdf.set_fill_color(217, 56, 41)
    pdf.rect(12.0, 10.0, 186.0, 1.4, style="F")

    logo_path = APP_DIR / "static" / "logo.png"
    text_x = 12.0
    if logo_path.exists():
        pdf.image(str(logo_path), x=12.0, y=13.5, w=13.5, h=13.5)
        text_x = 28.0

    pdf.set_xy(text_x, 13.5)
    pdf.set_font("Arial", "B", 14.5)
    pdf.set_text_color(16, 24, 40)
    pdf.cell(105, 6.2, "TOMATOVISION", ln=1)

    pdf.set_xy(text_x, 19.8)
    pdf.set_font("Arial", "B", 7.8)
    pdf.set_text_color(71, 84, 103)
    pdf.cell(110, 4.0, "QUALITY ASSURANCE & COMMERCIAL GRADING CERTIFICATE", ln=1)

    pdf.set_xy(text_x, 23.8)
    pdf.set_font("Arial", "", 7.5)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(
        115,
        3.8,
        f"Document Ref: TV-QA-{_clean_latin1(session_id)}   |   Issued: {_clean_latin1(created_at)}",
        ln=1,
    )

    # Right Lot Grade Status Badge
    pdf.set_fill_color(*badge_rgb)
    pdf.set_text_color(255, 255, 255)
    pdf.set_xy(145.0, 14.5)
    pdf.set_font("Arial", "B", 8.0)
    pdf.cell(53.0, 7.2, badge_text, align="C", fill=True)
    pdf.set_xy(145.0, 22.3)
    pdf.set_font("Arial", "B", 6.8)
    pdf.set_text_color(71, 84, 103)
    pdf.cell(53.0, 4.0, f"DISPOSITION: {disposition}", align="C")

    pdf.set_draw_color(228, 231, 236)
    pdf.line(12.0, 29.2, 198.0, 29.2)

    # 2. Executive 4-Card KPI Strip
    y_kpi = 32.5
    kpis = [
        ("TOTAL UNIQUE COUNT", str(total), "100% of lot", (16, 24, 40)),
        ("MARKETABLE GRADE A", f"{ripe_cnt} ({ripe_pct:.1f}%)", "Retail ready", (92, 141, 118)),
        ("URGENT / PROCESSING", f"{overripe_cnt} ({overripe_pct:.1f}%)", "Short shelf life", (217, 155, 38)),
        ("DEFECT REJECTS", f"{spoiled_cnt} ({spoiled_pct:.1f}%)", "Remove from lot", (143, 36, 29)),
    ]
    card_w = 44.25
    gap = 3.0
    for idx, (label, val_str, sub_str, accent_rgb) in enumerate(kpis):
        x_pos = 12.0 + idx * (card_w + gap)
        pdf.set_fill_color(250, 251, 252)
        pdf.set_draw_color(228, 231, 236)
        pdf.rect(x_pos, y_kpi, card_w, 17.5, style="DF")
        pdf.set_fill_color(*accent_rgb)
        pdf.rect(x_pos, y_kpi, card_w, 1.3, style="F")

        pdf.set_xy(x_pos + 2.5, y_kpi + 2.6)
        pdf.set_font("Arial", "B", 6.8)
        pdf.set_text_color(71, 84, 103)
        pdf.cell(card_w - 5.0, 3.6, label)

        pdf.set_xy(x_pos + 2.5, y_kpi + 6.8)
        pdf.set_font("Arial", "B", 11.2)
        pdf.set_text_color(*accent_rgb)
        pdf.cell(card_w - 5.0, 5.4, val_str)

        pdf.set_xy(x_pos + 2.5, y_kpi + 12.6)
        pdf.set_font("Arial", "", 6.8)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(card_w - 5.0, 3.5, sub_str)

    # 3. Lot & Telemetry Specification Grid
    pdf.set_xy(12.0, y_kpi + 21.0)
    pdf.set_font("Arial", "B", 9.5)
    pdf.set_text_color(16, 24, 40)
    pdf.cell(186.0, 5.5, "1. LOT IDENTIFICATION & INSPECTION PARAMETERS", ln=1)

    meta_rows = [
        ("Lot / Session ID", f"#{session_id}", "QA Inspector", inspector_name),
        ("Capture Source", scan_mode, "Operating Setting", environment),
        ("Spoilage Threshold", f"{spoiled_threshold:.2f} (Cost-Sensitive)", "Lot Disposition", disposition),
    ]
    pdf.set_draw_color(228, 231, 236)
    for k1, v1, k2, v2 in meta_rows:
        pdf.set_fill_color(246, 247, 248)
        pdf.set_text_color(71, 84, 103)
        pdf.set_font("Arial", "B", 7.8)
        pdf.cell(33, 5.8, f" {k1}", border=1, fill=True)
        pdf.set_text_color(16, 24, 40)
        pdf.set_font("Arial", "", 8.0)
        pdf.cell(60, 5.8, f" {_clean_latin1(v1)[:34]}", border=1)
        pdf.set_fill_color(246, 247, 248)
        pdf.set_text_color(71, 84, 103)
        pdf.set_font("Arial", "B", 7.8)
        pdf.cell(33, 5.8, f" {k2}", border=1, fill=True)
        pdf.set_text_color(16, 24, 40)
        pdf.set_font("Arial", "", 8.0)
        pdf.cell(60, 5.8, f" {_clean_latin1(v2)[:34]}", border=1, ln=1)

    # 4. Commercial Ripeness & Grading Schedule
    pdf.ln(3.5)
    pdf.set_font("Arial", "B", 9.5)
    pdf.set_text_color(16, 24, 40)
    pdf.cell(186.0, 5.5, "2. COMMERCIAL GRADING BREAKDOWN SCHEDULE", ln=1)

    pdf.set_fill_color(16, 24, 40)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Arial", "B", 7.8)
    pdf.cell(16, 6.4, " Code", border=1, fill=True)
    pdf.cell(24, 6.4, " Category", border=1, fill=True)
    pdf.cell(16, 6.4, "Count", border=1, align="C", fill=True)
    pdf.cell(18, 6.4, "Share", border=1, align="C", fill=True)
    pdf.cell(36, 6.4, " Specification", border=1, fill=True)
    pdf.cell(76, 6.4, " Packinghouse Action", border=1, fill=True, ln=1)

    pdf.set_text_color(16, 24, 40)
    pdf.set_font("Arial", "", 7.8)
    for idx, cls_name in enumerate(CLASS_NAMES):
        cnt = int(counts.get(cls_name, 0))
        code, spec, action = GRADE_SPECS[cls_name]
        row_fill = idx % 2 == 1
        pdf.set_fill_color(249, 250, 251)
        pdf.set_font("Arial", "B", 7.6)
        pdf.cell(16, 6.0, f" {code}", border=1, fill=row_fill)
        pdf.set_font("Arial", "", 7.8)
        pdf.cell(24, 6.0, f" {cls_name.capitalize()}", border=1, fill=row_fill)
        pdf.cell(16, 6.0, str(cnt), border=1, align="C", fill=row_fill)
        pdf.cell(18, 6.0, f"{pct_of(cnt):.1f}%", border=1, align="C", fill=row_fill)
        pdf.cell(36, 6.0, f" {spec}", border=1, fill=row_fill)
        pdf.cell(76, 6.0, f" {action}", border=1, fill=row_fill, ln=1)

    pdf.set_fill_color(241, 245, 249)
    pdf.set_font("Arial", "B", 7.9)
    pdf.cell(40, 6.4, " LOT TOTAL", border=1, fill=True)
    pdf.cell(16, 6.4, str(total), border=1, align="C", fill=True)
    pdf.cell(18, 6.4, "100.0%" if total > 0 else "0.0%", border=1, align="C", fill=True)
    pdf.cell(
        112,
        6.4,
        f" Marketable Yield: {ripe_pct:.1f}%   |   Unripe Hold: {pct_of(unripe_cnt):.1f}%   |   Defect Rejects: {spoiled_pct:.1f}%",
        border=1,
        fill=True,
        ln=1,
    )

    # 5. Side-by-Side Visual Analytics & Evidence Frame
    pdf.ln(3.8)
    y_vis_title = pdf.get_y()
    pdf.set_font("Arial", "B", 9.5)
    pdf.set_text_color(16, 24, 40)
    pdf.cell(91.0, 5.5, "3. GRADE DISTRIBUTION ANALYTICS")
    pdf.set_xy(107.0, y_vis_title)
    pdf.cell(91.0, 5.5, "4. CAPTURED VISUAL EVIDENCE FRAME", ln=1)

    y_vis_top = pdf.get_y() + 0.8
    box_h = 62.0

    pdf.set_draw_color(228, 231, 236)
    pdf.set_fill_color(255, 255, 255)
    pdf.rect(12.0, y_vis_top, 91.0, box_h, style="DF")
    pdf.set_fill_color(17, 20, 23)
    pdf.rect(107.0, y_vis_top, 91.0, box_h, style="DF")

    if chart_path.exists():
        cw, ch = _fit_box_dimensions(chart_path, max_w_mm=88.0, max_h_mm=box_h - 3.0)
        cx = 12.0 + (91.0 - cw) / 2.0
        cy = y_vis_top + (box_h - ch) / 2.0
        pdf.image(str(chart_path), x=cx, y=cy, w=cw, h=ch)
        try:
            chart_path.unlink()
        except OSError:
            pass

    if snap_file and snap_file.exists():
        sw, sh = _fit_box_dimensions(snap_file, max_w_mm=88.0, max_h_mm=box_h - 3.0)
        sx = 107.0 + (91.0 - sw) / 2.0
        sy = y_vis_top + (box_h - sh) / 2.0
        pdf.image(str(snap_file), x=sx, y=sy, w=sw, h=sh)
    else:
        pdf.set_xy(110.0, y_vis_top + 27.0)
        pdf.set_font("Arial", "I", 8.2)
        pdf.set_text_color(154, 164, 178)
        pdf.cell(85.0, 6.0, "No snapshot frame captured in this session.", align="C")

    # 6. Automated QA Disposition Summary Box
    y_rec = y_vis_top + box_h + 4.0
    pdf.set_xy(12.0, y_rec)
    pdf.set_fill_color(246, 247, 248)
    pdf.set_draw_color(228, 231, 236)
    pdf.rect(12.0, y_rec, 186.0, 16.5, style="DF")
    pdf.set_fill_color(*badge_rgb)
    pdf.rect(12.0, y_rec, 1.6, 16.5, style="F")

    pdf.set_xy(16.0, y_rec + 2.0)
    pdf.set_font("Arial", "B", 8.0)
    pdf.set_text_color(16, 24, 40)
    pdf.cell(178.0, 4.2, f"5. AUTOMATED QA DISPOSITION SUMMARY ({disposition})", ln=1)
    pdf.set_xy(16.0, y_rec + 6.4)
    pdf.set_font("Arial", "", 7.8)
    pdf.set_text_color(71, 84, 103)
    pdf.multi_cell(178.0, 4.1, _clean_latin1(qa_note))

    # 7. Sign-Off & Audit Verification Footer
    y_sig = y_rec + 20.5
    pdf.set_draw_color(180, 188, 198)
    pdf.line(12.0, y_sig + 11.0, 88.0, y_sig + 11.0)
    pdf.line(112.0, y_sig + 11.0, 198.0, y_sig + 11.0)

    pdf.set_font("Arial", "B", 7.4)
    pdf.set_text_color(71, 84, 103)
    pdf.set_xy(12.0, y_sig + 12.2)
    pdf.cell(76.0, 3.8, f"QA Inspector: {_clean_latin1(inspector_name)}")
    pdf.set_xy(112.0, y_sig + 12.2)
    pdf.cell(86.0, 3.8, "Packinghouse Supervisor Approval / Stamp")

    pdf.set_xy(12.0, 279.0)
    pdf.set_draw_color(228, 231, 236)
    pdf.line(12.0, 277.5, 198.0, 277.5)
    pdf.set_font("Arial", "I", 7.0)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(
        186.0,
        4.0,
        "TomatoVision Automated Quality Grading System (SLTC CCS4340 ML_Group_37)  |  "
        "Verify occluded or hidden-side defects manually on critical export lots.",
        align="C",
    )

    pdf_path = out_root / f"TomatoVision_Report_Session_{session_id}.pdf"
    pdf.output(str(pdf_path))
    return pdf_path
