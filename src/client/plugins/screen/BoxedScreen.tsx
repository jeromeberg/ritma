import type { ComponentProps } from "react";
import { PluginScreen } from "./PluginScreen.tsx";

export function BoxedScreen({
  className = "min-h-0 flex-1",
  ...screen
}: ComponentProps<typeof PluginScreen> & { className?: string }) {
  return (
    <div className={`flex flex-col rounded-xl border border-line bg-sheet p-1 ${className}`}>
      <PluginScreen {...screen} />
    </div>
  );
}
