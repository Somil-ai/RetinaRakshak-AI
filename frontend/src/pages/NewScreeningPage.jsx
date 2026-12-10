import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ScanEye,
  Trash2,
  Eye,
} from "lucide-react";
import api from "../services/api";
import MedicalDisclaimer from "../components/MedicalDisclaimer";

const CAPTURE_DEVICES = [
  "Standard Fundus Camera",
  "Portable / Handheld Fundus Camera",
  "Smartphone Fundus Adapter",
];
const SAMPLE_SCANS = [
  { label: "Sample: No DR (Grade 0)", file: "/samples/sample_no_dr.jpg", name: "sample_no_dr.jpg" },
  { label: "Sample: Moderate NPDR", file: "/samples/sample_moderate_npdr.jpg", name: "sample_moderate_npdr.jpg" },
  { label: "Sample: Severe NPDR", file: "/samples/sample_severe_npdr.jpg", name: "sample_severe_npdr.jpg" },
];

export default function NewScreeningPage() {
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [eyeSide, setEyeSide] = useState("OD");
  const [captureDevice, setCaptureDevice] = useState(CAPTURE_DEVICES[0]);
  const [diabetesYears, setDiabetesYears] = useState("");
  const [hba1c, setHba1c] = useState("");
  const [hypertension, setHypertension] = useState(false);

  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    api.get("/patients").then((res) => setPatients(res.data)).catch(() => {});
  }, []);

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
    setResult(null);
    setError("");
  };

  const clearFile = () => {
    setFile(null);
    setPreviewUrl(null);
    setResult(null);
    setError("");
  };
  const loadSampleImage = async (sample) => {
    setError("");
    try {
      const res = await fetch(sample.file);
      if (!res.ok) throw new Error("Sample image not found in public/samples/");
      const blob = await res.blob();
      const sampleFile = new File([blob], sample.name, { type: blob.type || "image/jpeg" });
      setFile(sampleFile);
      setPreviewUrl(URL.createObjectURL(sampleFile));
      setResult(null);
    } catch (err) {
      setError(err.message || "Unable to load sample image.");
    }
  };

  const handleUploadAndCheck = async () => {
    if (!selectedPatientId) return setError("Please select a patient first.");
    if (!file) return setError("Please select a retinal fundus image.");

    setUploading(true);
    setError("");
    const formData = new FormData();
    formData.append("patient_id", selectedPatientId);
    formData.append("file", file);

    try {
      const { data } = await api.post("/images/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.detail || "Image upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleStartScreening = async () => {
    if (!result?.image_id) return;
    setAnalyzing(true);
    setError("");
    try {
      const payload = {
        image_id: result.image_id,
        eye_side: eyeSide,
        capture_device: captureDevice,
        diabetes_duration_years: diabetesYears !== "" ? parseFloat(diabetesYears) : null,
        hba1c: hba1c !== "" ? parseFloat(hba1c) : null,
        hypertension,
      };
      const { data } = await api.post("/screenings", payload);
      navigate(`/screening/${data.screening_id}/results`);
    } catch (err) {
      setError(err.response?.data?.detail || "AI screening failed.");
    } finally {
      setAnalyzing(false);
    }
  };

  const statusBadge = (status) => {
    if (status === "Acceptable") return "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (status === "Needs Review") return "bg-amber-50 text-amber-800 border-amber-200";
    return "bg-red-50 text-red-700 border-red-200";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">New Retinal Screening</h1>
        <p className="text-sm text-muted">
          Select patient, record eye laterality &amp; clinical context, upload a fundus image, and run IQA + AI analysis
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-sand-border p-6 space-y-5">
          {/* Step 1: Patient */}
          <div>
            <label className="block text-sm font-semibold text-ink mb-2">
              Step 1: Select Patient
            </label>
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border bg-sand/30 text-sm"
            >
              <option value="">-- Choose a registered patient --</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patient_identifier} — {p.full_name}
                </option>
              ))}
            </select>
          </div>

          {/* Step 2: Eye Laterality & Clinical Intake */}
          <div className="space-y-3 pt-1">
            <label className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Eye className="w-4 h-4 text-cyprus" />
              Step 2: Eye Laterality &amp; Clinical Context
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { code: "OD", title: "OD — Right Eye" },
                { code: "OS", title: "OS — Left Eye" },
              ].map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setEyeSide(opt.code)}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                    eyeSide === opt.code
                      ? "bg-cyprus text-white border-cyprus"
                      : "bg-sand/30 text-ink border-sand-border hover:bg-sand/60"
                  }`}
                >
                  {opt.title}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Capture Modality (Hardware-Agnostic)
                </label>
                <select
                  value={captureDevice}
                  onChange={(e) => setCaptureDevice(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-sand-border bg-sand/30 text-xs"
                >
                  {CAPTURE_DEVICES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Diabetes (yrs)
                </label>
                <input
                  type="number"
                  min="0"
                  max="80"
                  step="0.5"
                  value={diabetesYears}
                  onChange={(e) => setDiabetesYears(e.target.value)}
                  placeholder="e.g. 8"
                  className="w-full px-3 py-2 rounded-xl border border-sand-border bg-sand/30 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  HbA1c (%)
                </label>
                <input
                  type="number"
                  min="3"
                  max="20"
                  step="0.1"
                  value={hba1c}
                  onChange={(e) => setHba1c(e.target.value)}
                  placeholder="e.g. 7.8"
                  className="w-full px-3 py-2 rounded-xl border border-sand-border bg-sand/30 text-xs"
                />
              </div>

              <div className="flex items-end">
                <label className="w-full flex items-center gap-2 px-3 py-2 rounded-xl border border-sand-border bg-sand/30 text-xs font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hypertension}
                    onChange={(e) => setHypertension(e.target.checked)}
                    className="accent-cyprus"
                  />
                  Hypertension
                </label>
              </div>
            </div>
          </div>

          {/* Step 3: Upload Image */}
          <div>
            <label className="block text-sm font-semibold text-ink mb-2">
              Step 3: Upload Retinal Fundus Image (JPG, JPEG, PNG)
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {SAMPLE_SCANS.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  onClick={() => loadSampleImage(s)}
                  className="px-2.5 py-1 rounded-lg bg-sand/70 hover:bg-cyprus hover:text-white text-cyprus text-[11px] font-medium transition cursor-pointer"
                >
                  {s.label}
                </button>
              ))}
            </div>

            {!previewUrl ? (
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-sand-border hover:border-cyprus rounded-2xl p-8 bg-sand/30 cursor-pointer transition">
                <UploadCloud className="w-9 h-9 text-cyprus mb-2.5" />
                <span className="text-sm font-medium text-ink">Click to browse retinal image</span>
                <span className="text-xs text-muted mt-1">Max file size: 15 MB</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="space-y-3">
                <div className="relative rounded-2xl overflow-hidden bg-black border border-sand-border">
                  <img
                    src={previewUrl}
                    alt="Fundus preview"
                    className="w-full max-h-64 object-contain mx-auto"
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-muted bg-sand/40 px-3.5 py-2 rounded-xl">
                  <span className="truncate font-medium text-ink">{file.name}</span>
                  <button
                    onClick={clearFile}
                    className="text-red-600 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          <button
            onClick={handleUploadAndCheck}
            disabled={uploading || !file}
            className="w-full py-2.5 bg-cyprus hover:bg-cyprus-dark text-white font-medium rounded-xl transition cursor-pointer disabled:opacity-50"
          >
            {uploading ? "Uploading & Running Quality Check..." : "Upload & Run Quality Check"}
          </button>
        </div>

        {/* Right Column: IQA */}
        <div className="bg-white rounded-2xl border border-sand-border p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink mb-4">
              Step 4: Image Quality Assessment (IQA)
            </h2>

            {!result ? (
              <div className="py-16 text-center border border-dashed border-sand-border rounded-xl bg-sand/30">
                <ScanEye className="w-8 h-8 text-muted mx-auto mb-2" />
                <p className="text-sm text-muted">
                  Upload a fundus image to view blur, exposure, contrast, and FOV checks.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div
                  className={`p-4 rounded-xl border flex items-center justify-between ${statusBadge(
                    result.iqa.quality_status
                  )}`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    {result.iqa.quality_status === "Acceptable" && <CheckCircle2 className="w-5 h-5" />}
                    {result.iqa.quality_status === "Needs Review" && <AlertTriangle className="w-5 h-5" />}
                    {result.iqa.quality_status === "Unacceptable" && <XCircle className="w-5 h-5" />}
                    Quality Status: {result.iqa.quality_status}
                  </div>
                  <span className="text-xs font-mono">
                    {eyeSide} • IMG #{result.image_id}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-sand/40 border border-sand-border">
                    <span className="text-muted block">Dimensions</span>
                    <strong className="text-ink text-sm">{result.dimensions}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-sand/40 border border-sand-border">
                    <span className="text-muted block">Sharpness (Laplacian)</span>
                    <strong className="text-ink text-sm">{result.iqa.blur_score}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-sand/40 border border-sand-border">
                    <span className="text-muted block">Mean Brightness</span>
                    <strong className="text-ink text-sm">{result.iqa.brightness}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-sand/40 border border-sand-border">
                    <span className="text-muted block">Contrast / FOV</span>
                    <strong className="text-ink text-sm">
                      {result.iqa.contrast} / {Math.round(result.iqa.fov_ratio * 100)}%
                    </strong>
                  </div>
                </div>

                {result.iqa.warnings.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                    <p className="font-semibold">Quality Warnings:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {result.iqa.warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-xs text-muted">{result.iqa.recommendation}</p>
              </div>
            )}
          </div>

          {result && result.iqa.quality_status !== "Unacceptable" && (
            <button
              onClick={handleStartScreening}
              disabled={analyzing}
              className="mt-6 w-full py-2.5 bg-cyprus hover:bg-cyprus-dark text-white font-medium rounded-xl transition cursor-pointer disabled:opacity-50"
            >
              {analyzing
                ? "Running EfficientNet-B3 + U-Net Segmentation..."
                : `Confirm & Start AI Screening (${eyeSide})`}
            </button>
          )}
        </div>
      </div>

      <MedicalDisclaimer compact />
    </div>
  );
}