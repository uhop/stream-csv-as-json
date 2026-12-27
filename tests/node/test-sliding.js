import test from 'tape-six';
import chain from 'stream-chain';

import parser from '../../src/parser.js';
import Assembler from 'stream-json/assembler.js';

import {drain, everySplit, readString} from '../helpers.js';

const input = '1,,"",""""\r\n2,three,"é,\r\n""😀""",five\r\r\n\n"last"',
  expected = [['1', '', '', '"'], ['2', 'three', 'é,\r\n"😀"', 'five'], [], [], ['last']];

for (const options of [{}, {streamStrings: false}]) {
  test('parser: every split gives the same rows, ' + JSON.stringify(options), async t => {
    for (const [title, chunks] of everySplit(input)) {
      const asm = new Assembler(),
        rows = [];
      for (const token of await drain(chain([readString(chunks), parser(options)]))) {
        asm.consume(token);
        if (asm.done) rows.push(asm.current);
      }
      t.deepEqual(rows, expected, title);
    }
  });
}
