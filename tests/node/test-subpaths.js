import test from 'tape-six';
import {readdirSync} from 'node:fs';
import {dirname, join, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '../../src'),
  modules = readdirSync(src, {withFileTypes: true, recursive: true})
    .filter(entry => entry.isFile() && entry.name.endsWith('.js'))
    .map(entry => relative(src, join(entry.parentPath, entry.name)).split(sep).join('/'));

test('subpaths: every module resolves by the package name', async t => {
  t.ok(modules.length, 'there are modules to import');
  for (const path of modules) {
    t.equal(await import('stream-csv-as-json/' + path), await import('../../src/' + path), path);
  }
});

test('subpaths: the package root and /web are the two index modules', async t => {
  t.equal(await import('stream-csv-as-json'), await import('../../src/index.js'));
  t.equal(await import('stream-csv-as-json/web'), await import('../../src/web/index.js'));
});

test('subpaths: every default export has a name too', async t => {
  for (const path of modules) {
    const {default: main, ...named} = await import('../../src/' + path);
    if (main !== undefined) t.ok(Object.values(named).includes(main), path);
  }
});

test('subpaths: the wrappers carry their stream adapters', async t => {
  for (const name of ['parser.js', 'as-objects.js', 'stringer.js', 'utils/row-splitter.js', 'utils/with-parser.js']) {
    const {default: main} = await import('stream-csv-as-json/' + name),
      {default: web} = await import('stream-csv-as-json/web/' + name);
    t.equal(typeof main.asStream, 'function', name + ': asStream');
    t.equal(typeof main.asWebStream, 'function', name + ': asWebStream');
    t.equal(typeof web.asWebStream, 'function', 'web/' + name + ': asWebStream');
  }
});
