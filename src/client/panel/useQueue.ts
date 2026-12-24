import { useRef } from "react";

export function useQueue<Item>(send: (items: Item[]) => Promise<unknown>, onError: (message: string) => void) {
  const waiting = useRef<Item[]>([]);
  const sending = useRef(false);

  const flush = async () => {
    if (sending.current) return;
    sending.current = true;
    while (waiting.current.length > 0) {
      const items = waiting.current;
      waiting.current = [];
      await send(items).catch((error) => onError(String(error.message)));
    }
    sending.current = false;
  };

  return {
    waiting,
    push(item: Item) {
      waiting.current.push(item);
      void flush();
    },
  };
}
