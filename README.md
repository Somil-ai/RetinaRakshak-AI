# RetinaRakshak AI

**AI-Powered Diabetic Retinopathy Screening System** — a full-stack, explainable, and uncertainty-aware clinical decision-support web application built with **React + Tailwind CSS**, **FastAPI + SQLAlchemy**, and **PyTorch**.

## Core Capabilities
- **Automated Image Quality Assessment (IQA):** OpenCV-based blur (Laplacian variance), brightness, contrast, and retinal FOV checks with CLAHE preprocessing.
- **5-Stage ICDR DR Grading:** PyTorch `EfficientNet-B3` trained on APTOS 2019 (Grades 0–4) with automated Referable DR triage (Grades 2–4 flagged).
- **Explainable AI (XAI):** Side-by-side **Grad-CAM** and **Score-CAM** attention overlays.
- **Uncertainty Estimation:** **Monte-Carlo Dropout** (8 stochastic passes) computing normalized predictive entropy to flag high-uncertainty cases.
- **Clinical Workflow & Reports:** JWT Role-Based Access Control (Admin, Doctor, Technician, Researcher), Patient Management, Screening History, and inline **ReportLab PDF** report generation.

## Local Setup

### 1. Backend (FastAPI + PyTorch)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install fastapi uvicorn pydantic-settings sqlalchemy pyjwt bcrypt email-validator python-multipart opencv-python-headless pillow numpy reportlab
pip install torch torchvision --index-url [https://download.pytorch.org/whl/cpu](https://download.pytorch.org/whl/cpu)
uvicorn app.main:app --reload --port 8000