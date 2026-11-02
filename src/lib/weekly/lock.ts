/**
 * Een slot per sleutel: taken met dezelfde sleutel lopen na elkaar, taken met verschillende sleutels tegelijk.
 * Werkt binnen één proces; voor meerdere servers is een databasetransactie nodig.
 */
export class KeyedMutex {
  private tails = new Map<string, Promise<unknown>>();

  /** Aantal sleutels met een lopende of wachtende taak. */
  get size(): number {
    return this.tails.size;
  }

  async run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const result = previous.then(task, task);
    const tail = result.catch(() => undefined);
    this.tails.set(key, tail);
    try {
      return await result;
    } finally {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }
}
