import type { PluginManifest } from "../../shared/plugins.ts";
import { Avatar } from "../Avatar.tsx";

export function PluginTitle({ plugin: { icon, name } }: { plugin: PluginManifest }) {
  return (
    <span className="flex items-center gap-3">
      <Avatar icon={icon} color="slate" />
      <span className="wrap-anywhere">{name}</span>
    </span>
  );
}
