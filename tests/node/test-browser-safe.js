import test from 'tape-six';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {dirname, join, posix, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

const filesOf = path =>
  readdirSync(join(root, path), {withFileTypes: true, recursive: true})
    .filter(entry => entry.isFile() && /\.(?:js|ts)$/.test(entry.name))
    .map(entry => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'));

const read = path => readFileSync(join(root, path), 'utf8');

const importsOf = path => {
  const source = read(path)
    .replace(/\/\*[^]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  return Array.from(source.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g), match => match[1]);
};

const corePackages = ['stream-chain/core', 'stream-chain/defs.js', 'stream-chain/utils/fixUtf8Stream.js'],
  webPackages = [...corePackages, 'stream-chain/web'];

// what each browser-safe folder may import: a package entry known to be browser-safe, or a file in these folders
const rules = {
  'src/core': {packages: corePackages, folders: ['src/core/']},
  'src/web': {packages: webPackages, folders: ['src/core/', 'src/web/']},
  'tests/web': {
    packages: [...webPackages, 'tape-six', 'stream-json/web/assembler.js'],
    folders: ['src/core/', 'src/web/', 'tests/web/', 'tests/web-helpers.js']
  }
};

for (const [folder, {packages, folders}] of Object.entries(rules)) {
  test('browser safety: ' + folder + ' imports only what a browser can load', t => {
    const files = filesOf(folder),
      wrong = [];
    if (folder === 'tests/web') files.push('tests/web-helpers.js');
    for (const path of files) {
      for (const specifier of importsOf(path)) {
        if (!specifier.startsWith('.')) {
          if (!packages.includes(specifier)) wrong.push(path + ': ' + specifier);
          continue;
        }
        const target = posix.join(posix.dirname(path), specifier);
        if (!folders.some(allowed => target.startsWith(allowed)) || !existsSync(join(root, target))) wrong.push(path + ': ' + specifier);
      }
      if (/^\s*\/\/\/\s*<reference\s/m.test(read(path))) wrong.push(path + ': a reference directive');
    }
    t.ok(files.length, 'there are files to read');
    t.deepEqual(wrong, []);
  });
}

// it is a syntax error before Safari 16.4, and it can make a pattern slow
test('no RegExp lookbehind in src', t => {
  t.deepEqual(
    filesOf('src').filter(path => /\(\?<[=!]/.test(read(path))),
    []
  );
});
