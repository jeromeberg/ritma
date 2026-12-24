import { useState } from "react";
import { Difference } from "../Difference.tsx";
import { Button } from "../ui/Button.tsx";

const SHOWN_AT_FIRST = 60_000;

export function DraftDifference({ text, isUpdate }: { text: string; isUpdate: boolean }) {
  const [showsAll, setShowsAll] = useState(false);
  const isCut = !showsAll && text.length > SHOWN_AT_FIRST;
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <h2 className="text-base">{isUpdate ? "What changes" : "All of its code"}</h2>
      {text ? (
        <Difference text={isCut ? text.slice(0, SHOWN_AT_FIRST) : text} />
      ) : (
        <p className="text-muted">Nothing changes.</p>
      )}
      {isCut && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-attention">
            Only the beginning is shown, {SHOWN_AT_FIRST.toLocaleString()} of {text.length.toLocaleString()} characters.
          </p>
          <Button onClick={() => setShowsAll(true)}>Show all</Button>
        </div>
      )}
    </section>
  );
}
