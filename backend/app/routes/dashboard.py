from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.patient import Patient
from app.models.screening import ScreeningRecord, DRPredictionResult
from app.models.image import RetinalImage
from app.models.user import User
from app.security.auth import get_current_user

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/summary")
def dashboard_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    return {
        "total_patients": db.query(Patient).count(),
        "total_screenings": db.query(ScreeningRecord).count(),
        "screenings_today": db.query(ScreeningRecord)
        .filter(ScreeningRecord.created_at >= today_start)
        .count(),
        "referable_cases": db.query(DRPredictionResult)
        .filter(DRPredictionResult.referable_status == "Referable")
        .count(),
        "non_referable_cases": db.query(DRPredictionResult)
        .filter(DRPredictionResult.referable_status == "Non-Referable")
        .count(),
        "needs_review": db.query(RetinalImage)
        .filter(RetinalImage.quality_status != "Acceptable")
        .count(),
    }