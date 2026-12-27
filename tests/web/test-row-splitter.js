// Web-substrate mirror of tests/node/test-row-splitter.js. Browser-safe: no node imports.

import test from 'tape-six';
import {chain} from 'stream-chain/web';

import rowSplitter from '../../src/web/utils/row-splitter.js';

import {drain, everySplit, readWebString} from '../web-helpers.js';

const run = (chunks, options) => drain(chain([readWebString(chunks), rowSplitter(options)]));

test('rowSplitter (web): every split gives the same items', async t => {
  for (const [title, chunks] of everySplit('name,note\r\nAnn,"é,\r\n""😀"""\r\nBob,\r\n')) {
    t.deepEqual(
      await run(chunks),
      [
        {key: 0, value: {name: 'Ann', note: 'é,\r\n"😀"'}},
        {key: 1, value: {name: 'Bob', note: ''}}
      ],
      title
    );
  }
});

test('rowSplitter (web): header: false gives arrays', async t => {
  t.deepEqual(await run(['a,b\r\n1\r\n'], {header: false}), [
    {key: 0, value: ['a', 'b']},
    {key: 1, value: ['1']}
  ]);
});

test('rowSplitter (web): errors', async t => {
  await t.rejects(run(['a\r\n"1']), SyntaxError, 'an unterminated quote');
  await t.rejects(run(['a\r\n', '12', '34'], {maxRowLength: 3}), RangeError, 'a row past the limit');
});

test('rowSplitter (web): asWebStream', async t => {
  const pair = rowSplitter.asWebStream(),
    written = readWebString('a\r\n1\r\n').pipeTo(pair.writable);
  t.deepEqual(await drain(pair.readable), [{key: 0, value: {a: '1'}}]);
  await written;
});
