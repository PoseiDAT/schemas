// The store of this receiver. It keeps all data in memory.
// It only adds. It never changes or deletes a stored revision.

// The rules of the journal API that this store applies.
export type Rule = 'E3' | 'E4' | 'E5' | 'E6';

// The result of add: stored, refused by a rule, or refused with a reason and no rule.
export type AddResult =
  | { stored: true }
  | { stored: false; rule: Rule }
  | { stored: false; rule: null; reason: 'unreadable-revision' | 'other-journal' };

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

// A journal holds at most one entry of each of these types (rule E6).
const singletonTypes = ['vessel-registration', 'equipment-inventory'];

// Compare revisions as times, not as text.
// Two texts with different time offsets do not sort correctly as text.
function time(item: StoredEntry): number {
  return Date.parse(item.revision);
}

// True for a measurement of a scale. Such a measurement can get later revisions (rule E5).
function isScale(entry: Record<string, unknown>): boolean {
  return (entry.value as { type?: string } | undefined)?.type === 'SCALE';
}

export class EntryStore {
  // Each accepted revision, in the order of acceptance.
  private readonly stored: StoredEntry[] = [];

  // The entry_id of each archived entry. The mark belongs to the storage, not to the entry.
  private readonly archived = new Set<string>();

  // Each refused entry, with the reason of the refusal and its errors, if any.
  private readonly refused: { entry: unknown; reason: string; errors: unknown[] }[] = [];

  // Adds one revision of an entry. The entry must be valid for its schema.
  // This store runs its checks in this order: the revision time, the journal, E3, E5, E4, E6.
  add(entry: Record<string, unknown>): AddResult {
    const item: StoredEntry = {
      journal_id: entry.journal_id as string,
      entry_id: entry.entry_id as string,
      entry_type: entry.entry_type as string,
      revision: entry.revision as string,
      immutable: entry.immutable as boolean,
      entry,
    };
    if (typeof entry.entry_datetime === 'string') item.entry_datetime = entry.entry_datetime;

    // Every time in a journal is in UTC, so the offset of an RFC 3339 time is Z. This store also reads z and an offset such as +02:00.
    // This store refuses a revision text that it cannot read as such a time.
    // Date.parse reads a time without an offset in the time zone of the computer, and it cannot read 2021-03-08T17:00:00+02.
    const offset = /([Zz]|[+-]\d{2}:\d{2})$/.test(item.revision);
    if (!offset || Number.isNaN(time(item))) return { stored: false, rule: null, reason: 'unreadable-revision' };

    // Each stored revision of this entry, also of an archived entry.
    const revisions = this.revisions(item.entry_id);

    // A choice of this program: the rules do not define an entry_id in two journals.
    // This store refuses an entry_id that it holds for another journal.
    if (revisions.some((stored) => stored.journal_id !== item.journal_id)) return { stored: false, rule: null, reason: 'other-journal' };

    // E3. Duplicate revision: entry_id and the revision time together are unique.
    // This check comes first. Then a second upload of a stored entry is always a duplicate.
    if (revisions.some((stored) => time(stored) === time(item))) return { stored: false, rule: 'E3' };

    // E5. Immutability: after an immutable revision, the entry gets no further revision.
    if (revisions.some((stored) => stored.immutable)) return { stored: false, rule: 'E5' };

    // E5. A device-measurement is immutable, except for a measurement of type SCALE.
    // The rule also allows a receiver to store it as immutable. This store refuses it.
    if (item.entry_type === 'device-measurement' && item.immutable !== true && !isScale(entry)) return { stored: false, rule: 'E5' };

    // E4. No back-dating: a revision must not be older than the newest stored revision.
    const newest = revisions[revisions.length - 1];
    if (newest !== undefined && time(item) < time(newest)) return { stored: false, rule: 'E4' };

    // E6. Singleton entry types: a journal holds at most one entry of such a type.
    // A new revision of that entry is allowed. An entry with another entry_id is refused.
    if (singletonTypes.includes(item.entry_type)) {
      const otherEntry = this.stored.some((stored) =>
        stored.journal_id === item.journal_id && stored.entry_type === item.entry_type && stored.entry_id !== item.entry_id);
      if (otherEntry) return { stored: false, rule: 'E6' };
    }

    this.stored.push(item);
    return { stored: true };
  }

  // E7. Archiving: marks the entry with all its revisions as archived. It removes nothing.
  archive(entryId: string): 'archived' | 'unknown' | 'already-archived' {
    if (this.revisions(entryId).length === 0) return 'unknown';
    if (this.archived.has(entryId)) return 'already-archived';
    this.archived.add(entryId);
    return 'archived';
  }

  isArchived(entryId: string): boolean {
    return this.archived.has(entryId);
  }

  // Every revision of each entry of a journal, in the order of acceptance.
  // It leaves out archived entries, unless includeArchived is true.
  list(journalId: string, options: { includeArchived?: boolean } = {}): StoredEntry[] {
    return this.stored.filter((item) =>
      item.journal_id === journalId && (options.includeArchived === true || !this.archived.has(item.entry_id)));
  }

  // The revision of an entry with the latest time, or undefined for an unknown entry.
  // latest and revisions ignore the archive mark. The caller checks isArchived.
  latest(entryId: string): StoredEntry | undefined {
    const revisions = this.revisions(entryId);
    return revisions[revisions.length - 1];
  }

  // All stored revisions of one entry, the oldest first.
  revisions(entryId: string): StoredEntry[] {
    return this.stored
      .filter((item) => item.entry_id === entryId)
      .sort((a, b) => time(a) - time(b));
  }

  // Keeps a refused entry with the reason and the errors, so that an operator can process it again.
  reject(entry: unknown, reason: string, errors: unknown[] = []): void {
    this.refused.push({ entry, reason, errors });
  }

  // Each refused entry, with the reason of the refusal and its errors, if any.
  rejected(): { entry: unknown; reason: string; errors: unknown[] }[] {
    return [...this.refused];
  }
}
