import test from 'tape-six';
import {getManyValues, isMany, none} from 'stream-chain/core';

import {csvParser} from '../../src/parser.js';
import stringer from '../../src/stringer.js';
import {csvRowSplitter} from '../../src/core/utils/row-splitter.js';

// the grammar written out plainly, as the reference: the rows of a text, or null when it is malformed
const referenceRows = (text, separator) => {
  const rows = [];
  let i = 0;
  const skipTerminator = () => {
    const match = /^(?:\r\n?|\n)/.exec(text.slice(i));
    if (match) i += match[0].length;
    return !!match;
  };
  const atFieldText = () => i < text.length && !text.startsWith(separator, i) && !/[\r\n]/.test(text[i]);
  while (i < text.length) {
    const row = [];
    rows.push(row);
    if (skipTerminator()) continue;
    for (;;) {
      let field = '';
      if (text[i] === '"') {
        const match = /^"((?:[^"]|"")*)"(?!")/.exec(text.slice(i));
        if (!match) return null;
        field = match[1].replace(/""/g, '"');
        i += match[0].length;
        if (atFieldText()) return null;
      } else {
        while (atFieldText()) field += text[i++];
      }
      row.push(field);
      if (!text.startsWith(separator, i)) break;
      i += separator.length;
    }
    skipTerminator();
  }
  return rows;
};

const valuesOf = output => (output === none ? [] : isMany(output) ? getManyValues(output) : [output]);

const parsedRows = (chunks, options) => {
  const parse = csvParser(options),
    rows = [];
  let streamed = '';
  try {
    for (const chunk of [...chunks, none]) {
      for (const {name, value} of valuesOf(parse(chunk))) {
        if (name === 'startArray') rows.push([]);
        else if (name === 'startString') streamed = '';
        else if (name === 'stringChunk') streamed += value;
        else if (name === (options.packStrings === false ? 'endString' : 'stringValue')) {
          if (options.packStrings !== false && options.streamStrings !== false && streamed !== value) return 'the streamed and the packed values differ';
          rows[rows.length - 1].push(value ?? streamed);
        }
      }
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return null;
  }
  return rows;
};

const everySequence = function* (items, maxLength, prefix = []) {
  yield prefix;
  if (prefix.length < maxLength) for (const item of items) yield* everySequence(items, maxLength, [...prefix, item]);
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

for (const [separator, lexemes, maxLength] of [
  [',', ['a', ',', '"', '\r', '\n'], 6],
  ['||', ['a', '|', '||', '"', '\r', '\n'], 5]
]) {
  test('parser: every short sequence of lexemes gives the rows of the reference, separator ' + separator, t => {
    const wrong = [];
    for (const sequence of everySequence(lexemes, maxLength)) {
      const text = sequence.join(''),
        expected = referenceRows(text, separator);
      for (const chunks of [[text], sequence]) {
        for (const options of [{}, {streamStrings: false}, {packStrings: false}]) {
          if (!same(parsedRows(chunks, {...options, separator}), expected)) wrong.push([options, ...chunks]);
        }
      }
    }
    t.deepEqual(wrong.slice(0, 10), [], 'whole and lexeme by lexeme, in each packing mode');
  });
}

const splitRows = (chunks, options) => {
  const split = csvRowSplitter(options);
  try {
    return [...chunks, none].flatMap(chunk => valuesOf(split(chunk)));
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return null;
  }
};

const itemsOf = rows => rows && rows.map((value, key) => ({key, value}));

const objectsOf = ([names, ...rows]) => rows.map(row => Object.fromEntries(row.map((value, i) => [(i < names.length && names[i]) || 'field' + i, value])));

test('rowSplitter: every short sequence of lexemes gives the rows of the reference', t => {
  const wrong = [];
  for (const sequence of everySequence(['a', ',', '"', '\r', '\n'], 6)) {
    const text = sequence.join(''),
      rows = referenceRows(text, ',');
    for (const chunks of [[text], sequence]) {
      if (!same(splitRows(chunks, {header: false}), itemsOf(rows))) wrong.push(['arrays', ...chunks]);
      if (!same(splitRows(chunks), itemsOf(rows && objectsOf(rows.length ? rows : [[]])))) wrong.push(['objects', ...chunks]);
    }
  }
  t.deepEqual(wrong.slice(0, 10), [], 'as arrays and as objects, whole and lexeme by lexeme');
});

test('stringer: every small table reads back as the same rows', t => {
  const wrong = [],
    rows = [...everySequence(['', 'a', ',', '"', '\r', '\n'], 2)];
  for (const first of rows) {
    for (const second of rows) {
      const tokens = [first, second].flatMap(row => [
        {name: 'startArray'},
        ...row.flatMap(value => [{name: 'startString'}, {name: 'stringChunk', value}, {name: 'endString'}, {name: 'stringValue', value}]),
        {name: 'endArray'}
      ]);
      for (const useValues of [false, true]) {
        const write = stringer({useValues}),
          text = [...tokens, none].flatMap(token => valuesOf(write(token))).join('');
        if (!same(referenceRows(text, ','), [first, second])) wrong.push([useValues, first, second]);
      }
    }
  }
  t.deepEqual(wrong.slice(0, 10), []);
});
