import type { PluginDraft, PluginManifest } from "../../shared/plugins.ts";
import { FactList } from "./FactList.tsx";
import { type Fact, factsOf } from "./pluginFacts.ts";

const originOf = ({ version, author, website }: PluginManifest): Fact[] => [
  { label: "Version", text: version ?? "None" },
  { label: "Stated author", text: author ?? "None" },
  { label: "Website", text: website ?? "None" },
];

const profileOf = ({ name, description, icon }: PluginManifest): Fact[] => [
  { label: "Name", text: name },
  { label: "Description", text: description || "None" },
  { label: "Picture", text: icon },
];

export function DraftFacts({ draft: { manifest, installed } }: { draft: PluginDraft }) {
  const previous = installed
    ? new Map(
        [...profileOf(installed), ...originOf(installed), ...factsOf(installed)].map(({ label, text }) => [
          label,
          text,
        ]),
      )
    : undefined;
  const changedProfile = profileOf(manifest).filter(
    ({ label, text }) => previous !== undefined && previous.get(label) !== text,
  );
  return <FactList facts={[...changedProfile, ...originOf(manifest), ...factsOf(manifest)]} previous={previous} />;
}
