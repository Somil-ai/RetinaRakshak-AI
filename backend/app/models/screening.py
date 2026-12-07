from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, Text, Boolean, DateTime, ForeignKey
from app.database import Base


class ScreeningRecord(Base):
    __tablename__ = "screening_records"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False)
    image_id = Column(Integer, ForeignKey("retinal_images.id"), nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    processing_status = Column(String(30), default="Completed")
    model_version = Column(String(100), nullable=True)
    clinical_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class DRPredictionResult(Base):
    __tablename__ = "dr_prediction_results"

    id = Column(Integer, primary_key=True, index=True)
    screening_id = Column(Integer, ForeignKey("screening_records.id"), nullable=False)
    predicted_grade = Column(Integer, nullable=False)
    predicted_label = Column(String(50), nullable=False)
    class_probabilities_json = Column(Text, nullable=False)
    referable_status = Column(String(30), nullable=False)
    confidence = Column(Float, nullable=False)
    weights_loaded = Column(Boolean, default=False)
    processing_time_ms = Column(Float, nullable=True)
    gradcam_path = Column(String(500), nullable=True)
    scorecam_path = Column(String(500), nullable=True)
    uncertainty_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))