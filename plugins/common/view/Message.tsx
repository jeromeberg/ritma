import { CLOSE } from "./drawings.ts";
import { Icon } from "./Icon.tsx";

type Props = { text: string; isProblem?: boolean; action?: { label: string; run: () => void }; onClose?: () => void };

export function Message({ text, isProblem = true, action, onClose }: Props) {
  return (
    <div role={isProblem ? "alert" : "status"} className={isProblem ? "message problem" : "message"}>
      <span>{text}</span>
      {action && (
        <button type="button" onClick={action.run}>
          {action.label}
        </button>
      )}
      {onClose && (
        <button type="button" className="quiet square" aria-label="Close message" onClick={onClose}>
          <Icon drawing={CLOSE} />
        </button>
      )}
    </div>
  );
}
