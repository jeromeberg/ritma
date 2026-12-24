import { useEffect, useState } from "react";

type Prefilled = "agent" | "skill";
const keyOf = (kind: Prefilled) => `new-${kind}-name`;

export const setPrefill = (kind: Prefilled, name: string) => sessionStorage.setItem(keyOf(kind), name);

export function usePrefill(kind: Prefilled): string {
  const [name] = useState(() => sessionStorage.getItem(keyOf(kind)) ?? "");
  useEffect(() => sessionStorage.removeItem(keyOf(kind)), [kind]);
  return name;
}
