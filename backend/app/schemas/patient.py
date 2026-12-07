from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class PatientCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    age: Optional[int] = Field(None, ge=0, le=120)
    sex: Optional[str] = Field(None, max_length=20)
    contact_info: Optional[str] = Field(None, max_length=100)
    notes: Optional[str] = None


class PatientResponse(BaseModel):
    id: int
    patient_identifier: str
    full_name: str
    age: Optional[int]
    sex: Optional[str]
    contact_info: Optional[str]
    notes: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}