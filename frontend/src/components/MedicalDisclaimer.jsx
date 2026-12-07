import { ShieldAlert } from "lucide-react";

export default function MedicalDisclaimer({ compact = false }) {
  return (
    <div
      className={`rounded-xl border border-amber-200 bg-amber-50/80 text-amber-900 flex items-start gap-3 ${
        compact ? "p-3 text-xs" : "p-4 text-sm"
      }`}
    >
      <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
      <p className="leading-relaxed">
        <strong className="font-semibold">Clinical Decision-Support Notice:</strong>{" "}
        RetinaRakshak AI is intended for research, educational, and screening-support
        purposes only. AI outputs do not constitute a definitive medical diagnosis and
        must be reviewed by a qualified ophthalmologist.
      </p>
    </div>
  );
}