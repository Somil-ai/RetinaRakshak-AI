import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ScanEye,
  Trash2,
} from "lucide-react";
import api from "../services/api";
import MedicalDisclaimer from "../components/MedicalDisclaimer";

export default function NewScreeningPage() {
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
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
      const { data } = await api.post("/screenings", { image_id: result.image_id });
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
          Select a patient, upload a fundus image, and run automated IQA + AI screening
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-sand-border p-6 space-y-5">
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

          <div>
            <label className="block text-sm font-semibold text-ink mb-2">
              Step 2: Upload Retinal Fundus Image (JPG, JPEG, PNG)
            </label>

            {!previewUrl ? (
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-sand-border hover:border-cyprus rounded-2xl p-10 bg-sand/30 cursor-pointer transition">
                <UploadCloud className="w-10 h-10 text-cyprus mb-3" />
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
                    className="w-full max-h-72 object-contain mx-auto"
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

        <div className="bg-white rounded-2xl border border-sand-border p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink mb-4">
              Step 3: Image Quality Assessment (IQA)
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
                  <span className="text-xs font-mono">IMG #{result.image_id}</span>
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
              {analyzing ? "Running PyTorch EfficientNet-B3..." : "Confirm & Start AI Screening"}
            </button>
          )}
        </div>
      </div>

      <MedicalDisclaimer compact />
    </div>
  );
}