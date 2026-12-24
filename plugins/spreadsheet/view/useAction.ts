import { useState } from "react";

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function useAction() {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const run = async (work: () => Promise<void>) => {
    setIsBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (problem) {
      setError(messageOf(problem));
    } finally {
      setIsBusy(false);
    }
  };
  return { isBusy, error, run, clearError: () => setError(undefined) };
}
