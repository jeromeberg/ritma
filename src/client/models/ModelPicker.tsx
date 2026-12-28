import { useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../api.ts";
import { CONTROL } from "../ui/Field.tsx";
import { Icon } from "../ui/Icon.tsx";
import { useLoaded } from "../useLoaded.ts";
import { type Fallback, isOffered } from "./modelChoices.ts";
import { ModelDialog } from "./ModelDialog.tsx";
import { usableModels } from "./providerModels.ts";

type Props = { value: string | null; fallback: Fallback; onChange: (model: string | null) => void };

const loadModels = async () => usableModels(await api.connections());

export function ModelPicker({ value, fallback, onChange }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const { data: providers, error } = useLoaded(loadModels, undefined);
  const isUnavailable = value !== null && providers !== undefined && !isOffered(providers, value);
  const choose = (model: string | null) => {
    setIsOpen(false);
    if (model !== value) onChange(model);
  };
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        title={value ?? `${fallback.label}${fallback.model ? ` (${fallback.model})` : ""}`}
        onClick={() => setIsOpen(true)}
        className={`${CONTROL} flex items-center gap-2 text-left max-md:min-h-10`}
      >
        <span className="min-w-0 flex-1 truncate contain-inline-size">
          {value ?? fallback.label}
          {value === null && fallback.model && <span className="text-muted"> ({fallback.model})</span>}
        </span>
        {isUnavailable && <span className="shrink-0 text-xs text-attention">Not available</span>}
        <Icon name="chevronDown" className="size-4 text-muted" />
      </button>
      {isOpen &&
        createPortal(
          <ModelDialog
            value={value}
            fallback={fallback}
            providers={providers}
            error={error}
            onChoose={choose}
            onClose={() => setIsOpen(false)}
          />,
          document.body,
        )}
    </>
  );
}
