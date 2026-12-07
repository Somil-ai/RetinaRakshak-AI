import { useEffect, useState } from "react";
import { ShieldAlert, Server, Cpu, HardDrive, Users, RefreshCw } from "lucide-react";
import api from "../services/api";

export default function AdminPage() {
  const [users, setUsers] = useState([]);
  const [health, setHealth] = useState(null);
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAdminData = async () => {
    setLoading(true);
    setForbidden(false);
    try {
      const [uRes, hRes] = await Promise.all([
        api.get("/admin/users"),
        api.get("/admin/system-health"),
      ]);
      setUsers(uRes.data);
      setHealth(hRes.data);
    } catch (err) {
      if (err.response?.status === 403) setForbidden(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const handleToggleUser = async (id) => {
    try {
      await api.patch(`/admin/users/${id}/toggle`);
      loadAdminData();
    } catch (err) {
      alert(err.response?.data?.detail || "Action failed.");
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-muted">Loading admin console...</div>;
  }

  if (forbidden) {
    return (
      <div className="bg-white rounded-2xl border border-sand-border p-10 text-center max-w-lg mx-auto mt-10">
        <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-ink">Administrator Access Required</h2>
        <p className="text-sm text-muted mt-2">
          Your current account does not have <strong>admin</strong> privileges. Register or
          sign in with an Administrator role to manage users and monitor system health.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Admin Control Panel</h1>
          <p className="text-sm text-muted">
            User RBAC management, AI model status, and system health
          </p>
        </div>
        <button
          onClick={loadAdminData}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-sand-border text-cyprus text-sm font-medium hover:bg-sage/40 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {/* System Health Cards */}
      {health && (
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-sand-border p-5">
            <div className="flex items-center gap-2 text-cyprus font-semibold text-sm mb-2">
              <Server className="w-4 h-4" /> API &amp; Database
            </div>
            <p className="text-lg font-bold text-emerald-700">{health.api_status}</p>
            <p className="text-xs text-muted mt-1">
              {health.database_status} • {health.counts.screenings} screenings
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-sand-border p-5">
            <div className="flex items-center gap-2 text-cyprus font-semibold text-sm mb-2">
              <Cpu className="w-4 h-4" /> AI Model Registry
            </div>
            <p className="text-sm font-bold text-ink">{health.ai_model.version}</p>
            <p className="text-xs text-muted mt-1">{health.ai_model.status}</p>
          </div>

          <div className="bg-white rounded-2xl border border-sand-border p-5">
            <div className="flex items-center gap-2 text-cyprus font-semibold text-sm mb-2">
              <HardDrive className="w-4 h-4" /> Local Storage Usage
            </div>
            <p className="text-lg font-bold text-ink">
              {(
                health.storage_mb.uploads +
                health.storage_mb.processed_and_xai +
                health.storage_mb.reports
              ).toFixed(2)}{" "}
              MB
            </p>
            <p className="text-xs text-muted mt-1">
              Uploads: {health.storage_mb.uploads} MB • Reports: {health.storage_mb.reports} MB
            </p>
          </div>
        </div>
      )}

      {/* User Management Table */}
      <div className="bg-white rounded-2xl border border-sand-border overflow-x-auto">
        <div className="px-5 py-4 border-b border-sand-border flex items-center gap-2 font-semibold text-ink text-sm">
          <Users className="w-4 h-4 text-cyprus" /> Registered Users ({users.length})
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-sand/60 border-b border-sand-border text-xs uppercase text-muted">
            <tr>
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Role</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-border">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-sand/30">
                <td className="px-5 py-3.5 font-medium text-ink">{u.full_name}</td>
                <td className="px-5 py-3.5 text-muted">{u.email}</td>
                <td className="px-5 py-3.5 capitalize font-medium text-cyprus">{u.role}</td>
                <td className="px-5 py-3.5">
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      u.is_active
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    {u.is_active ? "Active" : "Deactivated"}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <button
                    onClick={() => handleToggleUser(u.id)}
                    className="px-3 py-1.5 rounded-lg border border-sand-border text-xs font-medium hover:bg-sand cursor-pointer"
                  >
                    {u.is_active ? "Deactivate" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}