import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, FileDown, Eye } from "lucide-react";
import api from "../services/api";

export default function ScreeningHistoryPage() {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");
  const [referable, setReferable] = useState("");

  const fetchHistory = async (q = search, ref = referable) => {
    const params = {};
    if (q) params.search = q;
    if (ref) params.referable = ref;
    const { data } = await api.get("/screenings", { params });
    setRows(data);
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleDownloadPdf = async (screeningId) => {
    const res = await api.get(`/screenings/${screeningId}/report/pdf`, {
      responseType: "blob",
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `RetinaRakshak_Screening_${screeningId}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Screening History &amp; Reports</h1>
        <p className="text-sm text-muted">
          Search past diabetic retinopathy screenings and download clinical PDF reports
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              fetchHistory(e.target.value, referable);
            }}
            placeholder="Search by Patient Name, Patient ID, or Screening #"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-sand-border bg-white text-sm"
          />
        </div>

        <select
          value={referable}
          onChange={(e) => {
            setReferable(e.target.value);
            fetchHistory(search, e.target.value);
          }}
          className="px-3.5 py-2.5 rounded-xl border border-sand-border bg-white text-sm"
        >
          <option value="">All Referral Statuses</option>
          <option value="Referable">Referable Only</option>
          <option value="Non-Referable">Non-Referable Only</option>
        </select>
      </div>

      {/* History Table */}
      <div className="bg-white rounded-2xl border border-sand-border overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-sand/60 border-b border-sand-border text-xs uppercase text-muted">
            <tr>
              <th className="px-5 py-3.5">ID</th>
              <th className="px-5 py-3.5">Patient</th>
              <th className="px-5 py-3.5">DR Grade</th>
              <th className="px-5 py-3.5">Referable</th>
              <th className="px-5 py-3.5">Quality</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-border">
            {rows.length === 0 ? (
              <tr>
                <td colSpan="6" className="px-5 py-10 text-center text-muted">
                  No screening records match your filter.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.screening_id} className="hover:bg-sand/30">
                  <td className="px-5 py-3.5 font-mono text-xs font-semibold text-cyprus">
                    #{r.screening_id}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-ink">{r.patient_name}</div>
                    <div className="text-xs font-mono text-muted">{r.patient_identifier}</div>
                  </td>
                  <td className="px-5 py-3.5 font-medium text-ink">
                    Grade {r.predicted_grade} — {r.predicted_label}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold ${
                        r.referable_status === "Referable"
                          ? "bg-red-50 text-red-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {r.referable_status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-muted">{r.quality_status}</td>
                  <td className="px-5 py-3.5 text-right space-x-2">
                    <Link
                      to={`/screening/${r.screening_id}/results`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sage text-cyprus text-xs font-medium hover:bg-cyprus hover:text-white transition"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </Link>
                    <button
                      onClick={() => handleDownloadPdf(r.screening_id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyprus text-white text-xs font-medium hover:bg-cyprus-dark transition cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" /> PDF
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}