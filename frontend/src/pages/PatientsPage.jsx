import { useEffect, useState } from "react";
import { Search, UserPlus, X } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Patient Management</h1>
          <p className="text-sm text-muted">Register and manage patients for DR screening</p>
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
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-border">
            {patients.length === 0 ? (
              <tr>
                <td colSpan="5" className="px-5 py-10 text-center text-muted">
                  No patients found. Click <strong>Add Patient</strong> to register one.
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
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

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