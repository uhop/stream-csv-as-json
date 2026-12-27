// @ts-self-types="./row-splitter.d.ts"

import {flushable, gen, many, none} from 'stream-chain/core';
import fixUtf8Stream from 'stream-chain/utils/fixUtf8Stream.js';

const ASCII_QUOTE = 0x22,
  ASCII_LF = 0x0a,
  ASCII_CR = 0x0d;

// where the scan is
const ROW_START = 0,
  FIELD_START = 1,
  TEXT = 2,
  QUOTED = 3,
  AFTER_QUOTE = 4;

// 64 Mi units, as maxHeaderLength of asObjects: the error comes before a small heap runs out
const DEFAULT_MAX_ROW_LENGTH = 2 ** 26;

const toObject = (names, fields, fieldPrefix) => {
  const object = {};
  for (let i = 0; i < fields.length; ++i) {
    const name = i < names.length ? names[i] : fieldPrefix + i;
    if (name === '__proto__') {
      Object.defineProperty(object, name, {value: fields[i], configurable: true, enumerable: true, writable: true});
    } else {
      object[name] = fields[i];
    }
  }
  return object;
};

const csvRowSplitter = options => {
  const {header = true, separator = ',', fieldPrefix = 'field', maxRowLength = DEFAULT_MAX_ROW_LENGTH} = options ?? {};
  if (separator.length !== 1) throw new RangeError(`rowSplitter: the separator must be one character, and it is ${JSON.stringify(separator)}`);
  const sepCode = separator.charCodeAt(0);

  let state = ROW_START,
    names = null,
    row = [],
    held = '',
    key = 0,
    skipLF = false,
    measuredFields = 0,
    rowLength = 0;

  const inHeader = () => header && !names;

  const malformed = what => new SyntaxError(`rowSplitter: ${what} in ${inHeader() ? 'the header row' : 'row ' + key}`);

  const endRow = items => {
    const fields = row;
    row = [];
    measuredFields = rowLength = 0;
    state = ROW_START;
    if (inHeader()) {
      names = fields.map((name, i) => name || fieldPrefix + i);
      return;
    }
    items.push({key: key++, value: header ? toObject(names, fields, fieldPrefix) : fields});
  };

  const endField = (text, code, items) => {
    row.push(text);
    held = '';
    if (code === sepCode) {
      state = FIELD_START;
      return;
    }
    endRow(items);
    skipLF = code === ASCII_CR;
  };

  return flushable(chunk => {
    const items = [];

    if (chunk === none) {
      if (state === QUOTED) throw malformed('an unterminated quoted field');
      if (state !== ROW_START) endField(held, ASCII_LF, items);
      return items.length ? many(items) : none;
    }

    let i = 0;
    while (i < chunk.length) {
      if (state === QUOTED) {
        const end = chunk.indexOf('"', i);
        if (end < 0) {
          held += chunk.slice(i);
          break;
        }
        held += chunk.slice(i, end);
        i = end + 1;
        state = AFTER_QUOTE;
        continue;
      }

      let code = chunk.charCodeAt(i);

      if (state === AFTER_QUOTE) {
        ++i;
        if (code === ASCII_QUOTE) {
          held += '"';
          state = QUOTED;
          continue;
        }
        if (code !== sepCode && code !== ASCII_CR && code !== ASCII_LF) throw malformed('an unexpected character after a quoted field');
        endField(held, code, items);
        continue;
      }

      if (state === ROW_START) {
        const isRestOfCRLF = skipLF && code === ASCII_LF;
        skipLF = false;
        if (isRestOfCRLF) {
          ++i;
          continue;
        }
        if (code === ASCII_CR || code === ASCII_LF) {
          ++i;
          endRow(items);
          skipLF = code === ASCII_CR;
          continue;
        }
      }

      if (state !== TEXT && code === ASCII_QUOTE) {
        ++i;
        state = QUOTED;
        continue;
      }

      let end = i;
      while (end < chunk.length && code !== sepCode && code !== ASCII_CR && code !== ASCII_LF) code = chunk.charCodeAt(++end);
      if (end === chunk.length) {
        held += chunk.slice(i);
        state = TEXT;
        break;
      }
      endField(held + chunk.slice(i, end), code, items);
      i = end + 1;
    }

    // once per chunk: it bounds what is held between chunks and stays off the hot path
    for (; measuredFields < row.length; ++measuredFields) rowLength += row[measuredFields].length + 1;
    if (rowLength + held.length > maxRowLength) throw new RangeError(`rowSplitter: a row exceeds maxRowLength (${maxRowLength})`);

    return items.length ? many(items) : none;
  });
};

const rowSplitter = options => gen(fixUtf8Stream(options), csvRowSplitter(options));

export default rowSplitter;
export {rowSplitter, csvRowSplitter};
