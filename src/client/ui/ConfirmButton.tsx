import { useState } from "react";
import { Button } from "./Button.tsx";
import type { IconName } from "./Icon.tsx";

type Props = {
  label: string;
  fullLabel?: string;
  question: string;
  icon?: IconName;
  disabled?: boolean;
  onConfirm: () => void;
};

export function ConfirmButton({ label, fullLabel, question, icon, disabled, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <Button variant="danger" icon={icon} aria-label={fullLabel} disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  const confirm = () => {
    setAsking(false);
    onConfirm();
  };
  return (
    <span role="group" aria-label={question} className="inline-flex flex-wrap items-center gap-2">
      <span className="text-danger">{question}</span>
      <Button variant="danger" autoFocus aria-label={fullLabel} onClick={confirm}>
        {label}
      </Button>
      <Button variant="quiet" onClick={() => setAsking(false)}>
        Cancel
      </Button>
    </span>
  );
}
