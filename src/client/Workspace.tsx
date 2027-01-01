import { type ReactNode, useEffect, useState } from "react";
import { APP_NAME } from "../shared/app.ts";
import type { AgentSummary, AppState } from "../shared/types.ts";
import { AgentDetails } from "./agent/AgentDetails.tsx";
import { api } from "./api.ts";
import { BoardView } from "./board/BoardView.tsx";
import { BookmarksView } from "./bookmarks/BookmarksView.tsx";
import { focusComposer } from "./chat/frontComposer.ts";
import { QuickChatDialog } from "./chat/QuickChatDialog.tsx";
import { ThreadView } from "./chat/ThreadView.tsx";
import { useQuickChat } from "./chat/useQuickChat.ts";
import type { OpenForm } from "./commands.ts";
import { GeneralSettings } from "./general/GeneralSettings.tsx";
import { Help } from "./Help.tsx";
import { InboxView } from "./inbox/InboxView.tsx";
import { countInbox } from "./inbox/items.ts";
import type { Contact } from "./mentions.ts";
import { NewAgent } from "./NewAgent.tsx";
import { NewThreadDialog } from "./panel/NewThreadDialog.tsx";
import { isAlwaysShown, type PanelTab, SidePanel } from "./panel/SidePanel.tsx";
import { ConnectorsView } from "./connectors/ConnectorsView.tsx";
import { PluginChat } from "./plugins/chat/PluginChat.tsx";
import { usePluginChat } from "./plugins/chat/usePluginChat.ts";
import { DraftReview } from "./plugins/DraftReview.tsx";
import { PluginDescription } from "./plugins/PluginDescription.tsx";
import { PluginPage } from "./plugins/PluginPage.tsx";
import { PluginsView } from "./plugins/PluginsView.tsx";
import { RoutineDialog } from "./routines/RoutineDialog.tsx";
import { RoutinesView } from "./routines/RoutinesView.tsx";
import { Drawer } from "./shell/Drawer.tsx";
import { Sidebar } from "./shell/Sidebar.tsx";
import { useMediaQuery } from "./shell/useMediaQuery.ts";
import { useStored } from "./shell/useStored.ts";
import { IconButton } from "./ui/Button.tsx";
import { confirmLeaving, useLeaveGuard } from "./unsavedChanges.ts";
import { chatOf } from "./chatOf.ts";
import { SearchDialog } from "./search/SearchDialog.tsx";
import { useEvents } from "./useEvents.ts";
import { useOpenThread } from "./useOpenThread.ts";
import {
  BOARD_LINK,
  BOOKMARKS_LINK,
  CONNECTORS_LINK,
  detailsLink,
  generalLink,
  go,
  INBOX_LINK,
  type Place,
  PLUGINS_LINK,
  ROUTINES_LINK,
  threadLink,
  usePlace,
} from "./useLocation.ts";
import { useShortcuts } from "./useShortcuts.ts";

const VIEWS_WITH_PLUGIN_SCREEN = ["plugin", "plugin-draft"];

type OpenedForm = Parameters<OpenForm>[0];

const chatIdOf = (state: AppState | undefined, agentId: string | undefined) =>
  state && agentId ? chatOf(state.threads, agentId)?.id : undefined;

function contactsOf(state: AppState, agentId?: string): Contact[] {
  return state.agents.flatMap(({ id, name, description }) => {
    const chatId = chatIdOf(state, id);
    return chatId && id !== agentId ? [{ id, name, description, chatId }] : [];
  });
}

function useTitle(state: AppState | undefined) {
  const waiting = state ? countInbox(state) : 0;
  useEffect(() => {
    document.title = waiting > 0 ? `(${waiting}) ${APP_NAME}` : APP_NAME;
  }, [waiting]);
}

function useHomeRedirect(place: Place, state: AppState | undefined) {
  const homeId = chatIdOf(state, state?.agents[0]?.id);
  useEffect(() => {
    if (homeId && place.view === "home") location.replace(threadLink(homeId));
  }, [homeId, place.view]);
}

function useLayout(place: Place) {
  const hasSidebarColumn = useMediaQuery("(min-width: 48rem)");
  const hasPanelColumn = useMediaQuery("(min-width: 64rem)");
  const [minimized, setMinimized] = useStored("sidebar-minimized", false);
  const [panelOpen, setPanelOpen] = useStored("panel-open", true);
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const placeKey = JSON.stringify(place);
  useEffect(() => setDrawer(null), [placeKey, hasSidebarColumn, hasPanelColumn]);
  const panelShown = hasPanelColumn ? panelOpen : drawer === "right";
  const showPanel = (shown: boolean) => (hasPanelColumn ? setPanelOpen(shown) : setDrawer(shown ? "right" : null));
  const togglePanel = () => {
    if (!panelShown || confirmLeaving("panel")) showPanel(!panelShown);
  };
  return { hasSidebarColumn, hasPanelColumn, minimized, setMinimized, panelShown, drawer, setDrawer, togglePanel };
}

function selectAgent(state: AppState | undefined, current: string | undefined, step: number) {
  const agents = state?.agents ?? [];
  const index = agents.findIndex(({ id }) => id === current);
  const chatId = chatIdOf(state, agents[(index + step + agents.length) % agents.length]?.id);
  if (chatId) go(threadLink(chatId));
}

function Unavailable({ children, left }: { children: ReactNode; left?: ReactNode }) {
  return (
    <main className="flex-1 p-4">
      {left}
      <p className="p-4 text-muted">{children}</p>
    </main>
  );
}

function ConnectionNotice() {
  return (
    <p
      role="status"
      className="fixed top-3 left-1/2 z-30 -translate-x-1/2 rounded-xl bg-danger-soft px-4 py-2 text-danger shadow-lg"
    >
      Connection lost. Trying again.
    </p>
  );
}

function OpenForms({
  form,
  agent,
  state: { agents, plugins },
  onBoard,
  onClose,
}: {
  form: OpenedForm | undefined;
  agent: AgentSummary | undefined;
  state: AppState;
  onBoard: boolean;
  onClose: () => void;
}) {
  const owner = agent ?? agents[0];
  if (!form || !owner) return null;
  if (form.kind === "thread")
    return <NewThreadDialog agents={onBoard ? agents : [owner]} opensThread={!onBoard} onClose={onClose} />;
  return <RoutineDialog agents={agents} plugins={plugins} agentId={owner.id} task={form.task} onClose={onClose} />;
}

export function Workspace({ onSignedOut }: { onSignedOut: () => void }) {
  const place = usePlace();
  const threadId = place.view === "thread" || place.view === "plugin" ? place.threadId || undefined : undefined;
  const quickChat = useQuickChat(place);
  const { state, connected, transcripts, loadEarlier } = useEvents(
    [threadId, quickChat.open ? quickChat.threadId : undefined].filter((id) => id !== undefined),
    onSignedOut,
  );
  const layout = useLayout(place);
  const pluginChat = usePluginChat(place);
  const [tab, setTab] = useState<{ name: PanelTab; agentId: string }>({ name: "threads", agentId: "" });
  const [form, setForm] = useState<OpenedForm>();
  const [helping, setHelping] = useState(false);
  const [searching, setSearching] = useState(false);
  useTitle(state);
  useLeaveGuard();
  useHomeRedirect(place, state);

  const { thread, isLoading } = useOpenThread(state, threadId);
  const agentId = place.view === "thread" ? thread?.agentId : place.view === "details" ? place.agentId : undefined;
  const agent = state?.agents.find((each) => each.id === agentId);
  const openQuickChat = () => {
    layout.setDrawer(null);
    quickChat.show();
  };
  useShortcuts({
    "[": () => selectAgent(state, agentId, -1),
    "]": () => selectAgent(state, agentId, 1),
    "/": focusComposer,
    "?": () => setHelping(true),
    "mod+k": () => setSearching(true),
    k: () => go(BOARD_LINK),
    a: () => go(INBOX_LINK),
    b: () => go(BOOKMARKS_LINK),
    r: () => go(ROUTINES_LINK),
    p: () => go(PLUGINS_LINK),
    c: () => go(CONNECTORS_LINK),
    g: () => go(generalLink()),
    d: () => agent && go(detailsLink(agent.id)),
    i: () => place.view === "thread" && go(threadLink(place.threadId, !place.inspecting)),
    q: openQuickChat,
    n: () => setForm({ kind: "thread" }),
  });

  if (!state) return <p className="p-6 text-muted">{connected ? "Loading" : "Connecting"}</p>;
  const { drawer, setDrawer, hasSidebarColumn, hasPanelColumn, panelShown } = layout;
  const menuButton = !hasSidebarColumn && (
    <IconButton icon="sidebarLeft" label="Open the menu" onClick={() => setDrawer("left")} />
  );
  const panelButton = agent && (
    <IconButton
      icon="sidebarRight"
      label={panelShown ? "Hide the side panel" : "Show the side panel"}
      aria-expanded={panelShown}
      onClick={layout.togglePanel}
    />
  );

  const shownPlugin = place.view === "plugin" ? state.plugins.find(({ id }) => id === place.id) : undefined;
  const conversationIn = (id = "") => ({
    transcript: transcripts[id],
    openForm: setForm,
    onLoadEarlier: (until?: number) => loadEarlier(id, until),
    bookmarks: state.bookmarks.filter((bookmark) => bookmark.threadId === id),
    approvals: state.approvals.filter((approval) => approval.threadId === id),
  });
  const conversation = {
    ...conversationIn(threadId),
    contacts: thread ? contactsOf(state, thread.agentId) : [],
  };

  return (
    <div className="flex h-dvh overflow-hidden">
      <Drawer
        side="left"
        label="Menu"
        inline={hasSidebarColumn}
        open={drawer === "left"}
        onClose={() => setDrawer(null)}
      >
        <Sidebar
          state={state}
          selectedAgent={agent?.id}
          selectedPlugin={place.view === "plugin" ? place.id : undefined}
          view={place.view}
          minimized={hasSidebarColumn && layout.minimized}
          onMinimize={layout.setMinimized}
          onQuickChat={openQuickChat}
          onSearch={() => {
            setDrawer(null);
            setSearching(true);
          }}
          onHelp={() => setHelping(true)}
          onSignOut={() => void api.logout().then(onSignedOut)}
        />
      </Drawer>
      <div data-color={agent?.color} className="flex min-w-0 flex-1">
        <div
          className={`flex min-w-0 flex-1 flex-col bg-sheet md:my-2 md:rounded-2xl md:shadow-sm md:last:mr-2 ${VIEWS_WITH_PLUGIN_SCREEN.includes(place.view) ? "" : "overflow-hidden"}`}
        >
          {place.view !== "thread" && (menuButton || panelButton) && (
            <div className="flex shrink-0 justify-between px-4 pt-3">
              {menuButton || <span />}
              {panelButton}
            </div>
          )}
          {place.view === "board" && <BoardView state={state} onNewThread={() => setForm({ kind: "thread" })} />}
          {place.view === "inbox" && <InboxView state={state} />}
          {place.view === "bookmarks" && <BookmarksView state={state} />}
          {place.view === "routines" && <RoutinesView state={state} />}
          {place.view === "plugins" && <PluginsView state={state} />}
          {place.view === "connectors" && <ConnectorsView state={state} />}
          {place.view === "plugin" && <PluginPage key={place.id} plugin={shownPlugin} chat={pluginChat} />}
          {place.view === "plugin-details" && (
            <PluginDescription key={place.id} id={place.id} plugins={state.plugins} />
          )}
          {place.view === "plugin-draft" && <DraftReview key={place.id} id={place.id} state={state} />}
          {place.view === "new-agent" && <NewAgent state={state} />}
          {place.view === "general" && <GeneralSettings state={state} section={place.section} />}
          {place.view === "details" &&
            (agent ? (
              <AgentDetails key={agent.id} agent={agent} state={state} section={place.section} item={place.item} />
            ) : (
              <Unavailable>This agent does not exist.</Unavailable>
            ))}
          {place.view === "thread" && !thread && !isLoading && (
            <Unavailable left={menuButton}>This conversation is not available.</Unavailable>
          )}
          {place.view === "thread" && thread && (
            <ThreadView
              {...conversation}
              agent={agent}
              thread={thread}
              inspecting={place.inspecting}
              chatId={chatIdOf(state, agent?.id)}
              targetMessage={place.messageId}
              left={menuButton}
              right={panelButton}
            />
          )}
        </div>
        {agent && panelShown && (
          <Drawer side="right" label="Side panel" inline={hasPanelColumn} open onClose={layout.togglePanel}>
            <SidePanel
              agent={agent}
              plugins={state.plugins}
              tab={isAlwaysShown(tab.name) || tab.agentId === agent.id ? tab.name : "threads"}
              onTab={(name) => confirmLeaving("panel") && setTab({ name, agentId: agent.id })}
              selectedThread={threadId}
              openForm={setForm}
              threads={state.threads.filter((each) => each.kind === "work" && each.agentId === agent.id)}
            />
          </Drawer>
        )}
        {shownPlugin?.enabled && shownPlugin.page && pluginChat.chat && (
          <Drawer
            side="right"
            label={`Chat about ${shownPlugin.name}`}
            inline={hasPanelColumn}
            open
            onClose={pluginChat.close}
          >
            <PluginChat
              {...conversation}
              plugin={shownPlugin}
              agents={state.agents}
              thread={thread}
              page={pluginChat.page}
              chat={pluginChat.chat}
              onNew={pluginChat.startNew}
              onClose={pluginChat.close}
            />
          </Drawer>
        )}
        <OpenForms
          form={form}
          agent={agent ?? state.agents.find(({ id }) => id === thread?.agentId)}
          state={state}
          onBoard={place.view === "board"}
          onClose={() => setForm(undefined)}
        />
      </div>
      {quickChat.wasOpened && (
        <QuickChatDialog
          {...conversationIn(quickChat.threadId)}
          state={state}
          contacts={contactsOf(state)}
          quickChat={quickChat}
        />
      )}
      {helping && <Help onClose={() => setHelping(false)} />}
      {searching && <SearchDialog state={state} onClose={() => setSearching(false)} />}
      {!connected && <ConnectionNotice />}
    </div>
  );
}
