function lookOf(line: string): string {
  if (/^(\+\+\+|---|diff |index |@@)/.test(line)) return "text-muted";
  if (line.startsWith("+")) return "text-success";
  return line.startsWith("-") ? "text-danger" : "";
}

export function Difference({ text }: { text: string }) {
  return (
    <pre className="max-h-[50vh] overflow-auto rounded-lg bg-sunken p-3">
      {text.split("\n").map((line, index) => (
        <span key={index} className={lookOf(line)}>
          {line}
          {"\n"}
        </span>
      ))}
    </pre>
  );
}
