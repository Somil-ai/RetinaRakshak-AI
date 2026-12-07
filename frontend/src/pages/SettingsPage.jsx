import { useState } from "react";
import { User, Lock, CheckCircle2, AlertCircle } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

export default function SettingsPage() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [status, setStatus] = useState({ type: "", msg: "" });
  const [saving, setSaving] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatus({ type: "", msg: "" });
    try {
      const { data } = await api.put("/auth/password", {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setStatus({ type: "success", msg: data.message });
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      setStatus({
        type: "error",
        msg: err.response?.data?.detail || "Failed to update password.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-ink">Profile &amp; Settings</h1>
        <p className="text-sm text-muted">Manage your RetinaRakshak AI account and security</p>
      </div>

      {/* Profile Card */}
      <div className="bg-white rounded-2xl border border-sand-border p-6 space-y-4">
        <div className="flex items-center gap-2 text-cyprus font-semibold text-sm">
          <User className="w-4 h-4" /> Account Information
        </div>
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-xs text-muted block">Full Name</span>
            <strong className="text-ink">{user?.full_name}</strong>
          </div>
          <div>
            <span className="text-xs text-muted block">Email</span>
            <strong className="text-ink">{user?.email}</strong>
          </div>
          <div>
            <span className="text-xs text-muted block">Assigned Role</span>
            <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full bg-sage text-cyprus text-xs font-semibold capitalize">
              {user?.role}
            </span>
          </div>
        </div>
      </div>

      {/* Change Password Card */}
      <div className="bg-white rounded-2xl border border-sand-border p-6 space-y-4">
        <div className="flex items-center gap-2 text-cyprus font-semibold text-sm">
          <Lock className="w-4 h-4" /> Change Password
        </div>

        {status.msg && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              status.type === "success"
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-red-50 text-red-700 border border-red-200"
            }`}
          >
            {status.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {status.msg}
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border bg-sand/30 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border bg-sand/30 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-cyprus hover:bg-cyprus-dark text-white text-sm font-medium rounded-xl transition cursor-pointer disabled:opacity-50"
          >
            {saving ? "Updating..." : "Update Password"}
          </button>
        </form>
      </div>
    </div>
  );
}