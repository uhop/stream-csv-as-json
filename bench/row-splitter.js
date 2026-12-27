// nano-bench: rows as objects, by tokens and straight from text. Run: `npm run bench -- --isolate --repeat 5 bench/row-splitter.js`
// Both variants give the same items from about 250 KB of CSV in 16 KB byte chunks.

import chain from 'stream-chain';
import streamValues from 'stream-json/streamers/stream-values.js';
import {Readable} from 'node:stream';

import parser from '../src/parser.js';
import asObjects from '../src/as-objects.js';
import rowSplitter from '../src/utils/row-splitter.js';

const rows = Array.from({length: 4000}, (_, i) => [i, 'item-' + i + '-' + 'x'.repeat(12), '"quoted, value ' + i + '"', i * 1.5, i % 2 === 0].join(',')),
  bytes = Buffer.from('id,name,note,score,active\r\n' + rows.join('\r\n') + '\r\n'),
  chunks = [];
for (let i = 0; i < bytes.length; i += 1 << 14) chunks.push(bytes.subarray(i, i + (1 << 14)));

const count = pipeline =>
  new Promise((resolve, reject) => {
    let items = 0;
    pipeline.on('data', () => ++items);
    pipeline.on('end', () => resolve(items));
    pipeline.on('error', reject);
  });

export default {
  async ['parser + asObjects + streamValues'](n) {
    let items = 0;
    for (let i = 0; i < n; ++i) {
      items += await count(chain([Readable.from(chunks), parser({streamValues: false}), asObjects({streamValues: false}), streamValues()]));
    }
    return items;
  },
  async rowSplitter(n) {
    let items = 0;
    for (let i = 0; i < n; ++i) items += await count(chain([Readable.from(chunks), rowSplitter()]));
    return items;
  }
};
