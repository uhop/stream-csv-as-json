import test from 'tape-six';
import chain from 'stream-chain';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

import pipe from 'stream-chain/utils/pipe.js';
import drainPipe from 'stream-chain/utils/drain.js';

import parser from '../../src/parser.js';
import asObjects from '../../src/as-objects.js';
import parseFile from '../../src/file/parser.js';
import DEFAULT_MAX_PACKED_LENGTH from '../../src/core/utils/max-packed-length.js';

import {chunksOf, drain, readString} from '../helpers.js';

const long = 'abcdefghijklmnopqrstuvwxyz0123';

const inputs = {
  unquoted: `x,${long}\r\n`,
  quoted: `x,"${long}"\r\n`,
  'quoted, with escaped quotes': `x,"${long.slice(0, 14)}""${long.slice(15)}"\r\n`
};

const parse = (input, options) => drain(chain([readString(input), parser(options)]));

for (const [kind, text] of Object.entries(inputs)) {
  test('parser: maxPackedLength, a field: ' + kind, async t => {
    const chunks = chunksOf(text, 10);
    await t.rejects(parse(chunks, {maxPackedLength: 15}), RangeError, 'held past the limit');
    await t.resolves(parse(chunks, {maxPackedLength: 30}), 'held within the limit');
    await t.resolves(parse(chunks, {maxPackedLength: Infinity}), 'Infinity removes the limit');
    await t.resolves(parse(chunks, {maxPackedLength: 15, packStrings: false}), 'a streamed field is not held');
    await t.resolves(parse([text], {maxPackedLength: 15}), 'a field that ends in its first chunk is not held');
  });
}

test('parser: maxPackedLength covers one field, not a row', async t => {
  await t.resolves(parse(chunksOf('aaaaaaaa,bbbbbbbb,cccccccc,dddddddd\r\n', 5), {maxPackedLength: 8}));
});

test('parser: maxPackedLength stops an unterminated quoted field', async t => {
  await t.rejects(parse(chunksOf('"' + long.repeat(10), 10), {maxPackedLength: 100}), RangeError);
});

test('maxPackedLength reaches the parser through withParser() and parseFile()', async t => {
  await t.rejects(drain(chain([readString(chunksOf(inputs.quoted, 10)), asObjects.withParser({maxPackedLength: 15})])), RangeError, 'withParser()');
  const dir = await mkdtemp(join(tmpdir(), 'scsv-max-packed-length-'));
  try {
    const path = join(dir, 'long.csv');
    await writeFile(path, inputs.quoted);
    await t.rejects(drainPipe(pipe(parseFile({readBlockSize: 10, maxPackedLength: 15}))(path)), RangeError, 'parseFile()');
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});

test('maxPackedLength defaults to 256 Mi code units', t => {
  t.equal(DEFAULT_MAX_PACKED_LENGTH, 2 ** 28);
});
