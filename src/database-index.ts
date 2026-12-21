export const normalizeDatabaseText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
    .trim();

/** Immutable in-memory index rebuilt only when a catalog changes. */
export class DatabaseIndex<T extends { id: string }> {
  private readonly rows: { value: T; text: string }[];

  constructor(entries: readonly T[], fields: (entry: T) => string) {
    this.rows = entries.map((value) => ({
      value,
      text: normalizeDatabaseText(fields(value)),
    }));
  }

  search(query: string, predicate?: (entry: T) => boolean): T[] {
    const term = normalizeDatabaseText(query);
    return this.rows
      .filter(
        ({ value, text }) => (!term || text.includes(term)) && (!predicate || predicate(value)),
      )
      .map(({ value }) => value);
  }

  get size() {
    return this.rows.length;
  }
}
