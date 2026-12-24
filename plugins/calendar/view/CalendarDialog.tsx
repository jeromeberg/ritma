import { type CSSProperties, useState } from "react";
import { Dialog } from "../../common/view/Dialog.tsx";
import type { Agent } from "../../common/view/host.ts";
import { useAction } from "../../common/view/useAction.ts";
import { COLORS } from "../shared/colors.ts";
import type { Access, CalendarEntry } from "../shared/protocol.ts";
import type { Api } from "./api.ts";
import { DeleteButton } from "./DeleteButton.tsx";

type Props = {
  api: Api;
  agents: Agent[];
  calendar?: CalendarEntry;
  count: number;
  onDone: () => void;
  onClose: () => void;
};

const everyAgent = (agents: Agent[]): Record<string, Access> =>
  Object.fromEntries(agents.map(({ id }) => [id, "edit" as const]));

export function CalendarDialog({ api, agents, calendar, count, onDone, onClose }: Props) {
  const [name, setName] = useState(calendar?.name ?? "");
  const [color, setColor] = useState(calendar?.color ?? COLORS[count % COLORS.length]!);
  const [access, setAccess] = useState(calendar?.access ?? everyAgent(agents));
  const { isBusy, error, run } = useAction();
  const isRemote = Boolean(calendar?.account);
  const colors =
    COLORS.includes(color) || COLORS.includes(calendar?.color ?? COLORS[0]!) ? COLORS : [calendar!.color, ...COLORS];
  const save = () =>
    run(async () => {
      await api.saveCalendar({ ...(calendar ? { id: calendar.id } : {}), name, color, access });
      onDone();
    });
  const remove = () =>
    run(async () => {
      await api.removeCalendar(calendar!.id);
      onDone();
    });
  const choose = (agent: string, chosen: string) => {
    const { [agent]: _, ...others } = access;
    setAccess(chosen === "none" ? others : { ...others, [agent]: chosen as Access });
  };
  return (
    <Dialog
      title={calendar ? calendar.name : "New calendar"}
      confirmLabel={calendar ? "Save" : "Create"}
      error={error}
      isBusy={isBusy}
      onConfirm={save}
      onClose={onClose}
      aside={
        calendar &&
        !isRemote && (
          <DeleteButton label="Delete" question="Delete with all events?" isBusy={isBusy} onDelete={remove} />
        )
      }
    >
      {!isRemote && (
        <label>
          Name
          <input value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
        </label>
      )}
      <div className="colors" role="radiogroup" aria-label="Colour">
        {colors.map((each) => (
          <button
            key={each}
            type="button"
            role="radio"
            aria-checked={each === color}
            aria-label={each}
            style={{ "--color": each } as CSSProperties}
            onClick={() => setColor(each)}
          />
        ))}
      </div>
      <fieldset className="access">
        <legend>Agents</legend>
        {agents.length === 0 && (
          <p className="hint">No agent uses this plugin yet. Turn it on for an agent on the Plugins page.</p>
        )}
        {agents.map(({ id, name }) => (
          <label key={id}>
            <span>{name}</span>
            <select value={access[id] ?? "none"} onChange={(event) => choose(id, event.target.value)}>
              <option value="none">No access</option>
              <option value="view">Can view</option>
              <option value="edit">Can view and change</option>
            </select>
          </label>
        ))}
      </fieldset>
    </Dialog>
  );
}
