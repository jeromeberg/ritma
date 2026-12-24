import { type FormEvent, useState } from "react";
import { ICONS } from "../../shared/icons.ts";
import type { ConnectorSummary } from "../../shared/connectors.ts";
import { slugFrom } from "../../shared/slug.ts";
import type { SecretState } from "../../shared/types.ts";
import { api } from "../api.ts";
import { IconTile } from "../IconTile.tsx";
import { credentialsOf } from "../servers/serverFacts.ts";
import { Button } from "../ui/Button.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { Field, Input } from "../ui/Field.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { PictureChoices } from "../ui/PictureChoices.tsx";
import { useAction } from "../useAction.ts";
import { ProgramFields, ServiceFields } from "./ConnectionFields.tsx";
import { CredentialFields } from "./CredentialFields.tsx";
import { assignVariables, newCredential } from "./credentials.ts";
import { type ConnectorForm, emptyForm, toForm, toSettings } from "./connectorForm.ts";

export type ConnectorToEdit = ConnectorSummary | "service" | "program";
type Props = {
  editing: ConnectorToEdit;
  takenIds: string[];
  secrets: SecretState[];
  onSaved: () => void;
  onClose: () => void;
};
type FieldProps = { form: ConnectorForm; onChange: (values: Partial<ConnectorForm>) => void };

const TITLES = { service: "Connect a service", program: "Add a program" };

function ProfileFields({ form, onChange }: FieldProps) {
  return (
    <>
      <Field label="Name">
        <Input
          required
          data-autofocus
          maxLength={60}
          placeholder="Notes"
          value={form.name}
          onChange={(event) => onChange({ name: event.target.value })}
        />
      </Field>
      <Field label="Description">
        <Input
          maxLength={300}
          placeholder="Read and write notes"
          value={form.description}
          onChange={(event) => onChange({ description: event.target.value })}
        />
      </Field>
      <PictureChoices legend="Picture" options={ICONS} value={form.icon} onChange={(icon) => onChange({ icon })}>
        {(icon) => <IconTile icon={icon} />}
      </PictureChoices>
    </>
  );
}

export function ConnectorDialog({ editing, takenIds, secrets, onSaved, onClose }: Props) {
  const existing = typeof editing === "string" ? undefined : editing;
  const [form, setForm] = useState(() =>
    typeof editing === "string" ? emptyForm(editing === "program" ? "local" : "http") : toForm(editing),
  );
  const [credentials, setCredentials] = useState(() =>
    Object.entries(credentialsOf(existing?.server)).map(([target, variable]) => newCredential(target, variable)),
  );
  const [savedId, setSavedId] = useState(existing?.id);
  const { busy, error, run } = useAction();
  const change = (values: Partial<ConnectorForm>) => setForm({ ...form, ...values });
  const isProgram = form.type === "local";

  const save = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const id = savedId ?? slugFrom(form.name);
      if (!id) throw new Error("Use letters or digits in the name");
      if (!savedId && takenIds.includes(id))
        throw new Error("A connector or plugin already has this name. Choose another one.");
      const assigned = assignVariables(credentials, id);
      await api.saveConnector(
        id,
        toSettings(form, existing, Object.fromEntries(assigned.map(({ target, variable }) => [target, variable]))),
      );
      setSavedId(id);
      setCredentials(assigned);
      for (const { variable, value } of assigned) if (value) await api.setSecret(variable, value);
      onSaved();
      onClose();
    });
  };

  return (
    <Dialog title={typeof editing === "string" ? TITLES[editing] : `Edit ${editing.name}`} onClose={onClose}>
      <form onSubmit={save} className="grid gap-5">
        <ProfileFields form={form} onChange={change} />
        {isProgram ? <ProgramFields form={form} onChange={change} /> : <ServiceFields form={form} onChange={change} />}
        <CredentialFields isRemote={!isProgram} credentials={credentials} secrets={secrets} onChange={setCredentials} />
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy || !form.name.trim()}>
            {existing ? "Save changes" : "Add connector"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
