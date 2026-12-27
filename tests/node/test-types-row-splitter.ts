import type {Duplex} from 'node:stream';

import test from 'tape-six';
import rowSplitter from '../../src/utils/row-splitter.js';
import type {RowSource, RowSplitterItem, RowSplitterOptions} from '../../src/utils/row-splitter.js';
import webRowSplitter from '../../src/web/utils/row-splitter.js';

test('types: rowSplitter', t => {
  interface Employee {
    name: string;
    department: string;
  }
  const typed: RowSource<Employee> = rowSplitter<Employee>({separator: '\t'});
  t.equal(typeof typed, 'function');

  const arrays: RowSource<string[]> = rowSplitter({header: false});
  t.equal(typeof arrays, 'function');

  const objects: RowSource = webRowSplitter();
  t.equal(typeof objects, 'function');

  const item: RowSplitterItem<Employee> = {key: 0, value: {name: 'Ann', department: 'sales'}};
  const name: string = item.value.name;
  t.equal(name, 'Ann');

  const options: RowSplitterOptions = {header: true, fieldPrefix: 'column', maxRowLength: Infinity, ignoreBOM: false, highWaterMark: 4};
  const stream: Duplex = rowSplitter.asStream(options);
  t.ok(stream);

  const pair: {readable: ReadableStream; writable: WritableStream} = webRowSplitter.asWebStream({separator: ';'});
  t.ok(pair);
});
