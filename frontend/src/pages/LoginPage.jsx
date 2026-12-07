import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, AlertCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.detail || "Login failed. Check credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-sand grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-cyprus text-sand p-12">
        <Link to="/" className="flex items-center gap-3">
          <div className="p-2.5 bg-sand text-cyprus rounded-xl">
            <Eye className="w-6 h-6" />
          </div>
          <div>
            <span className="font-bold text-xl block leading-none">RetinaRakshak AI</span>
            <span className="text-xs text-sand/70 uppercase tracking-widest">
              Diabetic Retinopathy Screening
            </span>
          </div>
        </Link>

        <div>
          <h2 className="text-3xl font-bold leading-snug">
            Explainable, uncertainty-aware retinal screening at your fingertips.
          </h2>
          <p className="mt-4 text-sand/80 text-sm leading-relaxed">
            Sign in with your authorized clinician, technician, or administrator account.
          </p>
        </div>

        <p className="text-xs text-sand/60">Research &amp; clinical decision-support platform.</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-sand-border p-8 shadow-xs">
          <h1 className="text-2xl font-bold text-ink">Sign In</h1>
          <p className="text-sm text-muted mt-1">Access your RetinaRakshak AI workspace</p>

          {error && (
            <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="doctor@retinarakshak.ai"
                className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border bg-sand/30 focus:outline-none focus:ring-2 focus:ring-cyprus/30 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border bg-sand/30 focus:outline-none focus:ring-2 focus:ring-cyprus/30 text-sm pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-muted hover:text-ink cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-cyprus hover:bg-cyprus-dark text-white font-medium rounded-xl transition cursor-pointer disabled:opacity-50"
            >
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="mt-6 text-sm text-center text-muted">
            Need an account?{" "}
            <Link to="/register" className="text-cyprus font-semibold hover:underline">
              Register here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}