import type { Fact } from "./pluginFacts.ts";

export function FactList({ facts, previous }: { facts: Fact[]; previous?: Map<string, string> }) {
  const hasChanged = ({ label, text }: Fact) => previous !== undefined && previous.get(label) !== text;
  return (
    <dl className="grid grid-cols-[8rem_minmax(0,1fr)] max-md:grid-cols-1">
      {facts.map((fact) => (
        <div
          key={fact.label}
          className={`col-span-full grid grid-cols-subgrid gap-x-4 rounded-lg px-3 py-2 ${fact.isNotable || hasChanged(fact) ? "bg-attention-soft" : ""}`}
        >
          <dt className="text-muted">{fact.label}</dt>
          <dd className="wrap-anywhere">
            {fact.text}
            {hasChanged(fact) && (
              <span className="block text-xs text-attention">
                Changed. Before: {previous?.get(fact.label) ?? "None"}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
