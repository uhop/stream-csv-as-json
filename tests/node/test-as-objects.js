import test from 'tape-six';
import chain from 'stream-chain';

import parser from '../../src/parser.js';
import asObjects from '../../src/as-objects.js';
import Assembler from 'stream-json/assembler.js';

import {drain, everySplit, readString} from '../helpers.js';

const assemble = tokens => {
  const asm = new Assembler(),
    result = [];
  for (const token of tokens) {
    asm.consume(token);
    if (asm.done) result.push(asm.current);
  }
  return result;
};

test.asPromise('as-objects: simple', (t, resolve, reject) => {
  const input = 'alpha,beta,gamma\r\n1,,"",""""\r\n2,three,"four",five\r\n',
    expected = [
      {alpha: '1', beta: '', gamma: '', field3: '"'},
      {alpha: '2', beta: 'three', gamma: 'four', field3: 'five'}
    ],
    result = [];

  const pipeline = chain([readString(input), parser(), asObjects()]);
  const asm = new Assembler();

  pipeline.on('data', token => {
    asm[token.name] && asm[token.name](token.value);
    if (asm.done) result.push(asm.current);
  });
  pipeline.on('error', reject);
  pipeline.on('end', () => {
    t.deepEqual(result, expected);
    resolve();
  });
});

test.asPromise('as-objects: header captures from packed-only parser (streamStrings: false)', (t, resolve, reject) => {
  const input = 'alpha,beta,gamma\r\n1,,"",""""\r\n2,three,"four",five\r\n',
    expected = [
      {alpha: '1', beta: '', gamma: '', field3: '"'},
      {alpha: '2', beta: 'three', gamma: 'four', field3: 'five'}
    ],
    result = [];

  const pipeline = chain([readString(input), parser({streamStrings: false}), asObjects()]);
  const asm = new Assembler();

  pipeline.on('data', token => {
    asm[token.name] && asm[token.name](token.value);
    if (asm.done) result.push(asm.current);
  });
  pipeline.on('error', reject);
  pipeline.on('end', () => {
    t.deepEqual(result, expected);
    resolve();
  });
});

test.asPromise('as-objects: custom fieldPrefix', (t, resolve, reject) => {
  const input = 'alpha,,gamma\r\n1,,"",""""\r\n2,three,"four",five\r\n',
    expected = [
      {alpha: '1', column1: '', gamma: '', column3: '"'},
      {alpha: '2', column1: 'three', gamma: 'four', column3: 'five'}
    ],
    result = [];

  const pipeline = chain([readString(input), parser({useValues: true}), asObjects({fieldPrefix: 'column'})]);
  const asm = new Assembler();

  pipeline.on('data', token => {
    asm[token.name] && asm[token.name](token.value);
    if (asm.done) result.push(asm.current);
  });
  pipeline.on('error', reject);
  pipeline.on('end', () => {
    t.deepEqual(result, expected);
    resolve();
  });
});

test.asPromise('as-objects: useStringValues header', (t, resolve, reject) => {
  const input = 'alpha,beta,gamma\r\n1,two,3\r\n',
    expected = [{alpha: '1', beta: 'two', gamma: '3'}],
    result = [];

  const pipeline = chain([readString(input), parser(), asObjects({useStringValues: true})]);
  const asm = new Assembler();

  pipeline.on('data', token => {
    asm[token.name] && asm[token.name](token.value);
    if (asm.done) result.push(asm.current);
  });
  pipeline.on('error', reject);
  pipeline.on('end', () => {
    t.deepEqual(result, expected);
    resolve();
  });
});

test.asPromise('as-objects: withParser pipeline', (t, resolve, reject) => {
  const input = 'a,b\r\n1,2\r\n',
    expected = [{a: '1', b: '2'}],
    result = [];

  const pipeline = chain([readString(input), asObjects.withParser()]);
  const asm = new Assembler();

  pipeline.on('data', token => {
    asm[token.name] && asm[token.name](token.value);
    if (asm.done) result.push(asm.current);
  });
  pipeline.on('error', reject);
  pipeline.on('end', () => {
    t.deepEqual(result, expected);
    resolve();
  });
});

test('as-objects: every split gives the same objects', async t => {
  const input = 'é😀,"b ""b"",\r\n",,d\r\n1,2,3,4\r\n5,"6",,8,9\r\n',
    expected = [
      {'é😀': '1', 'b "b",\r\n': '2', field2: '3', d: '4'},
      {'é😀': '5', 'b "b",\r\n': '6', field2: '', d: '8', field4: '9'}
    ];
  for (const options of [{}, {streamStrings: false}]) {
    for (const [title, chunks] of everySplit(input)) {
      t.deepEqual(assemble(await drain(chain([readString(chunks), parser(options), asObjects()]))), expected, JSON.stringify(options) + ', ' + title);
    }
  }
});

test('as-objects: emits a key in front of each field', async t => {
  for (const [options, expected] of [
    [
      {},
      'startObject startKey stringChunk:a endKey keyValue:a startString stringChunk:1 endString stringValue:1 ' +
        'startKey stringChunk:field1 endKey keyValue:field1 startString endString stringValue: endObject startObject endObject'
    ],
    [{streamValues: false}, 'startObject keyValue:a stringValue:1 keyValue:field1 stringValue: endObject startObject endObject']
  ]) {
    const tokens = await drain(chain([readString('a\r\n1,\r\n\r\n'), parser(options), asObjects(options)]));
    t.equal(tokens.map(({name, value}) => (value === undefined ? name : name + ':' + value)).join(' '), expected, JSON.stringify(options));
  }
});
