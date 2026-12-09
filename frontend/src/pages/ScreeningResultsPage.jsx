import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  Save,
  Info,
  Clock,
  Sparkles,
  ShieldAlert,
} from "lucide-react";
import api from "../services/api";
import MedicalDisclaimer from "../components/MedicalDisclaimer";
import { useAuth } from "../context/AuthContext";

export default function ScreeningResultsPage() {
  const { user } = useAuth();
  const canEditNotes = user?.role === "doctor";
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [viewMode, setViewMode] = useState("compare"); // original, gradcam, scorecam, lesions, compare
  const [visuals, setVisuals] = useState({
    original: null,
    gradcam: null,
    scorecam: null,
    lesions: null,
  });

  useEffect(() => {
    api.get(`/screenings/${id}`).then((res) => {
      setData(res.data);
      setNotes(res.data.clinical_notes || "");
    });

    // Fetch authenticated visualization blobs securely
    ["original", "gradcam", "scorecam", "lesions"].forEach((kind) => {
      api
        .get(`/screenings/${id}/visual/${kind}`, { responseType: "blob" })
        .then((res) => {
          const url = URL.createObjectURL(res.data);
          setVisuals((prev) => ({ ...prev, [kind]: url }));
        })
        .catch(() => {});
    });
  }, [id]);

  const handleSaveNotes = async () => {
    setSaving(true);
    setSavedMsg("");
    try {
      await api.put(`/screenings/${id}/notes`, { clinical_notes: notes });
      setSavedMsg("Clinical notes saved.");
    } finally {
      setSaving(false);
    }
  };

  if (!data) {
    return <div className="p-8 text-sm text-muted">Loading screening results...</div>;
  }

  const pred = data.prediction;
  const unc = data.uncertainty;
  const isReferable = pred?.referable_status === "Referable";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyprus hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-ink">
            Screening Report #{data.screening_id}
          </h1>
          <p className="text-sm text-muted">
            Patient: <strong>{data.patient?.full_name}</strong> (
            <span className="font-mono">{data.patient?.patient_identifier}</span>)
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted bg-white px-3.5 py-2 rounded-xl border border-sand-border">
          <Clock className="w-4 h-4 text-cyprus" />
          Inference: {pred?.processing_time_ms} ms • {data.model_version}
        </div>
      </div>

      {pred && !pred.weights_loaded && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-3">
          <Info className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong>Model Weights Not Configured (Architecture Verification Mode):</strong>{" "}
            PyTorch EfficientNet-B3, Grad-CAM, Score-CAM, and Monte-Carlo Dropout executed
            live on CPU, but trained weights (<code>trained_models/efficientnet_b3_dr.pth</code>)
            are not yet loaded.
          </div>
        </div>
      )}

      {/* Top Clinical Summary Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-sand-border p-5">
          <p className="text-xs text-muted uppercase tracking-wider font-medium">
            Predicted DR Grade
          </p>
          <p className="mt-2 text-xl font-bold text-cyprus">
            Grade {pred?.predicted_grade} — {pred?.predicted_label}
          </p>
          <p className="mt-1 text-xs text-muted">
            Mean probability: {Math.round((pred?.confidence || 0) * 100)}%
          </p>
        </div>

        <div
          className={`rounded-2xl border p-5 ${
            isReferable
              ? "bg-red-50 border-red-200 text-red-900"
              : "bg-emerald-50 border-emerald-200 text-emerald-900"
          }`}
        >
          <p className="text-xs uppercase tracking-wider font-medium opacity-80">
            Referable DR Triage
          </p>
          <div className="mt-2 flex items-center gap-2 text-xl font-bold">
            {isReferable ? (
              <AlertTriangle className="w-5 h-5 text-red-700" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            )}
            {pred?.referable_status}
          </div>
          <p className="mt-1 text-xs opacity-80">ICDR Grades 2–4 flagged</p>
        </div>

        <div
          className={`rounded-2xl border p-5 ${
            unc?.manual_review_flag
              ? "bg-amber-50 border-amber-200 text-amber-900"
              : "bg-white border-sand-border text-ink"
          }`}
        >
          <p className="text-xs uppercase tracking-wider font-medium opacity-80">
            MC-Dropout Uncertainty
          </p>
          <div className="mt-2 flex items-center gap-2 text-xl font-bold">
            <ShieldAlert className="w-5 h-5 text-amber-700" />
            {unc?.uncertainty_category || "N/A"}
          </div>
          <p className="mt-1 text-xs opacity-80 font-mono">
            Score: {unc?.uncertainty_score} ({unc?.num_passes} passes)
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-sand-border p-5">
          <p className="text-xs text-muted uppercase tracking-wider font-medium">
            Image Quality (IQA)
          </p>
          <p className="mt-2 text-xl font-bold text-ink">{data.image?.quality_status}</p>
          <p className="mt-1 text-xs text-muted">Resolution: {data.image?.dimensions}</p>
        </div>
      </div>

      {/* Explainable AI (XAI) & Lesion Segmentation Workspace */}
      <div className="bg-white rounded-2xl border border-sand-border p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-cyprus" />
            <h2 className="text-base font-semibold text-ink">
              Explainable AI &amp; Lesion Segmentation
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5 bg-sand/60 p-1 rounded-xl">
            {[
              { id: "compare", label: "Side-by-Side" },
              { id: "original", label: "Original (CLAHE)" },
              { id: "gradcam", label: "Grad-CAM" },
              { id: "scorecam", label: "Score-CAM" },
              { id: "lesions", label: "U-Net Lesions" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setViewMode(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  viewMode === tab.id
                    ? "bg-cyprus text-white"
                    : "text-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {viewMode === "compare" ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { key: "original", title: "Preprocessed Fundus (512×512)" },
              { key: "gradcam", title: "Grad-CAM Attention Overlay" },
              { key: "scorecam", title: "Score-CAM Activation Overlay" },
              { key: "lesions", title: "U-Net Lesion Segmentation (IDRiD)" },
            ].map((item) => (
              <div key={item.key} className="space-y-2">
                <div className="rounded-xl overflow-hidden bg-black border border-sand-border aspect-square flex items-center justify-center">
                  {visuals[item.key] ? (
                    <img
                      src={visuals[item.key]}
                      alt={item.title}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-sand/60">Loading...</span>
                  )}
                </div>
                <p className="text-xs font-medium text-center text-muted">{item.title}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="max-w-md mx-auto rounded-2xl overflow-hidden bg-black border border-sand-border aspect-square flex items-center justify-center">
            {visuals[viewMode] ? (
              <img
                src={visuals[viewMode]}
                alt={viewMode}
                className="w-full h-full object-contain"
              />
            ) : (
              <span className="text-xs text-sand/60">Loading visualization...</span>
            )}
          </div>
        )}

        <p className="text-xs text-muted">
          Note: Attention heatmaps highlight image regions associated with the model&apos;s
          prediction, while U-Net masks localize pixel-level retinal lesions (IDRiD).
        </p>

        {data.segmentation?.lesions && (
          <div className="pt-3 border-t border-sand-border grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { code: "MA", dot: "bg-red-500" },
              { code: "HE", dot: "bg-orange-500" },
              { code: "EX", dot: "bg-yellow-400" },
              { code: "SE", dot: "bg-cyan-400" },
            ].map(({ code, dot }) => {
              const item = data.segmentation.lesions[code];
              if (!item) return null;
              return (
                <div
                  key={code}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-sand/50 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-ink">
                    <span className={`w-2.5 h-2.5 rounded-full ${dot}`} />
                    {item.label}
                  </span>
                  <span className="font-mono text-muted">{item.area_pct}%</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5-Class Probability Distribution */}
      <div className="bg-white rounded-2xl border border-sand-border p-6">
        <h2 className="text-base font-semibold text-ink mb-4">
          5-Class Severity Probability Distribution (MC-Dropout Mean)
        </h2>
        <div className="space-y-3">
          {pred &&
            Object.entries(pred.class_probabilities).map(([label, prob]) => {
              const pct = Math.round(prob * 100);
              return (
                <div key={label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-ink">{label}</span>
                    <span className="font-mono text-muted">{pct}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-sand rounded-full overflow-hidden">
                    <div
                      className="h-full bg-cyprus rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Doctor's Clinical Notes */}
      <div className="bg-white rounded-2xl border border-sand-border p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">Ophthalmologist Notes</h2>
          {!canEditNotes && (
            <span className="text-xs px-2.5 py-1 rounded-full bg-sand text-muted font-medium">
              Read-only ({user?.role})
            </span>
          )}
        </div>
        <textarea
          rows={3}
          value={notes}
          readOnly={!canEditNotes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={
            canEditNotes
              ? "Add clinical observations, follow-up schedule, or referral notes..."
              : "No ophthalmologist notes recorded yet."
          }
          className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border bg-sand/30 text-sm read-only:opacity-75 read-only:cursor-not-allowed"
        />
        {canEditNotes && (
          <div className="flex items-center gap-3">
            <button
              onClick={handleSaveNotes}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 bg-cyprus hover:bg-cyprus-dark text-white text-sm font-medium rounded-xl transition cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Notes"}
            </button>
            {savedMsg && <span className="text-xs text-emerald-700 font-medium">{savedMsg}</span>}
          </div>
        )}
      </div>

      <MedicalDisclaimer />
    </div>
  );
}