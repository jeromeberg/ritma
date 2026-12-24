import type { PluginManifest } from "../../shared/plugins.ts";

export function PluginByline({
  plugin: { version, author },
  isIncluded,
}: {
  plugin: PluginManifest;
  isIncluded: boolean;
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
      <span className="wrap-anywhere">
        {version ? `Version ${version}` : "No version"}
        {author && ` by ${author}`}
      </span>
      {isIncluded && <span className="rounded-md bg-sunken px-1.5 py-0.5">Included</span>}
    </p>
  );
}
