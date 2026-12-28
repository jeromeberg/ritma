import { useState } from "react";
import { FinderDialog } from "../ui/FinderDialog.tsx";
import { Icon } from "../ui/Icon.tsx";
import { choiceKey, type Fallback, modelChoices } from "./modelChoices.ts";
import type { ProviderModels } from "./providerModels.ts";

type Props = {
  value: string | null;
  fallback: Fallback;
  providers: ProviderModels[] | undefined;
  error: string;
  onChoose: (model: string | null) => void;
  onClose: () => void;
};

export function ModelDialog({ value, fallback, providers, error, onChoose, onClose }: Props) {
  const [query, setQuery] = useState("");
  return (
    <FinderDialog
      label="Choose a model"
      placeholder="Search models and providers"
      query={query}
      onQuery={setQuery}
      groups={providers ? modelChoices(query, { value, fallback, providers }) : []}
      initialKey={choiceKey(value)}
      isWaiting={!providers && !error}
      error={error}
      onChoose={({ model }) => onChoose(model)}
      onClose={onClose}
    >
      {({ model, label, detail }) => (
        <>
          <span className="min-w-0 flex-1 wrap-anywhere">
            {label}
            {detail && <span className="block text-xs text-muted">{detail}</span>}
          </span>
          {model === value && <Icon name="check" className="size-4 text-tone" />}
        </>
      )}
    </FinderDialog>
  );
}
