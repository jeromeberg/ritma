import type { Connections, SignInState } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorNote, LoadingNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { ChatGPTSignIn } from "./ChatGPTSignIn.tsx";
import { ConnectionCard } from "./ConnectionCard.tsx";
import { EndpointModels } from "./EndpointModels.tsx";
import { NewEndpoint } from "./NewEndpoint.tsx";
import { type OnConnections, useConnections } from "./useConnections.ts";

const ANTHROPIC_HINT = (
  <>
    Use an API key or your Claude subscription. For the subscription, run <code>claude setup-token</code> in a terminal
    and paste the token here.
  </>
);

function UseChatGPT({ onChange }: { onChange: OnConnections }) {
  const { busy, error, run } = useAction();
  return (
    <>
      <Button
        className="justify-self-start"
        disabled={busy}
        onClick={() => run(async () => onChange(await api.useChatGPT()))}
      >
        Use ChatGPT instead
      </Button>
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}

function OpenAICard({
  openai,
  chatgpt,
  onChange,
}: {
  openai: Connections["openai"];
  chatgpt: SignInState;
  onChange: OnConnections;
}) {
  return (
    <ConnectionCard
      connection={openai}
      title="OpenAI"
      hint="Use an API key or your ChatGPT subscription, not both."
      status={openai.usesChatGPT ? "Uses ChatGPT" : undefined}
      onChange={onChange}
    >
      {openai.usesChatGPT ? <ChatGPTSignIn state={chatgpt} /> : <UseChatGPT onChange={onChange} />}
    </ConnectionCard>
  );
}

export function ProviderSettings({ chatgpt }: { chatgpt: SignInState }) {
  const { connections, setConnections, error } = useConnections();
  if (!connections) return <LoadingNote error={error} />;
  return (
    <div className="grid gap-6">
      <p className="max-w-prose text-muted">
        Keys are saved in secrets.env on the server and are never shown again. Choose the default model under Chats, or
        a model for one agent in its details.
      </p>
      <div className="divide-y divide-line">
        <ConnectionCard
          connection={connections.anthropic}
          title="Anthropic"
          hint={ANTHROPIC_HINT}
          status={connections.anthropic.usesSubscription ? "Uses your Claude subscription" : undefined}
          onChange={setConnections}
        />
        <OpenAICard openai={connections.openai} chatgpt={chatgpt} onChange={setConnections} />
        {connections.endpoints.map((endpoint) => (
          <ConnectionCard
            key={endpoint.id}
            connection={endpoint}
            title={endpoint.id}
            hint={endpoint.url}
            onChange={setConnections}
          >
            <EndpointModels
              key={JSON.stringify(endpoint.settings)}
              endpointId={endpoint.id}
              saved={endpoint.settings}
              onChange={setConnections}
            />
          </ConnectionCard>
        ))}
      </div>
      <NewEndpoint onChange={setConnections} />
    </div>
  );
}
