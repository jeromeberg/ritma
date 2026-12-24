type ChangeReceiver = {
  applyExternalDiffs(changes: Uint8Array): void;
  pauseEvaluation(): void;
  resumeEvaluation(): void;
  evaluate(): void;
};

export function calculateOnce<Result>(model: Omit<ChangeReceiver, "applyExternalDiffs">, work: () => Result): Result {
  model.pauseEvaluation();
  try {
    return work();
  } finally {
    model.resumeEvaluation();
    model.evaluate();
  }
}

export function applyChanges(model: ChangeReceiver, changes: Uint8Array[]): void {
  calculateOnce(model, () => changes.forEach((change) => model.applyExternalDiffs(change)));
}

export const hasChanges = (queue: Uint8Array) => queue.length > 1;
