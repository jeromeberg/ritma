import type { ReactNode } from "react";
import type { GeneralOptions } from "../../shared/types.ts";
import { api } from "../api.ts";
import { AutoSaveStatus } from "../ui/AutoSaveStatus.tsx";
import { LoadingNote } from "../ui/Notes.tsx";
import { useAutoSave } from "../useAutoSave.ts";

export type OptionsFields = { options: GeneralOptions; change: (options: Partial<GeneralOptions>) => void };

const SOURCE = { load: api.generalOptions, save: api.changeGeneralOptions };

export function OptionsForm({ children }: { children: (fields: OptionsFields) => ReactNode }) {
  const { values: options, change, error, note } = useAutoSave<GeneralOptions>(SOURCE, undefined);
  if (!options) return <LoadingNote error={error} />;
  return (
    <div className="grid gap-3">
      {children({ options, change })}
      <AutoSaveStatus error={error} note={note} />
    </div>
  );
}
