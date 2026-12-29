/**
 * A small in-memory cache of promises: concurrent callers of one key share a single load,
 * an entry expires after `ttl` ms, and the least recently used one goes past `max` entries.
 */
export class TtlCache<T> {
  private readonly entries = new Map<string, { at: number; value: Promise<T> }>();
  private readonly ttl: number;
  private readonly max: number;
  private readonly now: () => number;

  constructor(ttl: number, max: number, now: () => number = Date.now) {
    this.ttl = ttl;
    this.max = max;
    this.now = now;
  }

  get(key: string, load: () => Promise<T>): Promise<T> {
    const known = this.entries.get(key);
    // Taken out and put back last: a Map keeps insertion order, so the first is the oldest used.
    this.entries.delete(key);
    if (known && this.now() - known.at < this.ttl) {
      this.entries.set(key, known);
      return known.value;
    }
    const entry = { at: this.now(), value: load() };
    this.entries.set(key, entry);
    if (this.entries.size > this.max) {
      this.entries.delete(this.entries.keys().next().value as string);
    }
    // A failure is not kept: the next caller asks again.
    entry.value.catch(() => {
      if (this.entries.get(key) === entry) this.entries.delete(key);
    });
    return entry.value;
  }

  /** Loads under way still answer their callers, but are not kept. */
  clear() {
    this.entries.clear();
  }
}
