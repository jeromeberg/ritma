import type { Document } from "yaml";
import { z } from "zod";
import type { Connector, ConnectorSettings } from "../../shared/connectors.ts";
import { setValue } from "./editYaml.ts";
import { serverIdentifier } from "./names.ts";
import { aboutFields, anyServer } from "./serverSettings.ts";
import { withoutEmpty } from "./withoutEmpty.ts";

const settingsFields = (id: string) => ({ ...aboutFields, server: anyServer("connector", id) });

export const connectorSettingsSchema = (id: string): z.ZodType<ConnectorSettings> => z.strictObject(settingsFields(id));
const connectorSchema = (id: string): z.ZodType<Connector> =>
  z.strictObject({ ...settingsFields(id), enabled: z.boolean().default(true) });

export const connectorsSchema = z
  .record(serverIdentifier, z.unknown())
  .transform((entries, context): Record<string, Connector> => {
    const parsed = Object.entries(entries).map(([id, value]) => [id, connectorSchema(id).safeParse(value)] as const);
    for (const [id, { error }] of parsed)
      for (const { message, path } of error?.issues ?? [])
        context.addIssue({ code: "custom", message, path: [id, ...path] });
    return Object.fromEntries(parsed.flatMap(([id, { data }]) => (data ? [[id, data]] : [])));
  });

export function writeConnector(document: Document, id: string, { enabled, server, ...about }: Connector) {
  setValue(document, ["connectors", id], {
    ...withoutEmpty(about),
    server: withoutEmpty(server),
    ...(enabled ? {} : { enabled }),
  });
}
