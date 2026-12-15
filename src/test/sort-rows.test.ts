import assert from 'assert';
import { test } from 'node:test';
import { countTrailingEmptyRows, sortRowsByColumn } from '../sort-rows';
import { applyDataTool } from '../data-tools';

const col = (rows: string[][], index = 0) => rows.map(row => row[index]);

test('sorting never erases cells whose text is NaN', () => {
  const out = sortRowsByColumn([['b', 'NaN'], ['a', 'Nan'], ['c', 'nan']], 0, true, false, 0);
  assert.deepStrictEqual(out, [['a', 'Nan'], ['b', 'NaN'], ['c', 'nan']]);
});

test('text with numbers sorts in natural order', () => {
  const out = sortRowsByColumn([['item10'], ['item2'], ['item1']], 0, true, false, 0);
  assert.deepStrictEqual(col(out), ['item1', 'item2', 'item10']);
});

test('partial numbers are not truncated to their leading digits', () => {
  const out = sortRowsByColumn([['2-10'], ['2-9'], ['2-1']], 0, true, false, 0);
  assert.deepStrictEqual(col(out), ['2-1', '2-9', '2-10']);
});

test('plain numbers, including thousands separators, sort numerically', () => {
  const out = sortRowsByColumn([['1,000'], ['999'], ['-5'], ['1.5'], ['1.25']], 0, true, false, 0);
  assert.deepStrictEqual(col(out), ['-5', '1.25', '1.5', '999', '1,000']);
});

test('equal keys keep their order in both directions', () => {
  const rows = [['1', 'first'], ['2', 'x'], ['1', 'second']];
  assert.deepStrictEqual(col(sortRowsByColumn(rows, 0, true, false, 0), 1), ['first', 'second', 'x']);
  assert.deepStrictEqual(col(sortRowsByColumn(rows, 0, false, false, 0), 1), ['x', 'first', 'second']);
});

test('header and hidden rows stay in place', () => {
  const rows = [['# meta'], ['name'], ['b'], ['a'], ['']];
  assert.deepStrictEqual(sortRowsByColumn(rows, 0, true, true, 1), [['# meta'], ['name'], ['a'], ['b']]);
});

test('the trailing empty rows that sort drops can be restored', () => {
  const rows = [['b'], ['a'], ['']];
  assert.equal(countTrailingEmptyRows(rows), 1);
  assert.equal(countTrailingEmptyRows([['a']]), 0);
  assert.equal(countTrailingEmptyRows([['a'], ['', ''], ['']]), 2);
});

test('data tools keep the final newline of the file', () => {
  const rows = [['id', 'v'], ['1', 'a'], ['1', 'a'], ['']];
  const dupes = applyDataTool(rows, { action: 'removeDuplicates' });
  assert.deepStrictEqual(dupes.rows, [['id', 'v'], ['1', 'a'], ['']]);
  assert.equal(dupes.removedRows, 1);
  const empty = applyDataTool([['a'], ['b'], ['']], { action: 'removeEmptyRows' });
  assert.deepStrictEqual(empty.rows, [['a'], ['b'], ['']]);
  assert.equal(empty.removedRows, 0);
  const upper = applyDataTool([['a'], ['']], { action: 'uppercase' });
  assert.deepStrictEqual(upper.rows, [['A'], ['']]);
});
