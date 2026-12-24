export function Arguments({ values }: { values: Record<string, unknown> }) {
  const entries = Object.entries(values);
  if (entries.length === 0) return <p className="text-muted">No arguments.</p>;
  return (
    <dl className="grid gap-2">
      {entries.map(([name, value]) => (
        <div key={name}>
          <dt className="text-xs text-muted">{name}</dt>
          <dd>
            <pre className="rounded-lg bg-sheet px-3 py-2">
              {typeof value === "string" ? value || "(empty)" : JSON.stringify(value, null, 2)}
            </pre>
          </dd>
        </div>
      ))}
    </dl>
  );
}
