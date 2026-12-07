export default function StatCard({ title, value, subtitle, icon: Icon, tone = "cyprus" }) {
  const toneStyles = {
    cyprus: "bg-sage text-cyprus",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    red: "bg-red-50 text-red-700",
  };

  return (
    <div className="bg-white rounded-2xl border border-sand-border p-5 shadow-xs hover:shadow-sm transition">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-muted uppercase tracking-wider">
            {title}
          </p>
          <p className="mt-2 text-3xl font-bold text-ink">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-muted">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`p-2.5 rounded-xl ${toneStyles[tone] || toneStyles.cyprus}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
    </div>
  );
}