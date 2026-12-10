import json
import os
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.image import RetinalImage
from app.models.patient import Patient
from app.models.screening import ScreeningRecord, DRPredictionResult
from app.models.user import User
from app.security.auth import require_roles
from app.services.pdf_report import generate_screening_pdf
from ai_engine.inference import run_dr_classification, generate_lazy_scorecam

router = APIRouter(prefix="/api/screenings", tags=["Screenings"])

ICDR_LABELS = {
    0: "No DR",
    1: "Mild NPDR",
    2: "Moderate NPDR",
    3: "Severe NPDR",
    4: "Proliferative DR",
}


class ScreeningCreate(BaseModel):
    image_id: int
    eye_side: Optional[str] = "Unspecified"  # "OD" (Right), "OS" (Left), "Unspecified"
    capture_device: Optional[str] = "Standard Fundus Camera"
    diabetes_duration_years: Optional[float] = None
    hba1c: Optional[float] = None
    hypertension: Optional[bool] = False


class NotesUpdate(BaseModel):
    clinical_notes: str


class DoctorReviewUpdate(BaseModel):
    decision: str  # "Confirmed" or "Overridden"
    final_grade: int = Field(..., ge=0, le=4)
    override_reason: Optional[str] = ""


def _parse_unc_json(pred: Optional[DRPredictionResult]) -> dict:
    if not pred or not pred.uncertainty_json:
        return {}
    try:
        data = json.loads(pred.uncertainty_json)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _ensure_scorecam(
    screening: ScreeningRecord,
    img: Optional[RetinalImage],
    pred: Optional[DRPredictionResult],
    db: Session,
) -> Optional[str]:
    """Returns cached Score-CAM path or generates and persists it on demand."""
    if not pred:
        return None
    if pred.scorecam_path and os.path.exists(pred.scorecam_path):
        return pred.scorecam_path
    if not img:
        return None

    img_path = img.processed_path or img.file_path
    if not img_path or not os.path.exists(img_path):
        return None

    path = generate_lazy_scorecam(img_path, pred.predicted_grade, f"sc_{screening.id}")
    pred.scorecam_path = path
    db.commit()
    return path


@router.get("")
def list_screenings(
    search: Optional[str] = Query(None),
    referable: Optional[str] = Query(None),
    grade: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician", "researcher")),
):
    records = db.query(ScreeningRecord).order_by(ScreeningRecord.created_at.desc()).all()
    results = []
    for rec in records:
        patient = db.query(Patient).filter(Patient.id == rec.patient_id).first()
        img = db.query(RetinalImage).filter(RetinalImage.id == rec.image_id).first()
        pred = db.query(DRPredictionResult).filter(DRPredictionResult.screening_id == rec.id).first()
        unc_data = _parse_unc_json(pred)
        clinical_ctx = unc_data.get("clinical_context") or {}
        doctor_review = unc_data.get("doctor_review") or None

        if search:
            q = search.lower()
            p_name = (patient.full_name or "").lower() if patient else ""
            p_id = (patient.patient_identifier or "").lower() if patient else ""
            if q not in p_name and q not in p_id and q not in str(rec.id):
                continue
        if referable and pred and pred.referable_status != referable:
            continue
        if grade is not None and pred and pred.predicted_grade != grade:
            continue

        results.append({
            "screening_id": rec.id,
            "created_at": rec.created_at,
            "processing_status": rec.processing_status,
            "patient_identifier": patient.patient_identifier if patient else "—",
            "patient_name": patient.full_name if patient else "—",
            "eye_side": clinical_ctx.get("eye_side", "—"),
            "quality_status": img.quality_status if img else "—",
            "predicted_grade": pred.predicted_grade if pred else None,
            "predicted_label": pred.predicted_label if pred else "—",
            "referable_status": pred.referable_status if pred else "—",
            "review_status": doctor_review.get("status") if doctor_review else "Pending",
            "final_grade": doctor_review.get("final_grade") if doctor_review else (pred.predicted_grade if pred else None),
        })
    return results


@router.post("", status_code=status.HTTP_201_CREATED)
def create_and_run_screening(
    payload: ScreeningCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician")),
):
    img = db.query(RetinalImage).filter(RetinalImage.id == payload.image_id).first()
    if not img:
        raise HTTPException(status_code=404, detail="Uploaded image not found.")
    if img.quality_status == "Unacceptable":
        raise HTTPException(
            status_code=400,
            detail="Image failed quality checks. Please upload a clearer fundus image.",
        )

    ai_out = run_dr_classification(img.processed_path or img.file_path)

    eye_side = payload.eye_side if payload.eye_side in {"OD", "OS", "Unspecified"} else "Unspecified"
    ai_out["uncertainty"]["clinical_context"] = {
        "eye_side": eye_side,
        "capture_device": (payload.capture_device or "Standard Fundus Camera").strip(),
        "diabetes_duration_years": payload.diabetes_duration_years,
        "hba1c": payload.hba1c,
        "hypertension": bool(payload.hypertension),
    }

    screening = ScreeningRecord(
        patient_id=img.patient_id,
        image_id=img.id,
        created_by=current_user.id,
        processing_status="Completed",
        model_version=ai_out["model_version"],
    )
    db.add(screening)
    db.commit()
    db.refresh(screening)

    pred = DRPredictionResult(
        screening_id=screening.id,
        predicted_grade=ai_out["predicted_grade"],
        predicted_label=ai_out["predicted_label"],
        class_probabilities_json=json.dumps(ai_out["class_probabilities"]),
        referable_status=ai_out["referable_status"],
        confidence=ai_out["confidence"],
        weights_loaded=ai_out["weights_loaded"],
        processing_time_ms=ai_out["processing_time_ms"],
        gradcam_path=ai_out["explainability"]["gradcam_path"],
        scorecam_path=ai_out["explainability"]["scorecam_path"],
        uncertainty_json=json.dumps(ai_out["uncertainty"]),
    )
    db.add(pred)
    db.commit()

    return {"screening_id": screening.id, "status": screening.processing_status}


@router.get("/{screening_id}")
def get_screening_results(
    screening_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician", "researcher")),
):
    screening = db.query(ScreeningRecord).filter(ScreeningRecord.id == screening_id).first()
    if not screening:
        raise HTTPException(status_code=404, detail="Screening record not found.")

    patient = db.query(Patient).filter(Patient.id == screening.patient_id).first()
    img = db.query(RetinalImage).filter(RetinalImage.id == screening.image_id).first()
    pred = db.query(DRPredictionResult).filter(DRPredictionResult.screening_id == screening.id).first()

    unc_data = _parse_unc_json(pred)
    seg_data = unc_data.get("lesion_segmentation")
    clinical_ctx = unc_data.get("clinical_context")
    doctor_review = unc_data.get("doctor_review")

    return {
        "screening_id": screening.id,
        "created_at": screening.created_at,
        "processing_status": screening.processing_status,
        "model_version": screening.model_version,
        "clinical_notes": screening.clinical_notes or "",
        "clinical_context": clinical_ctx,
        "doctor_review": doctor_review,
        "patient": {
            "id": patient.id,
            "patient_identifier": patient.patient_identifier,
            "full_name": patient.full_name,
            "age": patient.age,
            "sex": patient.sex,
        } if patient else None,
        "image": {
            "id": img.id,
            "original_filename": img.original_filename,
            "quality_status": img.quality_status,
            "dimensions": f"{img.image_width} × {img.image_height}",
        } if img else None,
        "prediction": {
            "predicted_grade": pred.predicted_grade,
            "predicted_label": pred.predicted_label,
            "class_probabilities": json.loads(pred.class_probabilities_json),
            "referable_status": pred.referable_status,
            "confidence": pred.confidence,
            "weights_loaded": pred.weights_loaded,
            "processing_time_ms": pred.processing_time_ms,
        } if pred else None,
        "uncertainty": unc_data or None,
        "segmentation": seg_data,
        "explainability": {
            "has_gradcam": bool(pred and pred.gradcam_path and os.path.exists(pred.gradcam_path)),
            "has_scorecam": bool(pred),
        },
    }


@router.get("/{screening_id}/report/pdf")
def download_screening_pdf(
    screening_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician", "researcher")),
):
    screening = db.query(ScreeningRecord).filter(ScreeningRecord.id == screening_id).first()
    if not screening:
        raise HTTPException(status_code=404, detail="Screening not found.")

    patient = db.query(Patient).filter(Patient.id == screening.patient_id).first()
    img = db.query(RetinalImage).filter(RetinalImage.id == screening.image_id).first()
    pred = db.query(DRPredictionResult).filter(DRPredictionResult.screening_id == screening.id).first()

    scorecam_path = _ensure_scorecam(screening, img, pred, db)
    unc_data = _parse_unc_json(pred)
    seg_data = unc_data.get("lesion_segmentation") or {}
    clinical_ctx = unc_data.get("clinical_context") or {}
    doctor_review = unc_data.get("doctor_review") or None

    pdf_data = {
        "screening_id": screening.id,
        "model_version": screening.model_version,
        "clinical_notes": screening.clinical_notes or "",
        "clinical_context": clinical_ctx,
        "doctor_review": doctor_review,
        "patient": {
            "patient_identifier": patient.patient_identifier,
            "full_name": patient.full_name,
            "age": patient.age,
            "sex": patient.sex,
        } if patient else {},
        "image": {"quality_status": img.quality_status} if img else {},
        "prediction": {
            "predicted_grade": pred.predicted_grade,
            "predicted_label": pred.predicted_label,
            "referable_status": pred.referable_status,
            "confidence": pred.confidence,
        } if pred else {},
        "uncertainty": unc_data,
        "segmentation": seg_data,
        "visual_paths": {
            "original": img.processed_path or img.file_path if img else None,
            "gradcam": pred.gradcam_path if pred else None,
            "scorecam": scorecam_path,
            "lesions": seg_data.get("overlay_path") if isinstance(seg_data, dict) else None,
        },
    }

    pdf_path = generate_screening_pdf(pdf_data)
    return FileResponse(
        pdf_path,
        media_type="application/pdf",
        filename=f"RetinaRakshak_Screening_{screening.id}.pdf",
    )


@router.get("/{screening_id}/visual/{kind}")
def get_screening_visual(
    screening_id: int,
    kind: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician", "researcher")),
):
    screening = db.query(ScreeningRecord).filter(ScreeningRecord.id == screening_id).first()
    if not screening:
        raise HTTPException(status_code=404, detail="Screening not found.")

    img = db.query(RetinalImage).filter(RetinalImage.id == screening.image_id).first()

    if kind == "original":
        path = img.processed_path or img.file_path if img else None
    else:
        pred = db.query(DRPredictionResult).filter(DRPredictionResult.screening_id == screening.id).first()
        if kind == "gradcam":
            path = pred.gradcam_path if pred else None
        elif kind == "scorecam":
            path = _ensure_scorecam(screening, img, pred, db)
        elif kind == "lesions":
            unc_data = _parse_unc_json(pred)
            path = unc_data.get("lesion_segmentation", {}).get("overlay_path")
        else:
            raise HTTPException(status_code=400, detail="Invalid visual kind.")

    if not path or not os.path.exists(path):
        raise HTTPException(status_code=404, detail="Visualization not found.")
    return FileResponse(path)


@router.put("/{screening_id}/notes")
def save_clinical_notes(
    screening_id: int,
    payload: NotesUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("doctor")),
):
    screening = db.query(ScreeningRecord).filter(ScreeningRecord.id == screening_id).first()
    if not screening:
        raise HTTPException(status_code=404, detail="Screening record not found.")
    screening.clinical_notes = payload.clinical_notes
    db.commit()
    return {"message": "Clinical notes saved."}


@router.put("/{screening_id}/review")
def submit_doctor_review(
    screening_id: int,
    payload: DoctorReviewUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("doctor")),
):
    screening = db.query(ScreeningRecord).filter(ScreeningRecord.id == screening_id).first()
    if not screening:
        raise HTTPException(status_code=404, detail="Screening record not found.")

    pred = db.query(DRPredictionResult).filter(DRPredictionResult.screening_id == screening.id).first()
    if not pred:
        raise HTTPException(status_code=404, detail="Prediction result not found.")

    decision = payload.decision.strip()
    if decision not in {"Confirmed", "Overridden"}:
        raise HTTPException(status_code=400, detail="Decision must be 'Confirmed' or 'Overridden'.")

    reason = (payload.override_reason or "").strip()
    if decision == "Confirmed":
        final_grade = int(pred.predicted_grade)
        reason = ""
    else:
        final_grade = int(payload.final_grade)
        if final_grade == int(pred.predicted_grade):
            raise HTTPException(
                status_code=400,
                detail="Override grade must differ from the AI predicted grade, or choose 'Confirm AI Grade'.",
            )
        if not reason:
            raise HTTPException(
                status_code=400,
                detail="Please provide a brief clinical justification when overriding the AI grade.",
            )

    reviewer_name = (
        getattr(current_user, "full_name", None)
        or getattr(current_user, "email", None)
        or f"Doctor #{current_user.id}"
    )

    review_record = {
        "status": decision,
        "ai_grade": int(pred.predicted_grade),
        "ai_label": pred.predicted_label,
        "final_grade": final_grade,
        "final_label": ICDR_LABELS[final_grade],
        "final_referable_status": "Referable" if final_grade >= 2 else "Non-Referable",
        "override_reason": reason,
        "reviewed_by": reviewer_name,
        "reviewed_at": datetime.now(timezone.utc).isoformat(),
    }

    unc_data = _parse_unc_json(pred)
    unc_data["doctor_review"] = review_record
    pred.uncertainty_json = json.dumps(unc_data)
    db.commit()

    return {"message": "Ophthalmologist review recorded.", "doctor_review": review_record}