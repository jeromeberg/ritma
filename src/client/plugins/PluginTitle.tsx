import type { PluginManifest } from "../../shared/plugins.ts";
import { IconTile } from "../IconTile.tsx";

export function PluginTitle({ plugin: { icon, name } }: { plugin: PluginManifest }) {
  return (
    <span className="flex items-center gap-3">
      <IconTile icon={icon} />
      <span className="wrap-anywhere">{name}</span>
    </span>
  );
}
