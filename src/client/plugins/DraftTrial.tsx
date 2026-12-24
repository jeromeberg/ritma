import { useState } from "react";
import type { PluginDraft } from "../../shared/plugins.ts";
import { draftBase } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { BoxedScreen } from "./screen/BoxedScreen.tsx";

export function DraftTrial({ draft: { id, hash, manifest, tools } }: { draft: PluginDraft }) {
  const [isOpen, setIsOpen] = useState(false);
  const [changes, setChanges] = useState(0);
  const countChange = (called: string) => {
    if (tools.some(({ name, readOnly }) => name.endsWith(`__${called}`) && !readOnly))
      setChanges((current) => current + 1);
  };
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="text-base">Try it</h2>
          <p className="text-muted">Its real page, with empty data, no network and no keys.</p>
        </div>
        <Button icon={isOpen ? "stop" : "play"} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? "Close" : "Try it"}
        </Button>
      </div>
      {isOpen && (
        <BoxedScreen
          className="h-[70dvh]"
          name={manifest.name}
          base={draftBase(id)}
          version={hash}
          confirm={manifest.confirm}
          changes={changes}
          agents={[]}
          onToolCalled={countChange}
        />
      )}
    </section>
  );
}
