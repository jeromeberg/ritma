import type { FormEvent, ReactNode } from "react";
import type { GeneralOptions } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorNote, LoadingNote } from "../ui/Notes.tsx";
import { useDraft } from "../useDraft.ts";

export type OptionsFields = { options: GeneralOptions; onChange: (options: GeneralOptions) => void };

const SOURCE = { load: api.generalOptions, save: api.changeGeneralOptions };

export function OptionsForm({ children }: { children: (fields: OptionsFields) => ReactNode }) {
  const { draft: options, change, save, isChanged, busy, error } = useDraft<GeneralOptions>(SOURCE, undefined);
  if (!options) return <LoadingNote error={error} />;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save();
  };
  return (
    <form onSubmit={submit}>
      {children({ options, onChange: change })}
      <div className="grid justify-items-start gap-3">
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" variant="primary" disabled={busy || !isChanged}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
