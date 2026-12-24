export function Icon({ drawing }: { drawing: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="icon">
      <path d={drawing} />
    </svg>
  );
}
