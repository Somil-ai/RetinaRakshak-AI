import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.patient import Patient
from app.models.user import User
from app.schemas.patient import PatientCreate, PatientResponse
from app.security.auth import require_roles

router = APIRouter(prefix="/api/patients", tags=["Patients"])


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
    current_user: User = Depends(require_roles("admin", "doctor", "technician")),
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
    current_user: User = Depends(require_roles("admin", "doctor", "technician")),
):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    return patient