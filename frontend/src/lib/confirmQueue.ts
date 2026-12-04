export interface QueuedConfirm<T> {
  id: number;
  options: T;
  resolve: (ok: boolean) => void;
}

export function withQueued<T>(queue: QueuedConfirm<T>[], next: QueuedConfirm<T>): QueuedConfirm<T>[] {
  return [...queue, next];
}

export function withoutSettled<T>(queue: QueuedConfirm<T>[], settledId: number): QueuedConfirm<T>[] {
  return queue[0]?.id === settledId ? queue.slice(1) : queue;
}
