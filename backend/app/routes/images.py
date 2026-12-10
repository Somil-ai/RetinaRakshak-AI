import json
import os
import uuid
import cv2
import numpy as np
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.image import RetinalImage
from app.models.patient import Patient
from app.models.user import User
from app.security.auth import require_roles
from ai_engine.quality_assessment.iqa import assess_image_quality
from ai_engine.preprocessing.preprocess import preprocess_fundus_image

router = APIRouter(prefix="/api/images", tags=["Retinal Images"])

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024  # 15 MB
UPLOAD_DIR = os.path.abspath("uploads")
PROCESSED_DIR = os.path.abspath(os.path.join("storage", "processed"))
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(PROCESSED_DIR, exist_ok=True)


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_retinal_image(
    patient_id: int = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician")),
):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Selected patient not found.")

    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file format. Please upload JPG, JPEG, or PNG.",
        )

    contents = await file.read()
    if len(contents) == 0 or len(contents) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=400,
            detail="Invalid file size. File must be non-empty and under 15 MB.",
        )

    np_arr = np.frombuffer(contents, np.uint8)
    img_bgr = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    if img_bgr is None:
        raise HTTPException(
            status_code=400,
            detail="Corrupted or unreadable image file.",
        )

    height, width = img_bgr.shape[:2]
    if width < 128 or height < 128:
        raise HTTPException(
            status_code=400,
            detail="Image resolution is too small (minimum 128x128 required).",
        )

    # Save original image safely with UUID filename
    unique_name = f"{uuid.uuid4().hex}{ext}"
    raw_path = os.path.join(UPLOAD_DIR, unique_name)
    with open(raw_path, "wb") as f:
        f.write(contents)

    # Run Image Quality Assessment
    iqa = assess_image_quality(img_bgr)

    # Generate & save 512x512 CLAHE-preprocessed image
    processed_img = preprocess_fundus_image(img_bgr, size=512)
    processed_path = os.path.join(PROCESSED_DIR, f"proc_{unique_name}")
    cv2.imwrite(processed_path, processed_img)

    record = RetinalImage(
        patient_id=patient.id,
        uploaded_by=current_user.id,
        original_filename=file.filename,
        file_path=raw_path,
        processed_path=processed_path,
        file_format=ext.lstrip("."),
        image_width=width,
        image_height=height,
        file_size=len(contents),
        quality_status=iqa["quality_status"],
        blur_score=iqa["blur_score"],
        brightness=iqa["brightness"],
        contrast=iqa["contrast"],
        warnings_json=json.dumps(iqa["warnings"]),
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return {
        "image_id": record.id,
        "patient_id": patient.id,
        "patient_identifier": patient.patient_identifier,
        "original_filename": record.original_filename,
        "dimensions": f"{width} × {height}",
        "file_size_kb": round(len(contents) / 1024, 1),
        "iqa": iqa,
    }


@router.get("/{image_id}/file")
def get_image_file(
    image_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor", "technician", "researcher")),
):
    record = db.query(RetinalImage).filter(RetinalImage.id == image_id).first()
    if not record or not os.path.exists(record.file_path):
        raise HTTPException(status_code=404, detail="Image not found.")
    return FileResponse(record.file_path)