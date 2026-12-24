import { useEffect, useState } from "react";
import { errorText } from "../../shared/errorText.ts";
import type { PluginDetails, PluginDraft } from "../../shared/plugins.ts";
import { api } from "../api.ts";
import { useAction } from "../useAction.ts";
import { go, PLUGINS_LINK } from "../useLocation.ts";

type Review = { draft: PluginDraft; installed: PluginDetails | null };

async function loadReview(id: string): Promise<Review> {
  const draft = await api.pluginDraft(id);
  return { draft, installed: draft.installed ? await api.pluginDetails(id) : null };
}

export function useDraftReview(id: string) {
  const [review, setReview] = useState<Review>();
  const [hasChanged, setHasChanged] = useState(false);
  const { busy, error, run } = useAction();
  const load = async () => setReview(await loadReview(id));
  useEffect(() => void run(load), [id]);

  const deleteData = () =>
    run(async () => {
      await api.deletePluginData(id);
      const latest = await loadReview(id);
      setReview((current) => (current?.draft.hash === latest.draft.hash ? latest : current));
    });
  const showLatest = () =>
    run(async () => {
      await load();
      setHasChanged(true);
    });
  const install = () =>
    run(async () => {
      if (!review) return;
      const { hash } = review.draft;
      const failure = await api.installDraft(id, hash).then(
        () => undefined,
        (reason: unknown) => errorText(reason),
      );
      if (failure === undefined) return go(PLUGINS_LINK);
      const latest = await loadReview(id);
      if (latest.draft.hash === hash) throw new Error(failure);
      setReview(latest);
      setHasChanged(true);
    });
  const discard = () =>
    run(async () => {
      await api.discardDraft(id);
      go(PLUGINS_LINK);
    });
  return { review, hasChanged, busy, error, deleteData, showLatest, install, discard };
}
