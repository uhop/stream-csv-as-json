import test from 'tape-six';
import chain from 'stream-chain';
import {none} from 'stream-chain/core';

import parser from '../../src/parser.js';
import asObjects from '../../src/as-objects.js';

import {drain, everySplit, readString} from '../helpers.js';

const header = 'abcd,"e""f",,gh\r\n',
  // the names abcd, e"f, an empty one, and gh: 9 units, and one more for each name
  headerLength = 13;

const run = (input, parserOptions, options) => drain(chain([readString(input), parser(parserOptions), asObjects(options)]));

for (const parserOptions of [{}, {streamStrings: false}, {packStrings: false}]) {
  test('as-objects: maxHeaderLength, parser options: ' + JSON.stringify(parserOptions), async t => {
    for (const [title, chunks] of everySplit(header + '1,2,3,4\r\n')) {
      await t.rejects(run(chunks, parserOptions, {maxHeaderLength: headerLength - 1}), RangeError, 'past the limit, ' + title);
      await t.resolves(run(chunks, parserOptions, {maxHeaderLength: headerLength}), 'at the limit, ' + title);
    }
    await t.resolves(run(header, parserOptions, {maxHeaderLength: Infinity}), 'Infinity removes the limit');
  });
}

test('as-objects: maxHeaderLength counts empty names', async t => {
  await t.rejects(run(','.repeat(100), {}, {maxHeaderLength: 50}), RangeError);
});

test('as-objects: maxHeaderLength covers the header row only', async t => {
  await t.resolves(run('a,b\r\n' + '12345678901234567890,12345678901234567890\r\n'.repeat(3), {}, {maxHeaderLength: 4}));
});

test('as-objects: maxHeaderLength reaches asObjects through withParser()', async t => {
  await t.rejects(drain(chain([readString(header), asObjects.withParser({maxHeaderLength: 5})])), RangeError);
});

test('as-objects: maxHeaderLength defaults to 64 Mi code units', t => {
  const name = length => ({name: 'stringValue', value: 'x'.repeat(length)});
  t.equal(asObjects()(name(2 ** 26 - 1)), none);
  t.throws(() => asObjects()(name(2 ** 26)), RangeError);
});
