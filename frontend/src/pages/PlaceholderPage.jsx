export default function PlaceholderPage({ title, phase, description }) {
  return (
    <div className="bg-white rounded-2xl border border-sand-border p-8">
      <span className="inline-block px-3 py-1 rounded-full bg-sage text-cyprus text-xs font-semibold mb-3">
        {phase}
      </span>
      <h1 className="text-2xl font-bold text-ink">{title}</h1>
      <p className="text-sm text-muted mt-2 max-w-2xl">{description}</p>
    </div>
  );
}