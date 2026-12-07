// The store of this receiver. It keeps all data in memory.
// It only adds. It never changes or deletes a stored revision.

// The reason why this store refuses a revision.
export type Refusal = 'unreadable-revision' | 'immutable' | 'duplicate-revision';

// One stored revision: the complete entry, and a copy of the properties to search on.
export interface StoredEntry {
  journal_id: string;
  entry_id: string;
  entry_type: string;
  entry_datetime?: string;
  revision: string;
  immutable: boolean;
  entry: Record<string, unknown>;
}

// Compare revisions as times, not as text.
// Two texts with different time offsets do not sort correctly as text.
function time(item: StoredEntry): number {
  return Date.parse(item.revision);
}

export class EntryStore {
  // Each accepted revision, in the order of acceptance.
  private readonly stored: StoredEntry[] = [];

  // Each refused entry, with the reason of the refusal and its errors, if any.
  private readonly refused: { entry: unknown; reason: string; errors: unknown[] }[] = [];

  // Adds one revision of an entry. The entry must be valid for its schema.
  add(entry: Record<string, unknown>): { stored: true } | { stored: false; reason: Refusal } {
    const item: StoredEntry = {
      journal_id: entry.journal_id as string,
      entry_id: entry.entry_id as string,
      entry_type: entry.entry_type as string,
      revision: entry.revision as string,
      immutable: entry.immutable as boolean,
      entry,
    };
    if (typeof entry.entry_datetime === 'string') item.entry_datetime = entry.entry_datetime;

    // Rule of this store: the revision time must be readable.
    // The date-time format of the schema accepts texts such as 2021-03-08T17:00:00+02,
    // but Date.parse cannot read them. Then the store cannot order or compare the revision.
    if (Number.isNaN(time(item))) return { stored: false, reason: 'unreadable-revision' };

    const revisions = this.revisions(item.entry_id);

    // Rule of this store: no revision replaces an immutable entry.
    const latest = revisions[revisions.length - 1];
    if (latest !== undefined && latest.immutable) return { stored: false, reason: 'immutable' };

    // Rule of this store: entry_id and the revision time together are unique.
    if (revisions.some((stored) => time(stored) === time(item))) return { stored: false, reason: 'duplicate-revision' };

    // An older revision is also stored. It is not the latest revision.
    this.stored.push(item);
    return { stored: true };
  }

  // Keeps a refused entry with the reason and the errors, so that an operator can process it again.
  reject(entry: unknown, reason: string, errors: unknown[] = []): void {
    this.refused.push({ entry, reason, errors });
  }

  // The latest revision of each entry of a journal, in the order of first acceptance.
  latest(journalId: string, filter: { entryType?: string } = {}): StoredEntry[] {
    // A Map keeps the order in which a key was first set.
    const latest = new Map<string, StoredEntry>();
    for (const item of this.stored) {
      if (item.journal_id !== journalId) continue;
      if (filter.entryType !== undefined && item.entry_type !== filter.entryType) continue;
      const current = latest.get(item.entry_id);
      if (current === undefined || time(item) > time(current)) latest.set(item.entry_id, item);
    }
    return [...latest.values()];
  }

  // All stored revisions of one entry, the oldest first.
  revisions(entryId: string): StoredEntry[] {
    return this.stored
      .filter((item) => item.entry_id === entryId)
      .sort((a, b) => time(a) - time(b));
  }

  // Each refused entry, with the reason of the refusal and its errors, if any.
  rejected(): { entry: unknown; reason: string; errors: unknown[] }[] {
    return [...this.refused];
  }
}
