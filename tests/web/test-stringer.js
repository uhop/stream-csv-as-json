// Web-substrate mirror of tests/node/test-stringer.js. Browser-safe: no `node:*`.

import test from 'tape-six';
import {chain} from 'stream-chain/web';
import {none} from 'stream-chain/core';

import parser from '../../src/web/parser.js';
import stringer from '../../src/web/stringer.js';

import {readWebString, drain} from '../web-helpers.js';

const toCsv = array => array.map(row => row.map(value => (/[,\r\n"]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value)).join(',')).join('\r\n');

const stringify = async (table, options) => {
  const out = await drain(chain([readWebString(toCsv(table)), parser(), stringer(options)]));
  return out.join('');
};

test('stringer (web): a leading U+FEFF in a packed field survives a round-trip', async t => {
  for (const separator of [',', '|']) {
    for (const value of ['\uFEFF', '\uFEFFtext']) {
      const input = '"' + value + '"' + separator + 'x\r\n';
      const csv = (await drain(chain([readWebString(input), parser({separator}), stringer({useValues: true, separator})]))).join('');
      const tokens = await drain(chain([readWebString(csv), parser({separator, streamStrings: false})]));
      t.deepEqual(
        tokens.filter(token => token.name === 'stringValue').map(token => token.value),
        [value, 'x']
      );
    }
  }
});

test.asPromise('stringer (web): simple round-trip', async (t, resolve, reject) => {
  try {
    const table = [
      ['1', '', '', '"'],
      ['2', 'three', 'four', 'five']
    ];
    t.equal(await stringify(table), '"1","","",""""\r\n"2","three","four","five"\r\n');
    resolve();
  } catch (e) {
    reject(e);
  }
});

test.asPromise('stringer (web): quoted values', async (t, resolve, reject) => {
  try {
    const table = [
      ['1', ',', '', '"'],
      ['2', 'three\r\n', 'four', 'five']
    ];
    t.equal(await stringify(table), '"1",",","",""""\r\n"2","three\r\n","four","five"\r\n');
    resolve();
  } catch (e) {
    reject(e);
  }
});

test.asPromise('stringer (web): useValues mode', async (t, resolve, reject) => {
  try {
    const table = [
      ['1', '', '', '"'],
      ['2', 'three', 'four', 'five']
    ];
    t.equal(await stringify(table, {useValues: true}), '1,,,""""\r\n2,three,four,five\r\n');
    resolve();
  } catch (e) {
    reject(e);
  }
});

test.asPromise('stringer (web): useValues quoted', async (t, resolve, reject) => {
  try {
    const table = [
      ['1', ',', '', '"'],
      ['2', 'three\r\n', 'four', 'five']
    ];
    t.equal(await stringify(table, {useValues: true}), '1,",",,""""\r\n2,"three\r\n",four,five\r\n');
    resolve();
  } catch (e) {
    reject(e);
  }
});

test.asPromise('stringer (web): custom separator (pipe)', async (t, resolve, reject) => {
  try {
    const table = [
      ['1', '|', '', '"'],
      ['2', 'three\r\n', 'four', 'five']
    ];
    t.equal(await stringify(table, {separator: '|'}), '"1"|"|"|""|""""\r\n"2"|"three\r\n"|"four"|"five"\r\n');
    resolve();
  } catch (e) {
    reject(e);
  }
});

test.asPromise('stringer (web): custom rowTerminator (LF only)', async (t, resolve, reject) => {
  try {
    const table = [
      ['a', 'b'],
      ['1', '2']
    ];
    t.equal(await stringify(table, {rowTerminator: '\n'}), '"a","b"\n"1","2"\n');
    resolve();
  } catch (e) {
    reject(e);
  }
});

test.asPromise('stringer (web): useValues tab separator', async (t, resolve, reject) => {
  try {
    const table = [
      ['1', '\t', '', '"', ''],
      ['2', 'three\r\n', 'four', 'five']
    ];
    t.equal(await stringify(table, {useValues: true, separator: '\t'}), '1\t"\t"\t\t""""\t\r\n2\t"three\r\n"\tfour\tfive\r\n');
    resolve();
  } catch (e) {
    reject(e);
  }
});

const writeTokens = (tokens, options) => {
  const write = stringer(options);
  let out = '';
  for (const token of [...tokens, none]) {
    const result = write(token);
    if (result !== none) out += result;
  }
  return out;
};

const field = value => [{name: 'startString'}, {name: 'stringChunk', value}, {name: 'endString'}, {name: 'stringValue', value}];
const key = value => [{name: 'startKey'}, {name: 'stringChunk', value}, {name: 'endKey'}, {name: 'keyValue', value}];

test('stringer (web): object tokens are ignored', t => {
  const row = [{name: 'startArray'}, ...field('1'), ...field('two'), {name: 'endArray'}];
  const withObjectTokens = [
    {name: 'startObject'},
    {name: 'startArray'},
    ...key('a'),
    ...field('1'),
    ...key('b'),
    ...field('two'),
    {name: 'endArray'},
    {name: 'endObject'}
  ];
  for (const options of [undefined, {useValues: true}]) {
    t.equal(writeTokens(withObjectTokens, options), writeTokens(row, options), JSON.stringify(options ?? {}));
  }
});

test('stringer (web): useValues writes a row of one empty field as ""', t => {
  const rows = [
    {name: 'startArray'},
    {name: 'stringValue', value: ''},
    {name: 'endArray'},
    {name: 'startArray'},
    {name: 'stringValue', value: 'a'},
    {name: 'endArray'}
  ];
  t.equal(writeTokens(rows, {useValues: true}), '""\r\na\r\n');
});
