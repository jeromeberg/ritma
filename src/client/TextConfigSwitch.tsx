import { Switch } from "./ui/Switch.tsx";

export function TextConfigSwitch({ isText, setIsText }: { isText: boolean; setIsText: (isText: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 py-1.5 font-medium">
      Text config
      <Switch label="Text config" checked={isText} onChange={setIsText} />
    </label>
  );
}
