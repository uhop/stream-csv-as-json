import test from 'tape-six';
import {createReadStream} from 'node:fs';
import {createGunzip} from 'node:zlib';
import chain from 'stream-chain';
import streamValues from 'stream-json/streamers/stream-values.js';

import parser from '../../src/parser.js';
import asObjects from '../../src/as-objects.js';
import rowSplitter from '../../src/utils/row-splitter.js';

import {chunksOf, drain, everySplit, readString} from '../helpers.js';

const BOM = String.fromCharCode(0xfeff);

const rowsOf = async (chunks, options) => (await drain(chain([readString(chunks), rowSplitter(options)]))).map(({value}) => value);

const failureOf = async (chunks, options) => {
  try {
    await rowsOf(chunks, options);
  } catch (error) {
    return error;
  }
  return null;
};

test('rowSplitter: every split gives the same items', async t => {
  const input = 'name,note\r\nAnn,"é,\r\n""😀"""\r\nBob,\r\n';
  for (const [title, chunks] of everySplit(input)) {
    t.deepEqual(
      await drain(chain([readString(chunks), rowSplitter()])),
      [
        {key: 0, value: {name: 'Ann', note: 'é,\r\n"😀"'}},
        {key: 1, value: {name: 'Bob', note: ''}}
      ],
      title
    );
  }
});

test('rowSplitter: header: false gives arrays', async t => {
  for (const [title, chunks] of everySplit('a,"b"\n\nc\r1,2,3')) {
    t.deepEqual(
      await drain(chain([readString(chunks), rowSplitter({header: false})])),
      [['a', 'b'], [], ['c'], ['1', '2', '3']].map((value, key) => ({key, value})),
      title
    );
  }
});

const sample = () => [createReadStream(new URL('../data/sample.csv.gz', import.meta.url)), createGunzip()];

test('rowSplitter: a large file gives the items of the token pipeline', async t => {
  const same = async (stages, options) => {
    const expected = await drain(chain([...sample(), ...stages, streamValues()])),
      items = await drain(chain([...sample(), rowSplitter(options)]));
    t.ok(expected.length > 18000, 'the whole file is read');
    t.equal(JSON.stringify(items), JSON.stringify(expected), JSON.stringify(options));
  };
  const packed = {streamValues: false};
  await same([parser(packed), asObjects(packed)], {});
  await same([parser(packed)], {header: false});
});

test('rowSplitter: uneven rows and names', async t => {
  t.deepEqual(await rowsOf(['a,,a\r\n1\r\n\r\n1,2,3,4\r\n']), [{a: '1'}, {}, {a: '3', field1: '2', field3: '4'}]);
  t.deepEqual(await rowsOf(['a,\r\n1,2,3'], {fieldPrefix: 'column'}), [{a: '1', column1: '2', column2: '3'}]);
  t.deepEqual(await rowsOf(['a,b\r\n']), [], 'a header alone');
  t.deepEqual(await rowsOf(['']), [], 'no input');
});

test('rowSplitter: __proto__ is an own property', async t => {
  const [row] = await rowsOf(['__proto__,b\r\n1,2\r\n']);
  t.deepEqual(Object.entries(row), [
    ['__proto__', '1'],
    ['b', '2']
  ]);
  t.equal(Object.getPrototypeOf(row), Object.prototype);
});

test('rowSplitter: separator', async t => {
  for (const separator of ['\t', ';', '|', '-', '^', ' ']) {
    t.deepEqual(
      await rowsOf([['a', 'b'].join(separator) + '\r\n' + ['1,', '"' + separator + '"'].join(separator)], {separator}),
      [{a: '1,', b: separator}],
      JSON.stringify(separator)
    );
  }
  t.throws(() => rowSplitter({separator: '||'}), RangeError, 'two characters');
  t.throws(() => rowSplitter({separator: ''}), RangeError, 'none');
});

test('rowSplitter: byte-order mark', async t => {
  for (const [title, chunks] of everySplit(BOM + 'a\r\n1\r\n')) {
    t.deepEqual(await rowsOf(chunks), [{a: '1'}], title);
    t.deepEqual(await rowsOf(chunks, {ignoreBOM: true}), [{[BOM + 'a']: '1'}], 'ignoreBOM, ' + title);
  }
});

test('rowSplitter: malformed quoted fields name their row', async t => {
  for (const [input, message] of [
    ['a\r\n1\r\n"2', /unterminated quoted field in row 1$/],
    ['a\r\n"1"2\r\n', /unexpected character after a quoted field in row 0$/],
    ['"a', /unterminated quoted field in the header row$/]
  ]) {
    for (const [title, chunks] of everySplit(input)) {
      const error = await failureOf(chunks);
      t.ok(error instanceof SyntaxError, title);
      t.ok(message.test(error.message), error.message);
    }
  }
});

test('rowSplitter: maxRowLength', async t => {
  const input = 'a,b\r\nabcdefgh,"ijkl"\r\n1,2\r\n',
    run = (size, maxRowLength) => failureOf(chunksOf(input, size), {maxRowLength});
  t.ok((await run(1, 12)) instanceof RangeError, 'a row held past the limit');
  t.equal(await run(1, 13), null, 'a row held within the limit: its text and one more for the field that ended');
  t.equal(await run(input.length, 1), null, 'a row that ends in its first chunk is not held');
  t.equal(await run(1, Infinity), null, 'Infinity removes the limit');
  t.ok((await failureOf(chunksOf(','.repeat(100), 5), {maxRowLength: 50})) instanceof RangeError, 'empty fields count');
  t.ok((await failureOf(chunksOf('"' + 'x'.repeat(100), 5), {maxRowLength: 50})) instanceof RangeError, 'an unterminated quote');
});

test('rowSplitter: maxRowLength defaults to 64 Mi code units', async t => {
  const block = 'x'.repeat(2 ** 20),
    blocks = Array.from({length: 64}, () => block);
  t.equal(await failureOf(['"', ...blocks, '"\r\n']), null);
  t.ok((await failureOf(['"', ...blocks, 'x', '"\r\n'])) instanceof RangeError);
});

test('rowSplitter: stream adapters', async t => {
  const input = 'a\r\n1\r\n2\r\n',
    expected = [
      {key: 0, value: {a: '1'}},
      {key: 1, value: {a: '2'}}
    ];
  t.deepEqual(await drain(readString([input]).pipe(rowSplitter.asStream())), expected, 'asStream');
  const {readable, writable} = rowSplitter.asWebStream(),
    written = new Blob([input]).stream().pipeTo(writable);
  t.deepEqual(await drain(readable), expected, 'asWebStream');
  await written;
});
