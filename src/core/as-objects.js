// @ts-self-types="./as-objects.d.ts"

import {flushable, many, none} from 'stream-chain/core';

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

  const keys = [];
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
        headerStreaming && (headerBuffer += chunk.value);
        break;
      case 'endString':
        if (headerStreaming) {
          keys.push(headerBuffer);
          headerBuffer = '';
        }
        break;
      case 'stringValue':
        if (headerStreaming) {
          headerStreaming = false;
        } else {
          keys.push(chunk.value);
        }
        break;
    }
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
