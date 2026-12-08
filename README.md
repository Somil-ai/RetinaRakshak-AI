# RetinaRakshak AI

**AI-Powered Diabetic Retinopathy Screening System** — a full-stack, explainable, and uncertainty-aware clinical decision-support web application built with **FastAPI**, **React (Vite + Tailwind CSS)**, and **PyTorch**.

## Core Capabilities
* **Automated Image Quality Assessment (IQA):** OpenCV-based blur (Laplacian variance), brightness, contrast, and retinal FOV checks with CLAHE preprocessing.
* **5-Stage ICDR DR Grading:** PyTorch `EfficientNet-B3` trained on APTOS 2019 (Grades 0–4) with automated Referable DR triage (ICDR Grades 2–4 flagged).
* **Explainable AI (XAI):** Side-by-side **Grad-CAM** and **Score-CAM** attention overlays.
* **Uncertainty Estimation:** **Monte-Carlo Dropout** (8 stochastic forward passes) computing normalized predictive entropy to flag uncertain predictions for ophthalmologist review.
* **Clinical Workflow & PDF Reports:** JWT Role-Based Access Control (Admin, Doctor, Technician, Researcher), Patient Management, Screening History, and live inline **ReportLab PDF** report generation.

## Project Structure
```text
RetinaRakshak_AI/
├── backend/                # FastAPI app, SQLAlchemy models, PyTorch AI engine, ReportLab PDFs
│   ├── ai_engine/          # IQA, CLAHE preprocessing, EfficientNet-B3, Grad-CAM/Score-CAM, MC-Dropout
│   ├── app/                # Routes, schemas, JWT auth, RBAC, PDF service
│   └── tests/              # Automated pytest API & RBAC test suite
├── frontend/               # React + Vite + Tailwind CSS clinical workspace
└── training/               # PyTorch APTOS 2019 training script (Stratified K-Fold, QWK evaluation)