export interface PaginateOptions {
  /** Items requested per page. Defaults to 100. */
  size?: number;
}

interface Page<T> {
  items?: T[];
  count?: number;
}

/**
 * Yields every item of a Pure list endpoint, requesting pages lazily so the caller can stop early.
 * `fetchPage` receives the offset and size to put in the query string or request body.
 */
export async function* paginate<T>(
  fetchPage: (offset: number, size: number) => Promise<Page<T>>,
  { size = 100 }: PaginateOptions = {},
): AsyncGenerator<T, void, undefined> {
  let offset = 0;
  while (true) {
    const { items = [], count } = await fetchPage(offset, size);
    yield* items;
    offset += items.length;
    // An empty page ends the loop even when count is missing or overstated.
    if (items.length === 0 || (count !== undefined && offset >= count)) {
      return;
    }
  }
}

/** Drains an async iterable into an array. */
export async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const all: T[] = [];
  for await (const item of iterable) {
    all.push(item);
  }
  return all;
}
