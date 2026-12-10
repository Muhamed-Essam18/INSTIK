// A tiny in-memory table helper shared by the spec 017 service tests (levels, legal, health, deletion, rate limits).
// `tx` rolls every change back if the callback throws, as a database transaction does.

export type Row = Record<string, unknown> & { id?: string };

export class MemoryTable<T extends Row> {
  rows: T[] = [];
  private seq = 0;

  insert(row: T): T {
    const next = { ...row, id: row.id ?? `r${++this.seq}` } as T;
    this.rows.push(next);
    return next;
  }

  find(where: Partial<T>): T | undefined {
    return this.rows.find((r) => matches(r, where));
  }

  filter(where: Partial<T> = {}): T[] {
    return this.rows.filter((r) => matches(r, where));
  }

  update(where: Partial<T>, patch: Partial<T>): number {
    let n = 0;
    for (const r of this.rows) {
      if (!matches(r, where)) continue;
      Object.assign(r, patch);
      n++;
    }
    return n;
  }

  delete(where: Partial<T>): number {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => !matches(r, where));
    return before - this.rows.length;
  }

  snapshot(): T[] {
    return this.rows.map((r) => ({ ...r }));
  }

  restore(rows: T[]) {
    this.rows = rows.map((r) => ({ ...r }));
  }
}

function matches<T extends Row>(row: T, where: Partial<T>) {
  return Object.entries(where).every(([k, v]) => row[k] === v);
}

/** Run `fn` against the tables; if it throws, every table goes back to how it was. */
export async function tx<R>(tables: MemoryTable<Row>[], fn: () => Promise<R>): Promise<R> {
  const saved = tables.map((t) => t.snapshot());
  try {
    return await fn();
  } catch (e) {
    tables.forEach((t, i) => t.restore(saved[i]));
    throw e;
  }
}
