import json
import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.image import RetinalImage
from app.models.patient import Patient
from app.models.screening import ScreeningRecord, DRPredictionResult
from app.models.user import User
from app.schemas.patient import PatientCreate, PatientResponse
from app.security.auth import require_roles

router = APIRouter(prefix="/api/patients", tags=["Patients"])


def _parse_unc(pred: Optional[DRPredictionResult]) -> dict:
    if not pred or not pred.uncertainty_json:
        return {}
    try:
        data = json.loads(pred.uncertainty_json)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


@router.post("", response_model=PatientResponse, status_code=status.HTTP_201_CREATED)
def create_patient(
    payload: PatientCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician")),
):
    patient_id_code = f"RR-{uuid.uuid4().hex[:6].upper()}"
    patient = Patient(
        patient_identifier=patient_id_code,
        full_name=payload.full_name,
        age=payload.age,
        sex=payload.sex,
        contact_info=payload.contact_info,
        notes=payload.notes,
        created_by=current_user.id,
    )
    db.add(patient)
    db.commit()
    db.refresh(patient)
    return patient


@router.get("", response_model=List[PatientResponse])
def list_patients(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician", "researcher")),
):
    query = db.query(Patient).order_by(Patient.created_at.desc())
    if search:
        like = f"%{search}%"
        query = query.filter(
            (Patient.full_name.ilike(like)) | (Patient.patient_identifier.ilike(like))
        )
    return query.all()


@router.get("/{patient_id}", response_model=PatientResponse)
def get_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician", "researcher")),
):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    return patient


@router.get("/{patient_id}/progression")
def get_patient_progression(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician", "researcher")),
):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    records = (
        db.query(ScreeningRecord)
        .filter(ScreeningRecord.patient_id == patient.id)
        .order_by(ScreeningRecord.created_at.asc())
        .all()
    )

    visits = []
    for rec in records:
        pred = (
            db.query(DRPredictionResult)
            .filter(DRPredictionResult.screening_id == rec.id)
            .first()
        )
        img = db.query(RetinalImage).filter(RetinalImage.id == rec.image_id).first()
        unc = _parse_unc(pred)

        ctx = unc.get("clinical_context") or {}
        review = unc.get("doctor_review") or None
        seg = unc.get("lesion_segmentation") or None
        lesions_map = seg.get("lesions") if isinstance(seg, dict) else None

        ai_grade = pred.predicted_grade if pred else None
        ai_label = pred.predicted_label if pred else "—"
        effective_grade = review["final_grade"] if isinstance(review, dict) else ai_grade
        effective_label = review["final_label"] if isinstance(review, dict) else ai_label
        effective_referable = (
            review["final_referable_status"]
            if isinstance(review, dict)
            else (pred.referable_status if pred else "—")
        )

        lesion_breakdown = None
        total_lesion_pct = None
        if isinstance(lesions_map, dict):
            lesion_breakdown = {
                code: round(float((lesions_map.get(code) or {}).get("area_pct", 0.0)), 3)
                for code in ("MA", "HE", "EX", "SE")
            }
            total_lesion_pct = round(sum(lesion_breakdown.values()), 3)

        visits.append({
            "screening_id": rec.id,
            "created_at": rec.created_at,
            "eye_side": ctx.get("eye_side", "Unspecified"),
            "capture_device": ctx.get("capture_device", "Standard Fundus Camera"),
            "hba1c": ctx.get("hba1c"),
            "quality_status": img.quality_status if img else "—",
            "ai_grade": ai_grade,
            "effective_grade": effective_grade,
            "effective_label": effective_label,
            "referable_status": effective_referable,
            "confidence": pred.confidence if pred else None,
            "uncertainty_category": unc.get("uncertainty_category"),
            "review_status": review.get("status") if isinstance(review, dict) else "Pending",
            "lesion_breakdown": lesion_breakdown,
            "total_lesion_pct": total_lesion_pct,
        })

    graded = [v for v in visits if v["effective_grade"] is not None]
    if len(graded) >= 2:
        delta = graded[-1]["effective_grade"] - graded[0]["effective_grade"]
        trend = "Progressed" if delta > 0 else ("Improved" if delta < 0 else "Stable")
    elif len(graded) == 1:
        delta = 0
        trend = "Baseline"
    else:
        delta = 0
        trend = "No Data"

    return {
        "patient": {
            "id": patient.id,
            "patient_identifier": patient.patient_identifier,
            "full_name": patient.full_name,
            "age": patient.age,
            "sex": patient.sex,
            "contact_info": patient.contact_info,
            "notes": patient.notes,
        },
        "summary": {
            "total_screenings": len(visits),
            "latest_grade": graded[-1]["effective_grade"] if graded else None,
            "latest_label": graded[-1]["effective_label"] if graded else "—",
            "trend": trend,
            "grade_delta": delta,
        },
        "visits": visits,
    }