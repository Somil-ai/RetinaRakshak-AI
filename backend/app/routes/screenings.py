import json
import os
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.image import RetinalImage
from app.models.patient import Patient
from app.models.screening import ScreeningRecord, DRPredictionResult
from app.models.user import User
from app.security.auth import require_roles
from app.services.pdf_report import generate_screening_pdf
from ai_engine.inference import run_dr_classification

router = APIRouter(prefix="/api/screenings", tags=["Screenings"])


class ScreeningCreate(BaseModel):
    image_id: int


class NotesUpdate(BaseModel):
    clinical_notes: str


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
            "quality_status": img.quality_status if img else "—",
            "predicted_grade": pred.predicted_grade if pred else None,
            "predicted_label": pred.predicted_label if pred else "—",
            "referable_status": pred.referable_status if pred else "—",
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

    unc_data = json.loads(pred.uncertainty_json) if (pred and pred.uncertainty_json) else None
    seg_data = unc_data.get("lesion_segmentation") if isinstance(unc_data, dict) else None

    return {
        "screening_id": screening.id,
        "created_at": screening.created_at,
        "processing_status": screening.processing_status,
        "model_version": screening.model_version,
        "clinical_notes": screening.clinical_notes or "",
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
        "uncertainty": unc_data,
        "segmentation": seg_data,
        "explainability": {
            "has_gradcam": bool(pred and pred.gradcam_path and os.path.exists(pred.gradcam_path)),
            "has_scorecam": bool(pred and pred.scorecam_path and os.path.exists(pred.scorecam_path)),
        },
    }


@router.get("/{screening_id}/report/pdf")
def download_screening_pdf(
    screening_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician")),
):
    screening = db.query(ScreeningRecord).filter(ScreeningRecord.id == screening_id).first()
    if not screening:
        raise HTTPException(status_code=404, detail="Screening not found.")

    patient = db.query(Patient).filter(Patient.id == screening.patient_id).first()
    img = db.query(RetinalImage).filter(RetinalImage.id == screening.image_id).first()
    pred = db.query(DRPredictionResult).filter(DRPredictionResult.screening_id == screening.id).first()

    pdf_data = {
        "screening_id": screening.id,
        "model_version": screening.model_version,
        "clinical_notes": screening.clinical_notes or "",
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
        "uncertainty": json.loads(pred.uncertainty_json) if (pred and pred.uncertainty_json) else {},
        "visual_paths": {
            "original": img.processed_path or img.file_path if img else None,
            "gradcam": pred.gradcam_path if pred else None,
            "scorecam": pred.scorecam_path if pred else None,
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

    if kind == "original":
        img = db.query(RetinalImage).filter(RetinalImage.id == screening.image_id).first()
        path = img.processed_path or img.file_path if img else None
    else:
        pred = db.query(DRPredictionResult).filter(DRPredictionResult.screening_id == screening.id).first()
        if kind == "gradcam":
            path = pred.gradcam_path if pred else None
        elif kind == "scorecam":
            path = pred.scorecam_path if pred else None
        elif kind == "lesions":
            unc_data = json.loads(pred.uncertainty_json) if (pred and pred.uncertainty_json) else {}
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
    current_user: User = Depends(require_roles("admin", "doctor")),
):
    screening = db.query(ScreeningRecord).filter(ScreeningRecord.id == screening_id).first()
    if not screening:
        raise HTTPException(status_code=404, detail="Screening record not found.")
    screening.clinical_notes = payload.clinical_notes
    db.commit()
    return {"message": "Clinical notes saved."}