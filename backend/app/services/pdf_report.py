import os
from datetime import datetime
from reportlab.lib import colors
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
INK = colors.HexColor("#0F1F1E")
MUTED = colors.HexColor("#5A6B69")


def generate_screening_pdf(screening_data: dict) -> str:
    sid = screening_data["screening_id"]
    out_path = os.path.join(REPORTS_DIR, f"RetinaRakshak_Report_{sid}.pdf")

    doc = SimpleDocTemplate(
        out_path,
        pagesize=A4,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "RRTitle", parent=styles["Heading1"], textColor=CYPRUS, fontSize=18, spaceAfter=4
    )
    sub_style = ParagraphStyle(
        "RRSub", parent=styles["Normal"], textColor=MUTED, fontSize=9, spaceAfter=12
    )
    sec_style = ParagraphStyle(
        "RRSec", parent=styles["Heading2"], textColor=CYPRUS, fontSize=12, spaceBefore=10, spaceAfter=6
    )
    body_style = ParagraphStyle(
        "RRBody", parent=styles["Normal"], textColor=INK, fontSize=9.5, leading=13
    )

    story = []

    # Header
    story.append(Paragraph("RetinaRakshak AI", title_style))
    story.append(
        Paragraph(
            f"AI-Powered Diabetic Retinopathy Screening Report  |  Report ID: RR-RPT-{sid}  |  Generated: {datetime.now().strftime('%d %b %Y, %H:%M')}",
            sub_style,
        )
    )

    # Patient & Screening Metadata Table
    patient = screening_data.get("patient") or {}
    img_info = screening_data.get("image") or {}
    pred = screening_data.get("prediction") or {}
    unc = screening_data.get("uncertainty") or {}

    meta_rows = [
        ["Patient Name", patient.get("full_name", "—"), "Patient ID", patient.get("patient_identifier", "—")],
        ["Age / Sex", f"{patient.get('age', '—')} / {patient.get('sex', '—')}", "Screening ID", f"#{sid}"],
        ["Image Quality", img_info.get("quality_status", "—"), "Model Version", screening_data.get("model_version", "—")],
    ]
    meta_table = Table(meta_rows, colWidths=[1.2 * inch, 2.3 * inch, 1.2 * inch, 2.5 * inch])
    meta_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (0, -1), SAND),
            ("BACKGROUND", (2, 0), (2, -1), SAND),
            ("TEXTCOLOR", (0, 0), (-1, -1), INK),
            ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
            ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D6D0C4")),
            ("PADDING", (0, 0), (-1, -1), 6),
        ])
    )
    story.append(meta_table)
    story.append(Spacer(1, 10))

    # AI Screening Findings
    story.append(Paragraph("1. AI Screening & Uncertainty Summary", sec_style))
    findings_rows = [
        ["Metric", "Result"],
        ["Predicted DR Severity", f"Grade {pred.get('predicted_grade', '—')} — {pred.get('predicted_label', '—')}"],
        ["Referable DR Status", f"{pred.get('referable_status', '—')} (ICDR Grades 2–4 Referable)"],
        ["Top-Class Probability", f"{round((pred.get('confidence', 0)) * 100, 1)}%"],
        ["MC-Dropout Uncertainty", f"{unc.get('uncertainty_category', 'N/A')} (Score: {unc.get('uncertainty_score', '—')}, {unc.get('num_passes', '—')} passes)"],
    ]
    findings_table = Table(findings_rows, colWidths=[2.2 * inch, 5.0 * inch])
    findings_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), CYPRUS),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D6D0C4")),
            ("PADDING", (0, 0), (-1, -1), 6),
        ])
    )
    story.append(findings_table)
    story.append(Spacer(1, 10))

    # Visuals (Original + Grad-CAM + Score-CAM)
    visual_paths = screening_data.get("visual_paths") or {}
    img_cells = []
    label_cells = []
    for key, label in [
        ("original", "Preprocessed Fundus"),
        ("gradcam", "Grad-CAM Overlay"),
        ("scorecam", "Score-CAM Overlay"),
    ]:
        p = visual_paths.get(key)
        if p and os.path.exists(p):
            img_cells.append(RLImage(p, width=2.1 * inch, height=2.1 * inch))
            label_cells.append(Paragraph(f"<b>{label}</b>", body_style))

    if img_cells:
        story.append(Paragraph("2. Retinal & Explainable AI (XAI) Visualizations", sec_style))
        vis_table = Table([img_cells, label_cells], colWidths=[2.4 * inch] * len(img_cells))
        vis_table.setStyle(
            TableStyle([
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("PADDING", (0, 0), (-1, -1), 4),
            ])
        )
        story.append(vis_table)
        story.append(Spacer(1, 10))

    # Clinical Notes
    notes = screening_data.get("clinical_notes") or "No ophthalmologist notes recorded."
    story.append(Paragraph("3. Ophthalmologist Notes", sec_style))
    story.append(Paragraph(notes, body_style))
    story.append(Spacer(1, 14))

    # Medical Disclaimer
    disclaimer_text = (
        "<b>MEDICAL DISCLAIMER:</b> RetinaRakshak AI is a research and clinical decision-support "
        "tool. AI predictions, heatmaps, and uncertainty scores do NOT constitute a definitive medical "
        "diagnosis and must be interpreted by a qualified eye-care professional. High-uncertainty or "
        "poor-quality images require manual ophthalmological examination."
    )
    disc_table = Table([[Paragraph(disclaimer_text, body_style)]], colWidths=[7.2 * inch])
    disc_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FFFBEB")),
            ("BOX", (0, 0), (-1, -1), 0.75, colors.HexColor("#F59E0B")),
            ("PADDING", (0, 0), (-1, -1), 8),
        ])
    )
    story.append(disc_table)

    doc.build(story)
    return out_path