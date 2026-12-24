import { useEffect, useState } from "react";
import { Message } from "./Message.tsx";

const SHOWN_FOR_MS = 8_000;

export function useToast() {
  const [message, setMessage] = useState<{ text: string }>();
  useEffect(() => {
    if (!message) return;
    const hiding = setTimeout(() => setMessage(undefined), SHOWN_FOR_MS);
    return () => clearTimeout(hiding);
  }, [message]);
  const toast = message && (
    <div className="toast">
      <Message text={message.text} isProblem={false} onClose={() => setMessage(undefined)} />
    </div>
  );
  return { toast, say: (text: string) => setMessage({ text }) };
}
