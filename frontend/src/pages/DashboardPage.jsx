import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  ScanEye,
  CalendarCheck,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Plus,
  UserPlus,
  History,
} from "lucide-react";
import api from "../services/api";
import StatCard from "../components/StatCard";
import MedicalDisclaimer from "../components/MedicalDisclaimer";

export default function DashboardPage() {
  const [stats, setStats] = useState({
    total_patients: 0,
    total_screenings: 0,
    screenings_today: 0,
    referable_cases: 0,
    non_referable_cases: 0,
    needs_review: 0,
  });

  useEffect(() => {
    api.get("/dashboard/summary").then((res) => setStats(res.data)).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Clinical Dashboard</h1>
          <p className="text-sm text-muted">
            Live overview of diabetic retinopathy screenings and triage status
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/patients"
            className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-sage/40 text-cyprus border border-sand-border text-sm font-medium rounded-xl transition"
          >
            <UserPlus className="w-4 h-4" /> Add Patient
          </Link>
          <Link
            to="/screening/new"
            className="inline-flex items-center gap-2 px-4 py-2 bg-cyprus hover:bg-cyprus-dark text-white text-sm font-medium rounded-xl transition"
          >
            <Plus className="w-4 h-4" /> New Screening
          </Link>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard title="Total Patients" value={stats.total_patients} subtitle="Registered in database" icon={Users} tone="cyprus" />
        <StatCard title="Total Screenings" value={stats.total_screenings} subtitle="Completed retinal analyses" icon={ScanEye} tone="cyprus" />
        <StatCard title="Screenings Today" value={stats.screenings_today} subtitle="Processed in last 24h" icon={CalendarCheck} tone="cyprus" />
        <StatCard title="Referable DR Cases" value={stats.referable_cases} subtitle="Grades 2–4 flagged" icon={AlertTriangle} tone="red" />
        <StatCard title="Non-Referable Cases" value={stats.non_referable_cases} subtitle="Grades 0–1" icon={CheckCircle2} tone="green" />
        <StatCard title="Needs Review" value={stats.needs_review} subtitle="High uncertainty / poor IQA" icon={HelpCircle} tone="amber" />
      </div>

      <div className="bg-white rounded-2xl border border-sand-border p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-ink">Recent Screenings</h2>
          <Link
            to="/screening/history"
            className="text-xs font-medium text-cyprus hover:underline flex items-center gap-1"
          >
            <History className="w-3.5 h-3.5" /> View Full History
          </Link>
        </div>
        <div className="py-10 text-center border border-dashed border-sand-border rounded-xl bg-sand/30">
          <ScanEye className="w-8 h-8 text-muted mx-auto mb-2" />
          <p className="text-sm font-medium text-ink">No retinal screenings uploaded yet</p>
          <p className="text-xs text-muted mt-1">
            Upload &amp; Image Quality Assessment will be wired in Phase 4.
          </p>
        </div>
      </div>

      <MedicalDisclaimer compact />
    </div>
  );
}