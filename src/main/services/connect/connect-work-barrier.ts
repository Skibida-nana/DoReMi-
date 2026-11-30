/** Tracks work that must settle before Connect's database can be closed. */
export class ConnectWorkBarrier {
  private closed = false;
  private readonly inFlight = new Set<Promise<unknown>>();

  run<T>(work: () => T | PromiseLike<T>): Promise<T> {
    if (this.closed) return Promise.reject(new Error('CONNECT_SHUTTING_DOWN'));
    const operation = Promise.resolve().then(() => {
      if (this.closed) throw new Error('CONNECT_SHUTTING_DOWN');
      return work();
    });
    this.inFlight.add(operation);
    const remove = () => this.inFlight.delete(operation);
    void operation.then(remove, remove);
    return operation;
  }

  close(): void {
    this.closed = true;
  }

  async drain(): Promise<void> {
    await Promise.allSettled(this.inFlight);
  }
}
