# RetinaRakshak AI

**AI-Powered Diabetic Retinopathy Screening System** — a full-stack, explainable, and uncertainty-aware clinical decision-support web application built with **FastAPI**, **React (Vite + Tailwind CSS)**, and **PyTorch**.

## Core Capabilities

* **Automated Image Quality Assessment (IQA):** OpenCV-based blur (Laplacian variance), brightness, contrast, and retinal FOV checks with CLAHE preprocessing.
* **5-Stage ICDR DR Grading:** PyTorch `EfficientNet-B3` trained on APTOS 2019 (Grades 0–4) with automated Referable DR triage (ICDR Grades 2–4 flagged).
* **Explainable AI (XAI):** Side-by-side **Grad-CAM** and **Score-CAM** attention overlays.
* **Uncertainty Estimation:** **Monte-Carlo Dropout** (8 stochastic forward passes) computing normalized predictive entropy to flag uncertain predictions for ophthalmologist review.
* **Clinical Workflow & PDF Reports:** JWT Role-Based Access Control (Admin, Doctor, Technician, Researcher), Patient Management, Screening History, and live inline **ReportLab PDF** report generation.

## Experimental Benchmarks (APTOS 2019 — Stratified 80/20 Split)

All models were trained and evaluated on the exact same stratified split with identical CLAHE + border-crop preprocessing and class-weighted CrossEntropyLoss.

| Model | Input Size | Params (M) | QWK | Accuracy | Referable Sensitivity | Referable Specificity | GPU Latency (ms/img) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| ResNet-50 | 224×224 | 23.52 | 0.8965 | 80.08% | 87.92% | 95.40% | 64.91 |
| DenseNet-121 | 224×224 | 6.96 | **0.9013** | **81.58%** | 85.57% | **95.86%** | **63.40** |
| **EfficientNet-B3 (Selected)** | **300×300** | **10.70** | 0.8930 | 80.49% | **90.94%** | 94.25% | 65.24 |

**Why EfficientNet-B3?** Despite DenseNet-121 achieving a marginally higher QWK, **EfficientNet-B3** delivered the highest **Referable DR Sensitivity (90.94%)**—+5.37% higher than DenseNet-121—minimizing dangerous false negatives in clinical screening while keeping specificity high (94.25%).

![Model Comparison](benchmarks/model_comparison_chart.png)
![EfficientNet-B3 Confusion Matrix](benchmarks/confusion_matrix_efficientnet_b3.png)

## Project Structure
```text
RetinaRakshak_AI/
├── backend/                # FastAPI app, SQLAlchemy models, PyTorch AI engine, ReportLab PDFs
│   ├── ai_engine/          # IQA, CLAHE preprocessing, EfficientNet-B3, Grad-CAM/Score-CAM, MC-Dropout
│   ├── app/                # Routes, schemas, JWT auth, RBAC, PDF service
│   └── tests/              # Automated pytest API & RBAC test suite
├── frontend/               # React + Vite + Tailwind CSS clinical workspace
└── training/               # PyTorch APTOS 2019 training script (Stratified K-Fold, QWK evaluation)