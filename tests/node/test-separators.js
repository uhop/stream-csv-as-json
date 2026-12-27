import test from 'tape-six';
import {getManyValues, none} from 'stream-chain/core';

import {csvParser} from '../../src/parser.js';
import stringer from '../../src/stringer.js';

import {chunksOf} from '../helpers.js';

const rowsOf = (chunks, options) => {
  const parse = csvParser(options),
    rows = [];
  for (const chunk of [...chunks, none]) {
    const result = parse(chunk);
    if (result === none) continue;
    for (const token of getManyValues(result)) {
      if (token.name === 'startArray') rows.push([]);
      else if (token.name === 'stringValue') rows[rows.length - 1].push(token.value);
    }
  }
  return rows;
};

const textOf = (rows, options) => {
  const write = stringer(options);
  let text = '';
  for (const row of rows) {
    const fields = row.flatMap(value => [{name: 'startString'}, {name: 'stringChunk', value}, {name: 'endString'}, {name: 'stringValue', value}]);
    for (const token of [{name: 'startArray'}, ...fields, {name: 'endArray'}]) {
      const result = write(token);
      if (result !== none) text += result;
    }
  }
  return text;
};

const survives = (separator, useValues) => {
  const rows = [
    ['a', separator, separator.charAt(0), 'b' + separator + 'c', ''],
    ['"', '\r\n', '-', '$', 'end']
  ];
  try {
    const text = textOf(rows, {separator, useValues});
    return [text.length, 1].every(size => JSON.stringify(rowsOf(chunksOf(text, size), {separator})) === JSON.stringify(rows));
  } catch {
    return false;
  }
};

const punctuation = Array.from({length: 0x7f - 0x20}, (_, i) => String.fromCharCode(0x20 + i)).filter(char => !/[A-Za-z0-9"]/.test(char)),
  separators = [...punctuation, ...punctuation.flatMap(first => punctuation.map(second => first + second)), '\t', '---', 'a-z'];

for (const useValues of [false, true]) {
  test('separators: every one or two punctuation characters survive a round-trip, useValues: ' + useValues, t => {
    t.deepEqual(
      separators.filter(separator => !survives(separator, useValues)),
      []
    );
  });
}
