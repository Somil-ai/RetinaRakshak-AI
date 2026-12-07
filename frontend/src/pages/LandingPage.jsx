import { Link } from "react-router-dom";
import {
  Eye,
  ScanEye,
  Layers,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  FileText,
} from "lucide-react";
import MedicalDisclaimer from "../components/MedicalDisclaimer";

const features = [
  {
    icon: ScanEye,
    title: "5-Stage DR Grading",
    desc: "EfficientNet-B3 classification across ICDR Grades 0–4 with automated Referable DR triage.",
  },
  {
    icon: Layers,
    title: "U-Net Lesion Segmentation",
    desc: "Pixel-level localization of microaneurysms, hemorrhages, hard exudates, and soft exudates.",
  },
  {
    icon: Sparkles,
    title: "Lesion-Grounded XAI",
    desc: "Dual Grad-CAM and Score-CAM heatmaps quantitatively validated against clinical lesions.",
  },
  {
    icon: ShieldCheck,
    title: "Uncertainty Awareness",
    desc: "Monte-Carlo Dropout flags ambiguous predictions for mandatory ophthalmologist review.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-sand text-ink flex flex-col">
      {/* Top Navbar */}
      <header className="bg-white/90 backdrop-blur border-b border-sand-border sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-cyprus text-sand rounded-lg">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-lg text-cyprus block leading-none">
                RetinaRakshak AI
              </span>
              <span className="text-[10px] text-muted uppercase tracking-wider">
                Diabetic Retinopathy Screening
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="px-4 py-2 text-sm font-medium text-cyprus hover:bg-sage/60 rounded-xl transition"
            >
              Login
            </Link>
            <Link
              to="/dashboard"
              className="px-4 py-2 text-sm font-medium bg-cyprus hover:bg-cyprus-dark text-white rounded-xl transition"
            >
              Open Dashboard
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid lg:grid-cols-2 gap-12 items-center">
        <div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sage text-cyprus text-xs font-semibold mb-5">
            Multi-Task • Explainable • Uncertainty-Aware
          </span>
          <h1 className="text-4xl lg:text-5xl font-bold text-ink leading-tight tracking-tight">
            Trustworthy AI for{" "}
            <span className="text-cyprus">Diabetic Retinopathy</span> Screening
          </h1>
          <p className="mt-5 text-base text-muted leading-relaxed">
            Built for rural and resource-limited healthcare settings. RetinaRakshak AI
            combines automated image quality gating, 5-stage severity grading, U-Net
            lesion segmentation, Grad-CAM/Score-CAM explanations, and Monte-Carlo
            uncertainty estimation in one clinical workflow.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-6 py-3 bg-cyprus hover:bg-cyprus-dark text-white font-medium rounded-xl transition"
            >
              Get Started <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-6 py-3 bg-white hover:bg-sage/40 text-cyprus border border-sand-border font-medium rounded-xl transition"
            >
              Clinician Login
            </Link>
          </div>
        </div>

        {/* Visual Pipeline Card */}
        <div className="bg-cyprus text-sand rounded-3xl p-8 shadow-lg">
          <p className="text-xs uppercase tracking-widest text-sand/70 font-semibold mb-4">
            End-to-End Clinical Pipeline
          </p>
          <div className="space-y-3.5">
            {[
              "1. Retinal Fundus Upload & Image Quality Check (IQA)",
              "2. Shared EfficientNet-B3 Feature Extraction (512×512)",
              "3. 5-Class DR Grading + Referable DR Triage",
              "4. U-Net 4-Lesion Segmentation + Grad-CAM / Score-CAM",
              "5. Monte-Carlo Dropout Uncertainty & PDF Report",
            ].map((step) => (
              <div
                key={step}
                className="p-3.5 rounded-xl bg-white/10 border border-white/10 text-sm font-medium"
              >
                {step}
              </div>
            ))}
          </div>
          <div className="mt-6 pt-5 border-t border-white/15 flex items-center justify-between text-xs text-sand/80">
            <span className="flex items-center gap-1.5">
              <FileText className="w-4 h-4" /> Automated PDF Reports
            </span>
            <span>PyTorch + FastAPI + React</span>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="max-w-7xl mx-auto px-6 pb-16">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {features.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="bg-white rounded-2xl border border-sand-border p-6"
            >
              <div className="w-10 h-10 rounded-xl bg-sage text-cyprus flex items-center justify-center mb-4">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-ink mb-2">{title}</h3>
              <p className="text-sm text-muted leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-10">
          <MedicalDisclaimer />
        </div>
      </section>
    </div>
  );
}