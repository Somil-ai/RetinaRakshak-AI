import os
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.user import User
from app.models.patient import Patient
from app.models.screening import ScreeningRecord
from app.security.auth import require_roles
from ai_engine.inference import WEIGHTS_PATH, MODEL_VERSION

router = APIRouter(prefix="/api/admin", tags=["Admin"])


def _folder_size_mb(path: str) -> float:
    if not os.path.exists(path):
        return 0.0
    total = 0
    for root, _, files in os.walk(path):
        for f in files:
            fp = os.path.join(root, f)
            if os.path.isfile(fp):
                total += os.path.getsize(fp)
    return round(total / (1024 * 1024), 2)


@router.get("/users")
def list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [
        {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "role": u.role,
            "is_active": u.is_active,
            "created_at": u.created_at,
        }
        for u in users
    ]


@router.patch("/users/{user_id}/toggle")
def toggle_user_status(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own admin account.")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    user.is_active = not user.is_active
    db.commit()
    return {"id": user.id, "is_active": user.is_active}


@router.get("/system-health")
def system_health(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    weights_ready = os.path.exists(WEIGHTS_PATH)
    return {
        "api_status": "Healthy",
        "database_status": "Connected (SQLite)",
        "counts": {
            "users": db.query(User).count(),
            "patients": db.query(Patient).count(),
            "screenings": db.query(ScreeningRecord).count(),
        },
        "storage_mb": {
            "uploads": _folder_size_mb("uploads"),
            "processed_and_xai": _folder_size_mb("storage"),
            "reports": _folder_size_mb("generated_reports"),
        },
        "ai_model": {
            "version": MODEL_VERSION,
            "weights_path": WEIGHTS_PATH,
            "weights_loaded": weights_ready,
            "status": "Active (Trained Weights)" if weights_ready else "Architecture Verification Mode (Untrained)",
        },
    }