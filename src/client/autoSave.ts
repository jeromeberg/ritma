import { changedFields, mergeEdits } from "./mergeEdits.ts";

export type Source<T> = { load: () => Promise<T>; save: (changes: Partial<T>) => Promise<T> };

export function createAutoSave<T extends object>(source: Source<T>, onShow: (values: T) => void) {
  let saved: T | undefined;
  let shown: T | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  const show = (values: T) => {
    shown = values;
    onShow(values);
  };
  const hasChanges = () =>
    saved !== undefined && shown !== undefined && Object.keys(changedFields(saved, shown)).length > 0;

  const store = async () => {
    if (!saved || !shown || !hasChanges()) return;
    const sent = shown;
    const latest = await source.load();
    const stored = await source.save(changedFields(latest, mergeEdits(saved, sent, latest)));
    saved = stored;
    show(mergeEdits(sent, shown, stored));
  };

  return {
    async load() {
      saved = await source.load();
      show(saved);
    },
    change(values: Partial<T>): Promise<void> {
      if (shown) show({ ...shown, ...values });
      const stored = queue.then(store);
      queue = stored.catch(() => undefined);
      return stored;
    },
  };
}
