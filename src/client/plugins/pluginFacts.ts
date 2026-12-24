import type { LocalServer } from "../../shared/mcpServers.ts";
import type { PluginManifest } from "../../shared/plugins.ts";
import { credentialsOf, describeNetwork, listOf } from "../servers/serverFacts.ts";

export type Fact = { label: string; text: string; isNotable?: boolean };

const fileTypes = (extensions: string[]) => listOf(extensions.map((extension) => `.${extension}`));

function describeKeys(server: LocalServer | undefined): string {
  const names = Object.keys(credentialsOf(server));
  return names.length === 0 ? "Needs no keys" : `Needs ${listOf(names)}`;
}

const describeProgram = (server: LocalServer | undefined) =>
  server ? [server.command, ...server.args].join(" ") : "Runs nothing in the background";

export const imageOf = (server: LocalServer | undefined): string | undefined => server?.image;

function imageFacts(server: LocalServer | undefined): Fact[] {
  if (!server) return [];
  const image = imageOf(server);
  return [
    { label: "Docker image", text: image ? `Its own, ${image}` : "The app's own", isNotable: image !== undefined },
  ];
}

function describeScreen({ page, opens }: PluginManifest): string {
  const parts = [...(page ? ["Has a page"] : []), ...(opens.length > 0 ? [`Opens ${fileTypes(opens)} files`] : [])];
  return parts.join(". ");
}

export function factsOf(manifest: PluginManifest): Fact[] {
  const { server, data, confirm, events } = manifest;
  return [
    { label: "Network", text: describeNetwork(server) },
    { label: "Keys", text: describeKeys(server) },
    { label: "Data", text: data ? "Keeps data, shared by everyone who uses it" : "Keeps no data" },
    { label: "Program", text: describeProgram(server) },
    ...imageFacts(server),
    { label: "Screen", text: describeScreen(manifest) },
    {
      label: "Wakes agents",
      text: events.length > 0 ? `When it reports ${listOf(events)}, for routines that wait for it` : "Never",
    },
    { label: "Asks you before", text: confirm.length > 0 ? listOf(confirm) : "Nothing its page does" },
  ];
}

export function summarizeAccess({ server, data, opens }: PluginManifest): string {
  return (
    [
      describeNetwork(server),
      ...(data ? ["Keeps data"] : []),
      ...(opens.length > 0 ? [`Opens ${fileTypes(opens)} files`] : []),
    ].join(". ") + "."
  );
}
