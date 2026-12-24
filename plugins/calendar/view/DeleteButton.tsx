import { useState } from "react";

type Props = { label: string; question: string; isBusy: boolean; onDelete: () => void };

export function DeleteButton({ label, question, isBusy, onDelete }: Props) {
  const [isAsking, setIsAsking] = useState(false);
  return (
    <button
      type="button"
      className="destructive aside"
      disabled={isBusy}
      onClick={isAsking ? onDelete : () => setIsAsking(true)}
      onBlur={() => setIsAsking(false)}
    >
      {isAsking ? question : label}
    </button>
  );
}
