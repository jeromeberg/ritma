import { Button } from "../ui/Button.tsx";

export type Enlarging = { enlarged: boolean; onEnlarge: (enlarged: boolean) => void };

export function EnlargeButton({ enlarged, onEnlarge }: Enlarging) {
  return <Button variant="quiet" aria-pressed={enlarged} onClick={() => onEnlarge(!enlarged)} className="max-lg:hidden">{enlarged ? "Make smaller" : "Enlarge"}</Button>;
}
