import type { ReactNode } from "react";
import { GLOBAL_FILE } from "../../shared/configFiles.ts";
import type { AppState } from "../../shared/types.ts";
import { api } from "../api.ts";
import { FileEditor } from "../FileEditor.tsx";
import { TextConfigSwitch } from "../TextConfigSwitch.tsx";
import { Page } from "../ui/Page.tsx";
import { type Tab, Tabs } from "../ui/Tabs.tsx";
import { confirmLeaving } from "../unsavedChanges.ts";
import { generalLink } from "../useLocation.ts";
import { useTextConfig } from "../useTextConfig.ts";
import { LimitSettings } from "./LimitSettings.tsx";
import { ProviderSettings } from "./ProviderSettings.tsx";
import { SearchSettings } from "./SearchSettings.tsx";
import { TemporaryChatSettings } from "./TemporaryChatSettings.tsx";

const SECTIONS = {
  providers: { label: "Model providers" },
  search: { label: "Web search" },
  temporary: { label: "Temporary chats" },
  limits: { label: "Time and limits" },
} satisfies Record<string, Tab>;
type Section = keyof typeof SECTIONS;

function SectionContent({ section, state }: { section: Section; state: AppState }): ReactNode {
  switch (section) {
    case "providers":
      return <ProviderSettings chatgpt={state.chatgpt} />;
    case "search":
      return <SearchSettings />;
    case "temporary":
      return <TemporaryChatSettings />;
    case "limits":
      return <LimitSettings />;
  }
}

function GraphicalSettings({ section, state }: { section: Section; state: AppState }) {
  return (
    <>
      <div className="mb-6">
        <Tabs
          label="General settings"
          tabs={SECTIONS}
          selected={section}
          onSelect={(name) => confirmLeaving() && location.replace(generalLink(name))}
        />
      </div>
      <SectionContent section={section} state={state} />
    </>
  );
}

function ConfigFile() {
  return (
    <section className="grid gap-3">
      <h2 className="text-base">{GLOBAL_FILE}</h2>
      <FileEditor
        label={GLOBAL_FILE}
        isProse={false}
        placeholder=""
        load={async () => (await api.configFile()).text}
        save={api.saveConfigFile}
      />
    </section>
  );
}

export function GeneralSettings({ state, section: requested }: { state: AppState; section: string }) {
  const section = requested in SECTIONS ? (requested as Section) : "providers";
  const textConfig = useTextConfig(requested, generalLink);
  return (
    <Page
      title="General settings"
      lead="These apply to every agent. Each change is saved to a text file you can also edit yourself."
      actions={<TextConfigSwitch {...textConfig} />}
    >
      {textConfig.isText ? <ConfigFile /> : <GraphicalSettings section={section} state={state} />}
    </Page>
  );
}
