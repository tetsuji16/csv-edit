// Pure column sort shared by the editor and its tests.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const ISO_SLASH_DATE = /^\d{4}\/\d{2}\/\d{2}$/;
// A whole cell that is a plain number, optionally with thousands separators
// (1,234.5). Partial numbers such as "2-10" or "12abc" are compared as text.
const PLAIN_NUMBER = /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?(?:e[+-]?\d+)?$/i;

export function isSortableDate(value: string): boolean {
  const v = (value ?? '').trim();
  if (!v || !(ISO_DATE.test(v) || ISO_SLASH_DATE.test(v))) {return false;}
  return !Number.isNaN(Date.parse(v));
}

function toNumber(value: string): number | undefined {
  if (!/\d/.test(value) || !PLAIN_NUMBER.test(value)) {return undefined;}
  const n = Number(value.replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
}

/** Compare two non-empty, trimmed cell values. */
export function compareCellValues(a: string, b: string): number {
  if (isSortableDate(a) && isSortableDate(b)) {
    return Date.parse(a) - Date.parse(b);
  }
  const na = toNumber(a);
  const nb = toNumber(b);
  if (na !== undefined && nb !== undefined) {return na - nb;}
  // Natural order for text, so "item2" sorts before "item10".
  return a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
}

function isEmptyRow(row: string[] | undefined): boolean {
  return !row || row.every(value => (value ?? '') === '');
}

/** Number of all-empty rows at the end (including the row after a final newline). */
export function countTrailingEmptyRows(rows: string[][]): number {
  let end = rows.length;
  while (end > 0 && isEmptyRow(rows[end - 1])) {end--;}
  return rows.length - end;
}

/**
 * Sort the rows below the hidden preamble (and header, when shown) by one
 * column. Trailing empty rows are dropped from the result; empty cells sort
 * last in both directions. Cell values are never changed.
 */
export function sortRowsByColumn(
  rows: string[][],
  index: number,
  ascending: boolean,
  treatHeader: boolean,
  hiddenRows: number
): string[][] {
  const trimmed = rows.slice(0, rows.length - countTrailingEmptyRows(rows)).map(row => row.slice());
  const offset = Math.min(Math.max(0, hiddenRows), trimmed.length);
  const prefix = trimmed.slice(0, offset);
  const hasHeader = treatHeader && offset < trimmed.length;
  const header = hasHeader ? [trimmed[offset]] : [];
  const body = trimmed.slice(offset + (hasHeader ? 1 : 0));

  // Decorate with the original position so equal keys keep their order.
  const decorated = body.map((row, position) => ({ row, position, key: (row[index] ?? '').trim() }));
  decorated.sort((left, right) => {
    const leftEmpty = left.key === '';
    const rightEmpty = right.key === '';
    if (leftEmpty || rightEmpty) {
      // Empty cells stay at the bottom in both directions.
      if (leftEmpty && rightEmpty) {return left.position - right.position;}
      return leftEmpty ? 1 : -1;
    }
    const diff = compareCellValues(left.key, right.key);
    if (diff !== 0) {return ascending ? diff : -diff;}
    return left.position - right.position;
  });

  return [...prefix, ...header, ...decorated.map(item => item.row)];
}
