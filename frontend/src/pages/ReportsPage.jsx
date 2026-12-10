import { useEffect, useState } from "react";
import { FileText, FileDown, ExternalLink, Search, Loader2, RefreshCw } from "lucide-react";
import api from "../services/api";

export default function ReportsPage() {
  const [reports, setReports] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [loadingPdf, setLoadingPdf] = useState(false);

  const fetchReports = async (q = "") => {
    try {
      const { data } = await api.get("/screenings", {
        params: q ? { search: q } : {},
      });
      setReports(data);
      if (data.length > 0 && !selectedId) {
        loadPdfPreview(data[0].screening_id);
      }
    } catch {
      setReports([]);
    }
  };

  useEffect(() => {
    fetchReports();
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, []);

  const loadPdfPreview = async (screeningId) => {
    setSelectedId(screeningId);
    setLoadingPdf(true);
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
    }
    try {
      const res = await api.get(`/screenings/${screeningId}/report/pdf`, {
        params: { _t: Date.now() },
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "application/pdf" });
      setPdfUrl(URL.createObjectURL(blob));
    } catch {
      setPdfUrl(null);
    } finally {
      setLoadingPdf(false);
    }
  };

  const handleDownload = () => {
    if (!pdfUrl || !selectedId) return;
    const a = document.createElement("a");
    a.href = pdfUrl;
    a.download = `RetinaRakshak_Screening_${selectedId}.pdf`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Clinical Reports Center</h1>
          <p className="text-sm text-muted">
            Preview, print, and download branded RetinaRakshak AI screening PDFs
          </p>
        </div>

        {pdfUrl && (
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => loadPdfPreview(selectedId)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-sand-border text-ink text-sm font-medium hover:bg-sand/50 transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-sand-border text-cyprus text-sm font-medium hover:bg-sage/40 transition"
            >
              <ExternalLink className="w-4 h-4" /> Open Tab
            </a>
            <button
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyprus hover:bg-cyprus-dark text-white text-sm font-medium transition cursor-pointer"
            >
              <FileDown className="w-4 h-4" /> Download PDF
            </button>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Report List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-sand-border p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                fetchReports(e.target.value);
              }}
              placeholder="Filter reports..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-sand-border bg-sand/30 text-sm"
            />
          </div>

          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
            {reports.length === 0 ? (
              <p className="text-xs text-muted text-center py-8">
                No screening reports available yet.
              </p>
            ) : (
              reports.map((r) => {
                const active = selectedId === r.screening_id;
                return (
                  <button
                    key={r.screening_id}
                    onClick={() => loadPdfPreview(r.screening_id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                      active
                        ? "bg-cyprus text-white border-cyprus"
                        : "bg-sand/30 hover:bg-sand/70 text-ink border-sand-border"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-mono font-semibold">
                        RR-RPT-{r.screening_id}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          active
                            ? "bg-white/20 text-white"
                            : r.referable_status === "Referable"
                            ? "bg-red-100 text-red-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {r.referable_status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold truncate">{r.patient_name}</p>
                    <p
                      className={`text-xs mt-0.5 ${
                        active ? "text-sand/80" : "text-muted"
                      }`}
                    >
                      Grade {r.predicted_grade} — {r.predicted_label}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Live Inline PDF Preview */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-sand-border overflow-hidden min-h-[640px] flex flex-col">
          <div className="px-5 py-3 bg-sand/50 border-b border-sand-border flex items-center justify-between text-xs text-muted">
            <span className="flex items-center gap-2 font-medium text-ink">
              <FileText className="w-4 h-4 text-cyprus" />
              {selectedId
                ? `Live Preview — RetinaRakshak_Screening_${selectedId}.pdf`
                : "Select a report to preview"}
            </span>
          </div>

          <div className="flex-1 flex items-center justify-center bg-slate-100">
            {loadingPdf ? (
              <div className="flex items-center gap-2 text-sm text-muted">
                <Loader2 className="w-5 h-5 animate-spin text-cyprus" />
                Generating PDF preview...
              </div>
            ) : pdfUrl ? (
              <iframe
                src={pdfUrl}
                title="Clinical PDF Preview"
                className="w-full h-[640px] border-0"
              />
            ) : (
              <p className="text-sm text-muted">
                Select a screening from the left panel to preview its PDF report.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}