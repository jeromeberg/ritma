export function latestOnly<Item>(show: (item: Item, shown: () => void) => void): (item: Item) => void {
  let isShowing = false;
  let waiting: Item | undefined;
  const add = (item: Item) => {
    if (isShowing) {
      waiting = item;
      return;
    }
    isShowing = true;
    show(item, () => {
      isShowing = false;
      const next = waiting;
      waiting = undefined;
      if (next !== undefined) add(next);
    });
  };
  return add;
}
