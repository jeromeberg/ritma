import type { ReactNode } from "react";
import { Inspector } from "./Inspector.tsx";
import { ThreadBody, type ThreadBodyProps, ThreadFooter } from "./ThreadBody.tsx";
import { ThreadHeader } from "./ThreadHeader.tsx";

type Props = ThreadBodyProps & { chatId: string | undefined; inspecting: boolean; left: ReactNode; right: ReactNode };

export function ThreadView({ chatId, inspecting, left, right, ...body }: Props) {
  const { agent, thread, transcript } = body;
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <ThreadHeader agent={agent} thread={thread} chatId={chatId} inspecting={inspecting} left={left} right={right} />
      {inspecting ? (
        <>
          <Inspector thread={thread} transcript={transcript} />
          <ThreadFooter {...body} />
        </>
      ) : (
        <ThreadBody {...body} />
      )}
    </main>
  );
}
