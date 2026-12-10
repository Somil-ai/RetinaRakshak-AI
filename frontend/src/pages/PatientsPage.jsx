import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  UserPlus,
  X,
  TrendingUp,
  Eye,
  ExternalLink,
  Activity,
  Loader2,
  UserCheck,
} from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

function GradeProgressionChart({ visits }) {
  const graded = visits.filter((v) => v.effective_grade !== null && v.effective_grade !== undefined);
  if (graded.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-xs text-muted bg-sand/30 rounded-xl border border-dashed border-sand-border">
        No graded screenings in this filter.
      </div>
    );
  }

  const W = 380;
  const H = 190;
  const padL = 36;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const getX = (idx) =>
    graded.length === 1 ? padL + plotW / 2 : padL + (idx / (graded.length - 1)) * plotW;
  const getY = (grade) => padT + ((4 - grade) / 4) * plotH;

  const points = graded.map((v, i) => `${getX(i)},${getY(v.effective_grade)}`).join(" ");
  const refY = getY(2);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-48">
      {/* Horizontal grade grid lines (0..4) */}
      {[0, 1, 2, 3, 4].map((g) => {
        const y = getY(g);
        return (
          <g key={g}>
            <line
              x1={padL}
              y1={y}
              x2={W - padR}
              y2={y}
              stroke={g === 2 ? "#FCA5A5" : "#E5E0D5"}
              strokeWidth={g === 2 ? 1.2 : 1}
              strokeDasharray={g === 2 ? "4 3" : undefined}
            />
            <text x={padL - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#5A6B69">
              G{g}
            </text>
          </g>
        );
      })}

      {/* Referable threshold label */}
      <text x={W - padR} y={refY - 4} textAnchor="end" fontSize="8.5" fill="#DC2626" fontWeight="600">
        Referable (≥G2)
      </text>

      {/* Trend line */}
      {graded.length > 1 && (
        <polyline
          fill="none"
          stroke="#004643"
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={points}
        />
      )}

      {/* Visit nodes */}
      {graded.map((v, i) => {
        const cx = getX(i);
        const cy = getY(v.effective_grade);
        const isRef = v.effective_grade >= 2;
        return (
          <g key={v.screening_id}>
            <circle
              cx={cx}
              cy={cy}
              r="5"
              fill={isRef ? "#DC2626" : "#059669"}
              stroke="#FFFFFF"
              strokeWidth="1.8"
            >
              <title>
                {`#${v.screening_id} (${v.eye_side}): Grade ${v.effective_grade} — ${v.effective_label}`}
              </title>
            </circle>
            <text x={cx} y={H - 10} textAnchor="middle" fontSize="9" fill="#5A6B69">
              #{v.screening_id}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function LesionBurdenChart({ visits }) {
  const segmented = visits.filter((v) => v.lesion_breakdown !== null);
  if (segmented.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-xs text-muted bg-sand/30 rounded-xl border border-dashed border-sand-border">
        No U-Net lesion segmentation data recorded yet for these visits.
      </div>
    );
  }

  const W = 380;
  const H = 190;
  const padL = 40;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxTotal = Math.max(1, ...segmented.map((v) => v.total_lesion_pct || 0));
  const barSlot = plotW / segmented.length;
  const barW = Math.min(34, Math.max(12, barSlot * 0.55));

  const layers = [
    { key: "MA", color: "#EF4444", name: "MA" },
    { key: "HE", color: "#F97316", name: "HE" },
    { key: "EX", color: "#EAB308", name: "EX" },
    { key: "SE", color: "#06B6D4", name: "SE" },
  ];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-48">
      {[0, 0.5, 1].map((frac) => {
        const y = padT + (1 - frac) * plotH;
        const val = (maxTotal * frac).toFixed(1);
        return (
          <g key={frac}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#E5E0D5" strokeWidth="1" />
            <text x={padL - 6} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#5A6B69">
              {val}%
            </text>
          </g>
        );
      })}

      {segmented.map((v, i) => {
        const cx = padL + i * barSlot + barSlot / 2;
        let currentTop = padT + plotH;

        return (
          <g key={v.screening_id}>
            {layers.map((layer) => {
              const val = v.lesion_breakdown[layer.key] || 0;
              const segH = (val / maxTotal) * plotH;
              if (segH <= 0) return null;
              const y = currentTop - segH;
              currentTop = y;
              return (
                <rect
                  key={layer.key}
                  x={cx - barW / 2}
                  y={y}
                  width={barW}
                  height={Math.max(segH, 1.5)}
                  fill={layer.color}
                  rx="1.5"
                >
                  <title>{`#${v.screening_id} ${layer.name}: ${val}%`}</title>
                </rect>
              );
            })}
            <text x={cx} y={H - 10} textAnchor="middle" fontSize="9" fill="#5A6B69">
              #{v.screening_id}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function PatientsPage() {
  const { user } = useAuth();
  const isResearcher = user?.role === "researcher";
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    age: "",
    sex: "Male",
    contact_info: "",
    notes: "",
  });

  // Longitudinal Progression Modal State
  const [progression, setProgression] = useState(null);
  const [loadingProg, setLoadingProg] = useState(false);
  const [eyeFilter, setEyeFilter] = useState("ALL");

  const fetchPatients = async (q = "") => {
    try {
      const { data } = await api.get("/patients", { params: q ? { search: q } : {} });
      setPatients(data);
    } catch {
      setPatients([]);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    await api.post("/patients", {
      ...form,
      age: form.age ? Number(form.age) : null,
    });
    setForm({ full_name: "", age: "", sex: "Male", contact_info: "", notes: "" });
    setShowModal(false);
    fetchPatients(search);
  };

  const openProgression = async (patientId) => {
    setLoadingProg(true);
    setEyeFilter("ALL");
    setProgression(null);
    try {
      const { data } = await api.get(`/patients/${patientId}/progression`);
      setProgression(data);
    } catch {
      setProgression(null);
    } finally {
      setLoadingProg(false);
    }
  };

  // Dynamic eye-filtered progression metrics
  const filteredVisits = (progression?.visits || []).filter((v) =>
    eyeFilter === "ALL" ? true : v.eye_side === eyeFilter
  );
  const gradedFiltered = filteredVisits.filter(
    (v) => v.effective_grade !== null && v.effective_grade !== undefined
  );
  const latestVisit = gradedFiltered[gradedFiltered.length - 1] || null;
  const firstVisit = gradedFiltered[0] || null;

  let trendLabel = "No Data";
  let trendDelta = 0;
  if (gradedFiltered.length >= 2) {
    trendDelta = latestVisit.effective_grade - firstVisit.effective_grade;
    trendLabel = trendDelta > 0 ? "Progressed" : trendDelta < 0 ? "Improved" : "Stable";
  } else if (gradedFiltered.length === 1) {
    trendLabel = "Baseline";
  }

  const latestSegVisit = [...filteredVisits].reverse().find((v) => v.total_lesion_pct !== null);

  const trendBadgeStyle = (t) => {
    if (t === "Progressed") return "bg-red-100 text-red-800 border-red-200";
    if (t === "Improved") return "bg-emerald-100 text-emerald-800 border-emerald-200";
    if (t === "Stable") return "bg-cyprus/10 text-cyprus border-cyprus/20";
    return "bg-sand text-muted border-sand-border";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Patient Management</h1>
          <p className="text-sm text-muted">
            Register patients and track longitudinal Diabetic Retinopathy progression across repeat visits
          </p>
        </div>
        {!isResearcher && (
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-cyprus hover:bg-cyprus-dark text-white text-sm font-medium rounded-xl transition cursor-pointer"
          >
            <UserPlus className="w-4 h-4" /> Add Patient
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-muted absolute left-3.5 top-3" />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            fetchPatients(e.target.value);
          }}
          placeholder="Search by name or Patient ID (e.g. RR-...)"
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-sand-border bg-white text-sm"
        />
      </div>

      {/* Patients Table */}
      <div className="bg-white rounded-2xl border border-sand-border overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-sand/60 border-b border-sand-border text-xs uppercase text-muted">
            <tr>
              <th className="px-5 py-3.5">Patient ID</th>
              <th className="px-5 py-3.5">Full Name</th>
              <th className="px-5 py-3.5">Age / Sex</th>
              <th className="px-5 py-3.5">Contact</th>
              <th className="px-5 py-3.5">Notes</th>
              <th className="px-5 py-3.5 text-right">Longitudinal Tracking</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-border">
            {patients.length === 0 ? (
              <tr>
                <td colSpan="6" className="px-5 py-10 text-center text-muted">
                  No patients found. {!isResearcher && <>Click <strong>Add Patient</strong> to register one.</>}
                </td>
              </tr>
            ) : (
              patients.map((p) => (
                <tr key={p.id} className="hover:bg-sand/30">
                  <td className="px-5 py-3.5 font-mono text-xs font-semibold text-cyprus">
                    {p.patient_identifier}
                  </td>
                  <td className="px-5 py-3.5 font-medium text-ink">{p.full_name}</td>
                  <td className="px-5 py-3.5 text-muted">
                    {p.age ?? "—"} / {p.sex ?? "—"}
                  </td>
                  <td className="px-5 py-3.5 text-muted">{p.contact_info || "—"}</td>
                  <td className="px-5 py-3.5 text-muted truncate max-w-xs">{p.notes || "—"}</td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      onClick={() => openProgression(p.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sand/70 hover:bg-cyprus hover:text-white text-cyprus text-xs font-semibold transition cursor-pointer"
                    >
                      <TrendingUp className="w-3.5 h-3.5" /> Progression
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Longitudinal Progression Modal */}
      {(loadingProg || progression) && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-sand-border max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            {loadingProg ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-sm text-muted">
                <Loader2 className="w-6 h-6 animate-spin text-cyprus" />
                Loading longitudinal screening history...
              </div>
            ) : (
              <>
                {/* Modal Header */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sand-border pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Activity className="w-5 h-5 text-cyprus" />
                      <h2 className="text-lg font-bold text-ink">
                        Longitudinal DR Progression — {progression.patient.full_name}
                      </h2>
                    </div>
                    <p className="text-xs text-muted mt-0.5">
                      ID: <span className="font-mono font-semibold">{progression.patient.patient_identifier}</span> •{" "}
                      {progression.patient.age ?? "—"} / {progression.patient.sex ?? "—"}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1 bg-sand/60 p-1 rounded-xl text-xs">
                      {[
                        { id: "ALL", label: "All Eyes" },
                        { id: "OD", label: "OD (Right)" },
                        { id: "OS", label: "OS (Left)" },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          onClick={() => setEyeFilter(tab.id)}
                          className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                            eyeFilter === tab.id
                              ? "bg-cyprus text-white"
                              : "text-muted hover:text-ink"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <button
                      onClick={() => setProgression(null)}
                      className="text-muted hover:text-ink p-1 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-sand/40 border border-sand-border">
                    <p className="text-[11px] uppercase text-muted font-medium">Visits Shown</p>
                    <p className="text-xl font-bold text-ink mt-1">{filteredVisits.length}</p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-sand/40 border border-sand-border">
                    <p className="text-[11px] uppercase text-muted font-medium">Latest Grade</p>
                    <p className="text-base font-bold text-cyprus mt-1">
                      {latestVisit ? `Grade ${latestVisit.effective_grade} — ${latestVisit.effective_label}` : "—"}
                    </p>
                  </div>

                  <div className={`p-3.5 rounded-xl border ${trendBadgeStyle(trendLabel)}`}>
                    <p className="text-[11px] uppercase font-medium opacity-80">Disease Trend</p>
                    <p className="text-lg font-bold mt-1">
                      {trendLabel}
                      {gradedFiltered.length >= 2 && trendDelta !== 0
                        ? ` (${trendDelta > 0 ? "+" : ""}${trendDelta})`
                        : ""}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-sand/40 border border-sand-border">
                    <p className="text-[11px] uppercase text-muted font-medium">Latest Lesion Burden</p>
                    <p className="text-xl font-bold text-ink mt-1 font-mono">
                      {latestSegVisit ? `${latestSegVisit.total_lesion_pct}%` : "N/A"}
                    </p>
                  </div>
                </div>

                {/* Charts */}
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-sand-border bg-white space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-cyprus">
                      ICDR Severity Trajectory (Grades 0–4)
                    </h3>
                    <GradeProgressionChart visits={filteredVisits} />
                  </div>

                  <div className="p-4 rounded-xl border border-sand-border bg-white space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-cyprus">
                        U-Net Lesion Area % Over Visits
                      </h3>
                      <div className="flex items-center gap-2 text-[10px] text-muted">
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" />MA</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-500" />HE</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-yellow-400" />EX</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-cyan-400" />SE</span>
                      </div>
                    </div>
                    <LesionBurdenChart visits={filteredVisits} />
                  </div>
                </div>

                {/* Chronological Visits Table */}
                <div className="rounded-xl border border-sand-border overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-sand/60 border-b border-sand-border uppercase text-muted">
                      <tr>
                        <th className="px-4 py-2.5">Screening</th>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Eye</th>
                        <th className="px-4 py-2.5">Clinical Grade</th>
                        <th className="px-4 py-2.5">Triage</th>
                        <th className="px-4 py-2.5">Lesion Area</th>
                        <th className="px-4 py-2.5 text-right">Report</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sand-border">
                      {filteredVisits.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="px-4 py-6 text-center text-muted">
                            No screenings found for this eye filter.
                          </td>
                        </tr>
                      ) : (
                        [...filteredVisits].reverse().map((v) => (
                          <tr key={v.screening_id} className="hover:bg-sand/30">
                            <td className="px-4 py-2.5 font-mono font-semibold text-cyprus">
                              #{v.screening_id}
                            </td>
                            <td className="px-4 py-2.5 text-muted">
                              {v.created_at ? new Date(v.created_at).toLocaleDateString() : "—"}
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sand text-ink font-medium">
                                <Eye className="w-3 h-3 text-cyprus" />
                                {v.eye_side}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-medium text-ink">
                              <div className="flex items-center gap-1.5">
                                <span>
                                  G{v.effective_grade} — {v.effective_label}
                                </span>
                                {v.review_status !== "Pending" && (
                                  <span
                                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                      v.review_status === "Confirmed"
                                        ? "bg-emerald-100 text-emerald-800"
                                        : "bg-amber-100 text-amber-900"
                                    }`}
                                  >
                                    <UserCheck className="w-2.5 h-2.5" />
                                    {v.review_status}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  v.referable_status === "Referable"
                                    ? "bg-red-100 text-red-700"
                                    : "bg-emerald-100 text-emerald-700"
                                }`}
                              >
                                {v.referable_status}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-muted">
                              {v.total_lesion_pct !== null ? `${v.total_lesion_pct}%` : "—"}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <Link
                                to={`/screening/${v.screening_id}/results`}
                                onClick={() => setProgression(null)}
                                className="inline-flex items-center gap-1 text-cyprus font-semibold hover:underline"
                              >
                                Open <ExternalLink className="w-3 h-3" />
                              </Link>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Add Patient Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-sand-border max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-ink">Register New Patient</h2>
              <button onClick={() => setShowModal(false)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  placeholder="Age"
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border text-sm"
                />
                <select
                  value={form.sex}
                  onChange={(e) => setForm({ ...form, sex: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border text-sm"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <input
                type="text"
                placeholder="Contact Number"
                value={form.contact_info}
                onChange={(e) => setForm({ ...form, contact_info: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border text-sm"
              />
              <textarea
                rows={2}
                placeholder="Clinical Notes (e.g. Diabetes duration, HbA1c)"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-cyprus hover:bg-cyprus-dark text-white font-medium rounded-xl cursor-pointer"
              >
                Save Patient
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}