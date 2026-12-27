import {Readable, Writable} from 'node:stream';

import {chunksOf} from './web-helpers.js';

export {chunksOf, drain, everySplit, readWebString, writeAndCollect} from './web-helpers.js';

export const readString = (input, quant, options) =>
  new Readable({
    objectMode: true,
    ...options,
    read() {
      const chunks = Array.isArray(input) ? input : quant ? chunksOf(input, quant) : [input];
      for (const chunk of chunks) this.push(chunk, 'utf8');
      this.push(null);
    }
  });

export const streamToArray = array =>
  new Writable({
    objectMode: true,
    write(chunk, _, callback) {
      array.push(chunk);
      callback(null);
    }
  });

export default readString;
