// @ts-self-types="./as-objects.d.ts"

import {flushable, many, none} from 'stream-chain/core';

// 64 Mi units: the names of a header this long take about 330 MiB, so the error comes before a small heap runs out
const DEFAULT_MAX_HEADER_LENGTH = 2 ** 26;

const tokenStartObject = {name: 'startObject'},
  tokenEndObject = {name: 'endObject'},
  tokenStartKey = {name: 'startKey'},
  tokenEndKey = {name: 'endKey'};

const asObjects = options => {
  let fieldPrefix = 'field';
  let packKeys = true,
    streamKeys = true;

  if (options) {
    'packValues' in options && (packKeys = options.packValues);
    'packKeys' in options && (packKeys = options.packKeys);
    'streamValues' in options && (streamKeys = options.streamValues);
    'streamKeys' in options && (streamKeys = options.streamKeys);
    'fieldPrefix' in options && (fieldPrefix = options.fieldPrefix);
  }
  !packKeys && (streamKeys = true);

  const maxHeaderLength = options?.maxHeaderLength ?? DEFAULT_MAX_HEADER_LENGTH;

  const keys = [];
  let headerLength = 0;
  let headerDone = false;
  let headerBuffer = '';
  let headerStreaming = false;
  let fieldIndex = 0;
  let expected = '';
  let passThrough = false;

  const getKey = () => (fieldIndex < keys.length && keys[fieldIndex]) || fieldPrefix + fieldIndex;

  const withKey = chunk => {
    const key = getKey(),
      tokens = [];
    ++fieldIndex;
    streamKeys && tokens.push(tokenStartKey, {name: 'stringChunk', value: key}, tokenEndKey);
    packKeys && tokens.push({name: 'keyValue', value: key});
    tokens.push(chunk);
    return many(tokens);
  };

  const addKey = key => {
    keys.push(key);
    // an empty name takes memory too
    ++headerLength;
  };

  const headerCollector = chunk => {
    switch (chunk.name) {
      case 'endArray':
        headerDone = true;
        break;
      case 'startString':
        headerStreaming = true;
        headerBuffer = '';
        break;
      case 'stringChunk':
        if (headerStreaming) {
          headerBuffer += chunk.value;
          headerLength += chunk.value.length;
        }
        break;
      case 'endString':
        if (headerStreaming) {
          addKey(headerBuffer);
          headerBuffer = '';
        }
        break;
      case 'stringValue':
        if (headerStreaming) {
          headerStreaming = false;
        } else {
          headerLength += chunk.value.length;
          addKey(chunk.value);
        }
        break;
    }
    if (headerLength > maxHeaderLength) throw new RangeError(`asObjects: the header row exceeds maxHeaderLength (${maxHeaderLength})`);
    return none;
  };

  return flushable(chunk => {
    if (chunk === none) return none;

    if (!headerDone) return headerCollector(chunk);

    if (passThrough) {
      if (expected) {
        passThrough = false;
        expected = '';
        if (chunk.name === 'stringValue') {
          return chunk;
        }
        // not the expected stringValue — fall through to process below
      } else {
        if (chunk.name === 'endString') {
          expected = 'stringValue';
        }
        return chunk;
      }
    }

    switch (chunk.name) {
      case 'startArray':
        return tokenStartObject;
      case 'endArray':
        fieldIndex = 0;
        return tokenEndObject;
      case 'startString':
        passThrough = true;
        expected = '';
        return withKey(chunk);
      case 'stringValue':
        return withKey(chunk);
    }
    return none;
  });
};

export default asObjects;
export {asObjects};
