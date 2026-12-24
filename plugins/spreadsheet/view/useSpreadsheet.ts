import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { fromBase64 } from "../../common/view/base64.ts";
import { messageOf } from "../../common/view/useAction.ts";
import type { Api } from "./api.ts";
import { loadModel, type Model, reloadModel } from "./model.ts";
import { withFocusKept } from "./sandbox.ts";
import { Sync, type SyncState } from "./sync.ts";

const SEND_EVERY_MS = 250;
const RETRY_AFTER_MS = 5_000;

export type OpenSpreadsheet = {
  model?: Model;
  redraws: number;
  name: string;
  state: SyncState;
  error?: string;
  finishSaving: () => Promise<boolean>;
  retry: () => void;
  setName: (name: string) => void;
};

function keepSending(sync: Sync<Model>): () => void {
  const sending = setInterval(() => void sync.sendLocalChanges(), SEND_EVERY_MS);
  const sendNow = () => void sync.sendLocalChanges();
  window.addEventListener("pagehide", sendNow);
  window.addEventListener("blur", sendNow);
  return () => {
    clearInterval(sending);
    window.removeEventListener("pagehide", sendNow);
    window.removeEventListener("blur", sendNow);
    sendNow();
  };
}

export function useSpreadsheet(api: Api, id: string, changes: number, onLostChange: () => void): OpenSpreadsheet {
  const sync = useRef<Sync<Model>>(null);
  const [drawn, setDrawn] = useState<{ model?: Model; redraws: number }>({ redraws: 0 });
  const [name, setName] = useState("");
  const [state, setState] = useState<SyncState>({ kind: "saved" });
  const [error, setError] = useState<string>();

  useEffect(() => {
    let stop = () => {};
    let isClosed = false;
    const draw = (model: Model) =>
      withFocusKept(() => flushSync(() => setDrawn(({ redraws }) => ({ model, redraws: redraws + 1 }))));
    const open = async () => {
      const opened = await api.open(id);
      if (isClosed) return;
      const model = loadModel(fromBase64(opened.copy));
      sync.current = new Sync({
        model,
        revision: opened.revision,
        remote: api.remote(id),
        load: reloadModel,
        events: { onState: setState, onModel: draw, onName: setName, onLostChange },
      });
      setName(opened.name);
      setDrawn({ model, redraws: 0 });
      stop = keepSending(sync.current);
      void sync.current.fetchRemoteChanges();
    };
    open().catch((problem) => setError(messageOf(problem)));
    return () => {
      isClosed = true;
      stop();
    };
  }, [api, id]);

  useEffect(() => void sync.current?.fetchRemoteChanges(), [changes]);

  useEffect(() => {
    if (state.kind !== "failed") return;
    const retrying = setInterval(() => void sync.current?.run(), RETRY_AFTER_MS);
    return () => clearInterval(retrying);
  }, [state.kind]);

  const finishSaving = async () => {
    await sync.current?.run();
    return sync.current?.isSaved ?? true;
  };
  return { ...drawn, name, state, error, finishSaving, retry: () => void sync.current?.run(), setName };
}
