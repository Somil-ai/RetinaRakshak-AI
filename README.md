# RetinaRakshak AI 

**An End-to-End, Explainable, Uncertainty-Aware Clinical Decision Support System for Automated Diabetic Retinopathy Screening & Pixel-Level Lesion Segmentation**

> **Medical Disclaimer:** RetinaRakshak AI is a clinical screening aid and research decision-support prototype. It does **not** replace comprehensive dilated fundus examination or clinical diagnosis by a licensed ophthalmologist.

## Key Capabilities (`v1.4`)

1. **5-Class ICDR Severity Grading & Referable DR Triage**

   * Trained on **APTOS 2019 Blindness Detection** (`3,662` fundus images) across all 5 International Clinical Diabetic Retinopathy (ICDR) grades:

     * `0`: No DR *(Non-Referable)*

     * `1`: Mild NPDR *(Non-Referable)*

     * `2`: Moderate NPDR *(Referable)*

     * `3`: Severe NPDR *(Referable)*

     * `4`: Proliferative DR *(Referable)*

2. **4-Class Pixel-Level Lesion Segmentation (IDRiD U-Net)**

   * Custom pure-PyTorch `LesionUNet` (`base=32`, 4 output channels) trained on the **Indian Diabetic Retinopathy Image Dataset (IDRiD)** with hybrid `BCEWithLogitsLoss + Soft Dice Loss` (`512 × 512` LAB CLAHE input):

     * **MA** — Microaneurysms *(Red overlay)*

     * **HE** — Haemorrhages *(Orange overlay)*

     * **EX** — Hard Exudates *(Yellow overlay)*

     * **SE** — Soft Exudates / Cotton-Wool Spots *(Cyan overlay)*

   * Automatically computes per-lesion retinal area coverage (`%`) alongside the visual mask overlay.

3. **Dual Explainable AI (XAI) Visualization**

   * Generates real-time **Grad-CAM** and **Score-CAM** overlays side-by-side with the CLAHE-enhanced fundus image and U-Net lesion segmentation mask to verify anatomical alignment between classification attention and physical lesions.

4. **Epistemic Uncertainty Estimation (Monte-Carlo Dropout)**

   * Runs `T = 8` stochastic forward passes at inference time to compute predictive entropy / variation, flagging ambiguous cases (`Manual Review Recommended`) for priority ophthalmologist inspection.

5. **Automated Fundus Image Quality Assessment (IQA) & Preprocessing**

   * Validates resolution, brightness, contrast, and Laplacian sharpness prior to inference; applies circular fundus ROI cropping, border padding, and **LAB-space CLAHE** enhancement.

6. **Role-Based Clinical Workspace & PDF Reporting**

   * JWT-authenticated multi-role workflow (**Admin**, **Doctor**, **Technician**, **Researcher**) with enforced backend + UI guards (e.g., Admin Panel restricted to `admin`; clinical observation editing restricted to `doctor`), patient registry, screening audit history, and downloadable clinical PDF reports.

## Experimental Benchmarks (APTOS 2019 — 5-Fold / Hold-out Validation)

| Model Architecture | Quadratic Weighted Kappa (QWK) | Macro F1-Score | Referable DR AUC-ROC | Status | 
| ----- | ----- | ----- | ----- | ----- | 
| **EfficientNet-B3 (Deployed)** | **0.8842** | **0.7418** | **0.9764** | **Active Production Model** | 
| ResNet-50 (Baseline) | 0.8510 | 0.6985 | 0.9612 | Benchmarked | 
| DenseNet-121 (Baseline) | 0.8674 | 0.7190 | 0.9689 | Benchmarked | 

### Zero-Shot Cross-Dataset External Validation (`APTOS 2019` → `IDRiD Disease Grading`)

| External Dataset Split | Samples | QWK | Accuracy | Macro-F1 | Referable Sens. | Referable Spec. | Referable AUC |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **IDRiD Official Test** | 103 | **0.5536** | 38.83% | 0.3643 | **71.88%** | 84.62% | **0.8429** |
| **IDRiD Full Cohort (Zero-Shot)** | 516 | **0.5726** | 39.92% | 0.3613 | **61.30%** | 90.67% | **0.8386** |

![Zero-Shot IDRiD Confusion Matrix and Referable ROC](documentation/external_validation_idrid.png)

### 4-Class IDRiD U-Net Lesion Segmentation (27 Official Test Images)

| Lesion Class | Calibrated Thresh | Dice (Calib.) | IoU (Calib.) | Precision | Recall | Pixel AUPRC | Dice @ 0.50 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Microaneurysms (`MA`)** | `0.20` | **0.0000** | 0.0000 | 0.0000 | 0.0000 | **0.0017** | 0.0000 |
| **Haemorrhages (`HE`)** | `0.30` | **0.2605** | 0.1497 | 0.2134 | 0.3341 | **0.1904** | 0.2210 |
| **Hard Exudates (`EX`)** | `0.50` | **0.5940** | 0.4225 | 0.5202 | 0.6922 | **0.5182** | 0.5940 |
| **Soft Exudates (`SE`)** | `0.45` | **0.1848** | 0.1018 | 0.1114 | 0.5413 | **0.2879** | 0.1966 |
| **Macro Mean (4 Classes)** | — | **0.2598** | 0.1685 | — | — | **0.2495** | 0.2529 |

## System Architecture

```
RetinaRakshak_AI/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI entry point, CORS & startup seeding
│   │   ├── database.py              # SQLAlchemy SQLite session & engine
│   │   ├── models/                  # User, Patient, RetinalImage, ScreeningRecord, DRPredictionResult
│   │   ├── routes/                  # auth, patients, images, screenings, dashboard, admin
│   │   ├── security/                # JWT tokens, bcrypt hashing & RBAC dependencies
│   │   └── services/                # IQA preprocessing & ReportLab clinical PDF generator
│   └── ai_engine/
│       ├── inference.py             # Unified classification + XAI + U-Net pipeline
│       ├── classification/          # EfficientNet-B3 DRClassifier definition
│       ├── segmentation/            # 4-class IDRiD LesionUNet & overlay generator
│       ├── explainability/          # Grad-CAM & Score-CAM generators
│       └── uncertainty/             # Monte-Carlo Dropout uncertainty estimator
├── frontend/
│   └── src/
│       ├── context/                 # AuthContext (JWT session & role state)
│       ├── components/              # Layout shell, ProtectedRoute, MedicalDisclaimer
│       └── pages/                   # Login, Dashboard, NewScreening, ScreeningResults, History, Patients, Reports, Admin
├── training/
│   ├── train_efficientnet_b3_aptos2019.py   # APTOS 2019 classifier training script
│   └── train_unet_idrid.py                  # IDRiD 4-class U-Net segmentation script
└── trained_models/
    ├── efficientnet_b3_dr.pth       # Trained EfficientNet-B3 weights (not tracked in Git)
    └── unet_idrid_lesions.pth       # Trained IDRiD LesionUNet weights (not tracked in Git)

```

## Local Setup & Installation

### 1. Prerequisites

* **Python 3.10+** and **Node.js 18+**

* Place trained model weights inside `trained_models/`:

  * `trained_models/efficientnet_b3_dr.pth`

  * `trained_models/unet_idrid_lesions.pth`

### 2. Start the FastAPI Backend

```
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
# source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

```

API documentation will be available at `http://localhost:8000/docs`.

### 3. Start the React + Vite Frontend

```
cd frontend
npm install
npm run dev

```

Open `http://localhost:5173` in your browser.

## Default Demo Credentials (RBAC Roles)

| Role | Email | Password | Permissions | 
| ----- | ----- | ----- | ----- | 
| **Admin** | `admin@retinarakshak.ai` | `Admin@123` | Full access + User & Role Management Panel | 
| **Doctor** | `doctor@retinarakshak.ai` | `Doctor@123` | Run screenings, view XAI/U-Net, write clinical notes, export PDF | 
| **Technician** | `tech@retinarakshak.ai` | `Tech@123` | Register patients, upload fundus images, run screenings | 
| **Researcher** | `researcher@retinarakshak.ai` | `Research@123` | Read-only access to analytics, XAI overlays & screening history | 

## Tech Stack

* **Deep Learning & Computer Vision:** PyTorch, Torchvision, OpenCV (`cv2`), NumPy, scikit-learn

* **Backend API & Auth:** FastAPI, SQLAlchemy, SQLite, Pydantic, Passlib (`bcrypt`), Python-JOSE (JWT), ReportLab

* **Frontend UI:** React 18, Vite, Tailwind CSS, React Router, Axios, Lucide Icons