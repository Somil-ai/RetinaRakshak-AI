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
  Eye,
  UserCheck,
  Edit3,
} from "lucide-react";
import api from "../services/api";
import MedicalDisclaimer from "../components/MedicalDisclaimer";
import { useAuth } from "../context/AuthContext";

const EYE_LABELS = {
  OD: "OD — Right Eye",
  OS: "OS — Left Eye",
  Unspecified: "Eye Unspecified",
};

const ICDR_GRADES = [
  { grade: 0, label: "Grade 0 — No DR" },
  { grade: 1, label: "Grade 1 — Mild NPDR" },
  { grade: 2, label: "Grade 2 — Moderate NPDR" },
  { grade: 3, label: "Grade 3 — Severe NPDR" },
  { grade: 4, label: "Grade 4 — Proliferative DR" },
];

export default function ScreeningResultsPage() {
  const { user } = useAuth();
  const isDoctor = user?.role === "doctor";
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [viewMode, setViewMode] = useState("compare");
  const [visuals, setVisuals] = useState({
    original: null,
    gradcam: null,
    scorecam: null,
    lesions: null,
  });

  // Human-in-the-Loop Review State
  const [decision, setDecision] = useState("Confirmed");
  const [overrideGrade, setOverrideGrade] = useState(0);
  const [overrideReason, setOverrideReason] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState("");
  const [reviewErr, setReviewErr] = useState("");

  useEffect(() => {
    api.get(`/screenings/${id}`).then((res) => {
      const d = res.data;
      setData(d);
      setNotes(d.clinical_notes || "");

      const aiGrade = d.prediction?.predicted_grade ?? 0;
      if (d.doctor_review) {
        setDecision(d.doctor_review.status);
        setOverrideGrade(d.doctor_review.final_grade);
        setOverrideReason(d.doctor_review.override_reason || "");
      } else {
        setDecision("Confirmed");
        setOverrideGrade(aiGrade === 0 ? 1 : aiGrade - 1);
        setOverrideReason("");
      }
    });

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

  const handleSubmitReview = async () => {
    setSubmittingReview(true);
    setReviewMsg("");
    setReviewErr("");
    try {
      const payload = {
        decision,
        final_grade:
          decision === "Confirmed"
            ? data.prediction?.predicted_grade ?? 0
            : Number(overrideGrade),
        override_reason: decision === "Overridden" ? overrideReason : "",
      };
      const { data: resData } = await api.put(`/screenings/${id}/review`, payload);
      setData((prev) => ({ ...prev, doctor_review: resData.doctor_review }));
      setReviewMsg(
        decision === "Confirmed"
          ? "AI grade confirmed and signed off."
          : "Clinical grade override recorded for audit trail."
      );
    } catch (err) {
      setReviewErr(err.response?.data?.detail || "Failed to save clinical review.");
    } finally {
      setSubmittingReview(false);
    }
  };

  if (!data) {
    return <div className="p-8 text-sm text-muted">Loading screening results...</div>;
  }

  const pred = data.prediction;
  const unc = data.uncertainty;
  const ctx = data.clinical_context;
  const review = data.doctor_review;

  const effectiveGrade = review ? review.final_grade : pred?.predicted_grade;
  const effectiveLabel = review ? review.final_label : pred?.predicted_label;
  const effectiveReferable = review ? review.final_referable_status : pred?.referable_status;
  const isReferable = effectiveReferable === "Referable";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyprus hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-ink">
              Screening Report #{data.screening_id}
            </h1>
            {ctx?.eye_side && ctx.eye_side !== "Unspecified" && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyprus text-white text-xs font-semibold">
                <Eye className="w-3.5 h-3.5" />
                {EYE_LABELS[ctx.eye_side] || ctx.eye_side}
              </span>
            )}
            {review ? (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                  review.status === "Confirmed"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-900"
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                {review.status === "Confirmed"
                  ? "Doctor Verified"
                  : `Overridden to Grade ${review.final_grade}`}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sand text-muted text-xs font-medium">
                Pending Doctor Review
              </span>
            )}
          </div>
          <p className="text-sm text-muted mt-0.5">
            Patient: <strong>{data.patient?.full_name}</strong> (
            <span className="font-mono">{data.patient?.patient_identifier}</span>)
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted bg-white px-3.5 py-2 rounded-xl border border-sand-border">
          <Clock className="w-4 h-4 text-cyprus" />
          Inference: {pred?.processing_time_ms} ms • {data.model_version}
        </div>
      </div>

      {/* Clinical Intake Context Strip */}
      {ctx && (
        <div className="bg-white rounded-2xl border border-sand-border px-5 py-3.5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <span className="font-semibold text-cyprus uppercase tracking-wider text-[11px]">
            Clinical Intake
          </span>
          <span className="text-muted">
            Capture: <strong className="text-ink">{ctx.capture_device || "Standard Fundus Camera"}</strong>
          </span>
          {ctx.diabetes_duration_years != null && (
            <span className="text-muted">
              Diabetes Duration: <strong className="text-ink">{ctx.diabetes_duration_years} yrs</strong>
            </span>
          )}
          {ctx.hba1c != null && (
            <span className="text-muted">
              HbA1c: <strong className="text-ink">{ctx.hba1c}%</strong>
            </span>
          )}
          <span className="text-muted">
            Hypertension:{" "}
            <strong className={ctx.hypertension ? "text-amber-700" : "text-ink"}>
              {ctx.hypertension ? "Yes" : "No"}
            </strong>
          </span>
        </div>
      )}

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
            {review?.status === "Overridden" ? "Final Clinical Grade" : "Predicted DR Grade"}
          </p>
          <p className="mt-2 text-xl font-bold text-cyprus">
            Grade {effectiveGrade} — {effectiveLabel}
          </p>
          <p className="mt-1 text-xs text-muted">
            {review?.status === "Overridden"
              ? `AI predicted: Grade ${pred?.predicted_grade} (${Math.round((pred?.confidence || 0) * 100)}%)`
              : `Mean probability: ${Math.round((pred?.confidence || 0) * 100)}%`}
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
            {effectiveReferable}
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

      {/* Human-in-the-Loop Ophthalmologist Verification & Grade Override */}
      <div className="bg-white rounded-2xl border border-sand-border p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-cyprus" />
            <h2 className="text-base font-semibold text-ink">
              Ophthalmologist Verification &amp; Grade Override (Human-in-the-Loop)
            </h2>
          </div>
          {!isDoctor && (
            <span className="text-xs px-2.5 py-1 rounded-full bg-sand text-muted font-medium">
              Doctor Sign-Off Only ({user?.role})
            </span>
          )}
        </div>

        {review && (
          <div
            className={`p-4 rounded-xl border text-xs space-y-1 ${
              review.status === "Confirmed"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-amber-50 border-amber-200 text-amber-900"
            }`}
          >
            <p className="font-semibold">
              {review.status === "Confirmed"
                ? `Confirmed AI Prediction: Grade ${review.final_grade} — ${review.final_label}`
                : `AI Prediction Overridden: Grade ${review.ai_grade} → Grade ${review.final_grade} (${review.final_label})`}
            </p>
            {review.override_reason && (
              <p>
                <strong>Justification:</strong> {review.override_reason}
              </p>
            )}
            <p className="opacity-80">
              Signed off by <strong>{review.reviewed_by}</strong> on{" "}
              {new Date(review.reviewed_at).toLocaleString()}
            </p>
          </div>
        )}

        {isDoctor ? (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDecision("Confirmed")}
                className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-sm font-medium transition cursor-pointer ${
                  decision === "Confirmed"
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-sand/30 text-ink border-sand-border hover:bg-sand/60"
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                Confirm AI Grade (Grade {pred?.predicted_grade})
              </button>

              <button
                type="button"
                onClick={() => setDecision("Overridden")}
                className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-sm font-medium transition cursor-pointer ${
                  decision === "Overridden"
                    ? "bg-amber-600 text-white border-amber-600"
                    : "bg-sand/30 text-ink border-sand-border hover:bg-sand/60"
                }`}
              >
                <Edit3 className="w-4 h-4" />
                Override AI Grade
              </button>
            </div>

            {decision === "Overridden" && (
              <div className="grid sm:grid-cols-12 gap-3 pt-1">
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-muted mb-1">
                    Final Ophthalmologist Grade
                  </label>
                  <select
                    value={overrideGrade}
                    onChange={(e) => setOverrideGrade(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-sand-border bg-sand/30 text-sm"
                  >
                    {ICDR_GRADES.map((g) => (
                      <option
                        key={g.grade}
                        value={g.grade}
                        disabled={g.grade === pred?.predicted_grade}
                      >
                        {g.label} {g.grade === pred?.predicted_grade ? "(AI Grade)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-7">
                  <label className="block text-xs font-medium text-muted mb-1">
                    Clinical Justification (Required for Active-Learning Audit)
                  </label>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="e.g. Neovascularization at disc margins missed by classifier..."
                    className="w-full px-3 py-2 rounded-xl border border-sand-border bg-sand/30 text-sm"
                  />
                </div>
              </div>
            )}

            {reviewErr && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                {reviewErr}
              </p>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSubmitReview}
                disabled={submittingReview}
                className="inline-flex items-center gap-2 px-4 py-2 bg-cyprus hover:bg-cyprus-dark text-white text-sm font-medium rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                <UserCheck className="w-4 h-4" />
                {submittingReview ? "Recording Sign-Off..." : "Submit Clinical Sign-Off"}
              </button>
              {reviewMsg && (
                <span className="text-xs text-emerald-700 font-medium">{reviewMsg}</span>
              )}
            </div>
          </div>
        ) : (
          !review && (
            <p className="text-xs text-muted">
              This screening is awaiting formal ophthalmologist verification.
            </p>
          )
        )}
      </div>

      {/* Doctor's Clinical Notes */}
      <div className="bg-white rounded-2xl border border-sand-border p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">Ophthalmologist Notes</h2>
          {!isDoctor && (
            <span className="text-xs px-2.5 py-1 rounded-full bg-sand text-muted font-medium">
              Read-only ({user?.role})
            </span>
          )}
        </div>
        <textarea
          rows={3}
          value={notes}
          readOnly={!isDoctor}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={
            isDoctor
              ? "Add clinical observations, follow-up schedule, or referral notes..."
              : "No ophthalmologist notes recorded yet."
          }
          className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border bg-sand/30 text-sm read-only:opacity-75 read-only:cursor-not-allowed"
        />
        {isDoctor && (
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