// Pure helpers for structural edits on parsed rows.

/**
 * The row Papa Parse returns after a final newline (a single empty field) is
 * the end of the file, not a record. Structural edits leave it alone so the
 * file keeps its final newline and gains no row of empty cells.
 */
export function splitFileEnd(rows: string[][]): { body: string[][]; end: string[][] } {
  const last = rows[rows.length - 1];
  if (rows.length > 1 && last && last.length <= 1 && (last[0] ?? '') === '') {
    return { body: rows.slice(0, -1), end: [last] };
  }
  return { body: rows, end: [] };
}

/** Insert `count` empty columns at `index` in every record. */
export function insertColumnsIntoRows(rows: string[][], index: number, count: number): string[][] {
  const { body, end } = splitFileEnd(rows);
  const blanks = Array.from({ length: Math.max(0, count) }, () => '');
  const next = body.map(row => {
    const copy = row.slice();
    while (copy.length < index) {copy.push('');}
    copy.splice(index, 0, ...blanks);
    return copy;
  });
  return [...next, ...end];
}

/**
 * Rearrange columns by `columnOrder` (the source column for each position).
 * A record keeps at least its original number of fields, so a full row with
 * an empty last cell does not lose that field and become ragged.
 */
export function reorderColumnsInRows(rows: string[][], columnOrder: number[]): string[][] {
  const { body, end } = splitFileEnd(rows);
  const width = columnOrder.length;
  const next = body.map(row => {
    const normalized = Array.from({ length: width }, (_, i) => row[i] ?? '');
    const moved = columnOrder.map(colIdx => normalized[colIdx] ?? '');
    while (moved.length > row.length && moved[moved.length - 1] === '') {moved.pop();}
    return moved;
  });
  return [...next, ...end];
}
