import assert from 'assert';
import { test } from 'node:test';
import Module from 'module';
import Papa from 'papaparse';

const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id === 'vscode') {
    return { window: { activeColorTheme: { kind: 1 } }, ColorThemeKind: { Dark: 1 } } as any;
  }
  return originalRequire.apply(this, arguments as any);
};

import { CsvEditorProvider } from '../CsvEditorProvider';
import { CsvDocumentModel } from '../csv-document-model';
import { insertColumnsIntoRows, reorderColumnsInRows, splitFileEnd } from '../row-ops';

const T = CsvEditorProvider.__test;
const BOM = '﻿';

test('editing the first cell keeps the byte order mark', () => {
  assert.equal(T.applyFieldUpdatesPreservingFormat(`${BOM}a,b\n1,2\n`, ',', [{ row: 0, col: 0, value: 'id' }]), `${BOM}id,b\n1,2\n`);
  // A quoted first field after the BOM is still recognised as quoted.
  assert.equal(
    T.applyFieldUpdatesPreservingFormat(`${BOM}"a,1",b\n`, ',', [{ row: 0, col: 1, value: 'x' }]),
    `${BOM}"a,1",x\n`
  );
});

test('in-place cell edits always match a full re-parse (deterministic fuzz)', () => {
  let seed = 42;
  const rnd = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  const atoms = ['a', ' ', '"', ',', ';', '\n', '\r\n', '\r', '\t', '日本'];
  const field = () => Array.from({ length: rnd(4) }, () => atoms[rnd(atoms.length)]).join('');
  for (let i = 0; i < 2000; i++) {
    const delimiter = [',', ';', '\t', '|'][rnd(4)];
    const newline = ['\n', '\r\n', '\r'][rnd(3)];
    const rows = Array.from({ length: 1 + rnd(4) }, () => Array.from({ length: 1 + rnd(3) }, field));
    let text = Papa.unparse(rows, { delimiter, newline });
    if (rnd(3) === 0) {text = BOM + text;}
    if (rnd(2) === 0) {text += newline;}
    const before = new CsvDocumentModel().read(1, text, delimiter);
    if (!before.rows.length) {continue;}
    const row = rnd(before.rows.length);
    const col = rnd(before.rows[row].length);
    const value = field();
    const out = T.applyFieldUpdatesPreservingFormat(text, delimiter, [{ row, col, value }]);
    if (out === undefined) {continue;}
    const after = new CsvDocumentModel().read(2, out, delimiter);
    const expected = before.rows.map(r => r.slice());
    expected[row][col] = value;
    assert.deepStrictEqual(after.rows, expected, JSON.stringify({ text, row, col, value }));
    assert.equal(after.hasBom, before.hasBom);
  }
});

test('pasted plain text keeps stray quote characters', () => {
  assert.deepStrictEqual(T.parseClipboardMatrix('"Hello'), [['"Hello']]);
  assert.deepStrictEqual(T.parseClipboardMatrix('"Hi" there\tb'), [['"Hi" there', 'b']]);
  assert.deepStrictEqual(T.parseClipboardMatrix('a\t"b'), [['a', '"b']]);
  // Properly quoted TSV (as spreadsheets copy it) is still unquoted.
  assert.deepStrictEqual(T.parseClipboardMatrix('"a\nb"\tc\r\n'), [['a\nb', 'c']]);
});

test('pasting empty cells clears them instead of doing nothing', () => {
  assert.deepStrictEqual(T.parseClipboardMatrix('\t'), [['', '']]);
  assert.deepStrictEqual(T.parseClipboardMatrix('a\tb\n\t'), [['a', 'b'], ['', '']]);
  // Only the line left by a trailing newline is dropped.
  assert.deepStrictEqual(T.parseClipboardMatrix('a\tb\r\n'), [['a', 'b']]);
  assert.deepStrictEqual(T.parseClipboardMatrix('a\r\n\r\n'), [['a'], ['']]);
});

test('inserting columns leaves the final newline alone', () => {
  const rows = [['a', 'b'], ['1', '2'], ['']];
  assert.deepStrictEqual(insertColumnsIntoRows(rows, 1, 1), [['a', '', 'b'], ['1', '', '2'], ['']]);
  assert.deepStrictEqual(insertColumnsIntoRows(rows, 3, 2), [['a', 'b', '', '', ''], ['1', '2', '', '', ''], ['']]);
  // A single-column file's empty value row is data, not the file end.
  assert.deepStrictEqual(insertColumnsIntoRows([['x'], [''], ['y']], 0, 1), [['', 'x'], ['', ''], ['', 'y']]);
  const text = new CsvDocumentModel().serialize(insertColumnsIntoRows(rows, 1, 1), {
    rows: [], errors: [], delimiter: ',', lineEnding: '\n', hasBom: false
  });
  assert.equal(text, 'a,,b\n1,,2\n');
});

test('reordering columns keeps every record at full width', () => {
  const rows = [['a', 'b', 'c'], ['1', '2', ''], ['']];
  assert.deepStrictEqual(reorderColumnsInRows(rows, [1, 0, 2]), [['b', 'a', 'c'], ['2', '1', ''], ['']]);
  assert.deepStrictEqual(T.reorderColumns([['a', 'b', 'c'], ['1', '2', '']], [0], 3), [['b', 'c', 'a'], ['2', '', '1']]);
  // A short record does not grow unless a value moves into the new cells.
  assert.deepStrictEqual(reorderColumnsInRows([['a', 'b', 'c'], ['x']], [1, 2, 0]), [['b', 'c', 'a'], ['', '', 'x']]);
  assert.deepStrictEqual(splitFileEnd([['']]), { body: [['']], end: [] });
});

test('typing below the data appends a full-width record and keeps the final newline', () => {
  assert.deepStrictEqual(T.editRows([['a', 'b'], ['1', '2'], ['']], 2, 0, 'x'), [['a', 'b'], ['1', '2'], ['x', ''], ['']]);
  assert.deepStrictEqual(T.editRows([['a', 'b'], ['1', '2']], 2, 0, 'x'), [['a', 'b'], ['1', '2'], ['x', '']]);
  assert.deepStrictEqual(T.editRows([['a', 'b'], ['1', '2'], ['']], 2, 0, ''), [['a', 'b'], ['1', '2'], ['']]);
});

test('links keep a closing parenthesis that belongs to the URL', () => {
  const html = T.formatCellContent('(https://en.wikipedia.org/wiki/Foo_(bar))', true);
  assert.ok(html.includes('data-href="https://en.wikipedia.org/wiki/Foo_(bar)"'), html);
  assert.ok(html.endsWith('</span>)'), html);
  const plain = T.formatCellContent('see https://a.com/path).', true);
  assert.ok(plain.includes('data-href="https://a.com/path"'), plain);
});
