type Props = { label: string; used: number; limit: number; text: string };

const NEARLY_FULL = 0.9;

export function Gauge({ label, used, limit, text }: Props) {
  const share = Math.min(1, limit > 0 ? used / limit : 0);
  return (
    <div className="grid gap-1.5">
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        aria-valuetext={text}
        className="h-1.5 overflow-hidden rounded-full bg-ink/10"
      >
        <div
          className={`h-full rounded-full ${share >= NEARLY_FULL ? "bg-attention" : "bg-tone-solid"}`}
          style={{ width: `${share * 100}%` }}
        />
      </div>
      <span className="text-xs text-muted">{text}</span>
    </div>
  );
}
