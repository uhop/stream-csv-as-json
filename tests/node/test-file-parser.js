import {test} from 'tape-six';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

import {none} from 'stream-chain/defs.js';
import pipe from 'stream-chain/utils/pipe.js';
import drain from 'stream-chain/utils/drain.js';
import Assembler from 'stream-json/assembler.js';

import parseFile, {parser as parseFileAlias} from '../../src/file/parser.js';

const inTempDir = async fn => {
  const dir = await mkdtemp(join(tmpdir(), 'scsv-file-parser-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
};

const rowsOf = async (path, options) => {
  const rows = [];
  const asm = new Assembler();
  await drain(
    pipe(parseFile(options), token => {
      asm[token.name] && asm[token.name](token.value);
      if (asm.done) rows.push(asm.current);
      return none;
    })(path)
  );
  return rows;
};

test('file: parseFile alias export', t => {
  t.equal(typeof parseFile, 'function');
  t.equal(parseFileAlias, parseFile);
});

test.asPromise('parseFile: parses a CSV file into rows', async (t, resolve, reject) => {
  try {
    await inTempDir(async dir => {
      const path = join(dir, 'sample.csv');
      await writeFile(path, 'a,b,c\r\n1,2,3\r\n4,5,6\r\n');
      const rows = await rowsOf(path);
      t.deepEqual(rows, [
        ['a', 'b', 'c'],
        ['1', '2', '3'],
        ['4', '5', '6']
      ]);
    });
    resolve();
  } catch (e) {
    reject(e);
  }
});

const BOM = String.fromCharCode(0xfeff);

test('parseFile: drops a leading BOM', async t => {
  await inTempDir(async dir => {
    const path = join(dir, 'bom.csv');
    await writeFile(path, BOM + 'a,b\r\n');
    t.deepEqual(await rowsOf(path), [['a', 'b']]);
  });
});

test('parseFile: drops one leading U+FEFF, not two', async t => {
  await inTempDir(async dir => {
    const path = join(dir, 'bom2.csv');
    await writeFile(path, BOM + BOM + 'a,b\r\n');
    t.deepEqual(await rowsOf(path), [[BOM + 'a', 'b']]);
  });
});

test('parseFile: keeps a leading BOM with ignoreBOM', async t => {
  await inTempDir(async dir => {
    const path = join(dir, 'bom-kept.csv');
    await writeFile(path, BOM + 'a,b\r\n');
    t.deepEqual(await rowsOf(path, {ignoreBOM: true}), [[BOM + 'a', 'b']]);
  });
});

test('parseFile: every readBlockSize gives the same rows', async t => {
  await inTempDir(async dir => {
    const bytes = Buffer.from('name,emoji\r\nrocket,🚀\r\nsnowman,☃\r\n'),
      path = join(dir, 'utf8.csv');
    await writeFile(path, bytes);
    for (let readBlockSize = 1; readBlockSize <= bytes.length; ++readBlockSize) {
      t.deepEqual(
        await rowsOf(path, {readBlockSize}),
        [
          ['name', 'emoji'],
          ['rocket', '🚀'],
          ['snowman', '☃']
        ],
        `readBlockSize: ${readBlockSize}`
      );
    }
  });
});
