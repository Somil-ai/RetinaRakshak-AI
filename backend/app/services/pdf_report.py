import os
from datetime import datetime
from xml.sax.saxutils import escape
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    Image as RLImage,
)

REPORTS_DIR = os.path.abspath("generated_reports")
os.makedirs(REPORTS_DIR, exist_ok=True)

CYPRUS = colors.HexColor("#004643")
SAND = colors.HexColor("#F0EDE5")
BORDER = colors.HexColor("#D6D0C4")
INK = colors.HexColor("#0F1F1E")
MUTED = colors.HexColor("#5A6B69")

LESION_META = [
    ("MA", "Microaneurysms", "#EF4444"),
    ("HE", "Haemorrhages", "#F97316"),
    ("EX", "Hard Exudates", "#EAB308"),
    ("SE", "Soft Exudates", "#06B6D4"),
]

EYE_LABELS = {
    "OD": "OD (Right Eye)",
    "OS": "OS (Left Eye)",
    "Unspecified": "Unspecified",
}


def _format_iso_date(iso_str: str | None) -> str:
    if not iso_str:
        return ""
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        return dt.strftime("%d %b %Y")
    except Exception:
        return ""


def generate_screening_pdf(screening_data: dict) -> str:
    sid = screening_data["screening_id"]
    out_path = os.path.join(REPORTS_DIR, f"RetinaRakshak_Report_{sid}.pdf")

    doc = SimpleDocTemplate(
        out_path,
        pagesize=A4,
        rightMargin=30,
        leftMargin=30,
        topMargin=22,
        bottomMargin=22,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "RRTitle", parent=styles["Heading1"], textColor=CYPRUS, fontSize=16.5, spaceAfter=2
    )
    sub_style = ParagraphStyle(
        "RRSub", parent=styles["Normal"], textColor=MUTED, fontSize=8.2, spaceAfter=7
    )
    sec_style = ParagraphStyle(
        "RRSec", parent=styles["Heading2"], textColor=CYPRUS, fontSize=10.3, spaceBefore=6, spaceAfter=4
    )
    body_style = ParagraphStyle(
        "RRBody", parent=styles["Normal"], textColor=INK, fontSize=8.3, leading=11.2
    )
    caption_style = ParagraphStyle(
        "RRCaption", parent=body_style, fontSize=7.8, alignment=TA_CENTER
    )

    story = []

    # Header
    story.append(Paragraph("RetinaRakshak AI", title_style))
    story.append(
        Paragraph(
            f"Multi-Graded, Lesion-Segmented Diabetic Retinopathy Screening Report  |  "
            f"Report ID: RR-RPT-{sid}  |  Generated: {datetime.now().strftime('%d %b %Y, %H:%M')}",
            sub_style,
        )
    )

    # Patient & Screening Metadata Table
    patient = screening_data.get("patient") or {}
    img_info = screening_data.get("image") or {}
    pred = screening_data.get("prediction") or {}
    unc = screening_data.get("uncertainty") or {}

    seg = screening_data.get("segmentation") or (
        unc.get("lesion_segmentation") if isinstance(unc, dict) else None
    ) or {}
    ctx = screening_data.get("clinical_context") or (
        unc.get("clinical_context") if isinstance(unc, dict) else None
    ) or {}
    review = screening_data.get("doctor_review") or (
        unc.get("doctor_review") if isinstance(unc, dict) else None
    )

    eye_txt = EYE_LABELS.get(ctx.get("eye_side", "Unspecified"), ctx.get("eye_side", "Unspecified"))
    device_txt = ctx.get("capture_device") or "Standard Fundus Camera"

    risk_parts = []
    if ctx.get("diabetes_duration_years") is not None:
        risk_parts.append(f"DM: {ctx['diabetes_duration_years']} yrs")
    if ctx.get("hba1c") is not None:
        risk_parts.append(f"HbA1c: {ctx['hba1c']}%")
    if ctx.get("hypertension"):
        risk_parts.append("Hypertension: Yes")
    risk_txt = " | ".join(risk_parts) if risk_parts else "Not recorded"

    meta_rows = [
        ["Patient Name", patient.get("full_name", "—"), "Patient ID", patient.get("patient_identifier", "—")],
        ["Age / Sex", f"{patient.get('age', '—')} / {patient.get('sex', '—')}", "Eye Laterality", eye_txt],
        ["Image Quality", img_info.get("quality_status", "—"), "Capture Device", device_txt],
        ["Risk Profile", risk_txt, "Model Version", screening_data.get("model_version", "—")],
    ]
    meta_table = Table(meta_rows, colWidths=[1.15 * inch, 2.5 * inch, 1.15 * inch, 2.55 * inch])
    meta_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (0, -1), SAND),
            ("BACKGROUND", (2, 0), (2, -1), SAND),
            ("TEXTCOLOR", (0, 0), (-1, -1), INK),
            ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
            ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8.1),
            ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
            ("PADDING", (0, 0), (-1, -1), 4),
        ])
    )
    story.append(meta_table)
    story.append(Spacer(1, 4))

    # 1. AI Screening & Clinical Verification Summary
    story.append(Paragraph("1. AI Screening, Uncertainty & Clinical Verification", sec_style))

    if isinstance(review, dict) and review.get("status") == "Confirmed":
        dt_str = _format_iso_date(review.get("reviewed_at"))
        reviewer = escape(str(review.get("reviewed_by", "Ophthalmologist")))
        review_para = Paragraph(
            f'<b>Confirmed AI Grade</b> (Grade {review.get("final_grade")} — {escape(str(review.get("final_label", "")))}) '
            f'• Signed off by {reviewer}{f" on {dt_str}" if dt_str else ""}',
            body_style,
        )
    elif isinstance(review, dict) and review.get("status") == "Overridden":
        dt_str = _format_iso_date(review.get("reviewed_at"))
        reviewer = escape(str(review.get("reviewed_by", "Ophthalmologist")))
        reason = escape(str(review.get("override_reason", "")))
        review_para = Paragraph(
            f'<b>Overridden to Grade {review.get("final_grade")} — {escape(str(review.get("final_label", "")))} '
            f'({escape(str(review.get("final_referable_status", "")))})</b> • By {reviewer}'
            f'{f" on {dt_str}" if dt_str else ""}<br/><i>Justification:</i> {reason}',
            body_style,
        )
    else:
        review_para = Paragraph("Pending Ophthalmologist Verification", body_style)

    findings_rows = [
        ["Metric", "Result"],
        ["AI Predicted DR Severity", f"Grade {pred.get('predicted_grade', '—')} — {pred.get('predicted_label', '—')}"],
        ["Referable DR Status", f"{pred.get('referable_status', '—')} (ICDR Grades 2–4 Referable)"],
        ["Top-Class Probability", f"{round((pred.get('confidence', 0)) * 100, 1)}%"],
        [
            "MC-Dropout Uncertainty",
            f"{unc.get('uncertainty_category', 'N/A')} (Score: {unc.get('uncertainty_score', '—')}, {unc.get('num_passes', '—')} passes)",
        ],
        ["Ophthalmologist Sign-Off", review_para],
    ]
    findings_table = Table(findings_rows, colWidths=[2.1 * inch, 5.25 * inch])
    findings_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), CYPRUS),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8.2),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
            ("PADDING", (0, 0), (-1, -1), 4),
        ])
    )
    story.append(findings_table)
    story.append(Spacer(1, 4))

    # 2. Retinal, XAI & U-Net Lesion Visualizations (4-up layout)
    visual_paths = dict(screening_data.get("visual_paths") or {})
    if not visual_paths.get("lesions") and isinstance(seg, dict):
        visual_paths["lesions"] = seg.get("overlay_path")

    vis_items = []
    for key, label in [
        ("original", "Preprocessed Fundus"),
        ("gradcam", "Grad-CAM Overlay"),
        ("scorecam", "Score-CAM Overlay"),
        ("lesions", "U-Net Lesion Mask"),
    ]:
        p = visual_paths.get(key)
        if p and os.path.exists(p):
            vis_items.append((p, label))

    if vis_items:
        story.append(Paragraph("2. Retinal, Explainable AI (XAI) & Lesion Segmentation Visuals", sec_style))
        n = len(vis_items)
        col_w = 7.35 / n
        img_sz = min(1.58, col_w - 0.12)
        img_cells = [RLImage(p, width=img_sz * inch, height=img_sz * inch) for p, _ in vis_items]
        label_cells = [Paragraph(f"<b>{label}</b>", caption_style) for _, label in vis_items]

        vis_table = Table([img_cells, label_cells], colWidths=[col_w * inch] * n)
        vis_table.setStyle(
            TableStyle([
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("PADDING", (0, 0), (-1, -1), 2.5),
            ])
        )
        story.append(vis_table)
        story.append(Spacer(1, 4))

    # 3. Quantitative U-Net Lesion Breakdown (IDRiD)
    lesions = seg.get("lesions") if isinstance(seg, dict) else None
    section_num = 3
    if lesions:
        story.append(Paragraph(f"{section_num}. Pixel-Level Lesion Segmentation Breakdown (IDRiD U-Net)", sec_style))
        lesion_rows = [["Lesion Type", "Status", "Retinal Area (%)", "Pixels (512×512)", "Threshold"]]
        for code, default_label, hex_color in LESION_META:
            item = lesions.get(code)
            if not item:
                continue
            status_txt = "Detected" if item.get("detected") else "Not Detected"
            lesion_label = Paragraph(
                f'<font color="{hex_color}"><b>●</b></font>  {item.get("label", default_label)} ({code})',
                body_style,
            )
            lesion_rows.append([
                lesion_label,
                status_txt,
                f"{item.get('area_pct', 0)}%",
                str(item.get("pixel_count", "—")),
                str(item.get("threshold", "—")),
            ])

        lesion_table = Table(
            lesion_rows,
            colWidths=[2.45 * inch, 1.25 * inch, 1.35 * inch, 1.35 * inch, 0.95 * inch],
        )
        lesion_table.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), CYPRUS),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.1),
                ("ALIGN", (1, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SAND]),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                ("PADDING", (0, 0), (-1, -1), 3.5),
            ])
        )
        story.append(lesion_table)
        story.append(Spacer(1, 4))
        section_num += 1

    # Clinical Notes
    raw_notes = screening_data.get("clinical_notes") or "No ophthalmologist notes recorded."
    safe_notes = escape(raw_notes).replace("\n", "<br/>")
    story.append(Paragraph(f"{section_num}. Ophthalmologist Notes", sec_style))
    story.append(Paragraph(safe_notes, body_style))
    story.append(Spacer(1, 7))

    # Medical Disclaimer
    disclaimer_text = (
        "<b>MEDICAL DISCLAIMER:</b> RetinaRakshak AI is a research and clinical decision-support "
        "tool. AI predictions, lesion masks, heatmaps, and uncertainty scores do NOT constitute a "
        "definitive medical diagnosis and must be interpreted by a qualified eye-care professional. "
        "Referable, high-uncertainty, or poor-quality cases require manual ophthalmological examination."
    )
    disc_table = Table([[Paragraph(disclaimer_text, body_style)]], colWidths=[7.35 * inch])
    disc_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FFFBEB")),
            ("BOX", (0, 0), (-1, -1), 0.75, colors.HexColor("#F59E0B")),
            ("PADDING", (0, 0), (-1, -1), 5.5),
        ])
    )
    story.append(disc_table)

    doc.build(story)
    return out_path