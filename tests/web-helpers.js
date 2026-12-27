// Pure + Web-Streams test helpers. Importing this file must not pull `node:*`
// — these helpers are reused by browser tests via `tape-six-puppeteer`.

// Slice a string by UTF-16 unit or a `Uint8Array` by byte.
export const chunksOf = (input, size) => Array.from({length: Math.ceil(input.length / size)}, (_, i) => input.slice(i * size, (i + 1) * size));

// Every chunk size from 1 to the whole input, over the text and over its UTF-8
// bytes, so some chunk ends at every offset, inside a character too.
export const everySplit = function* (text) {
  for (const [unit, input] of [
    ['unit', text],
    ['byte', new TextEncoder().encode(text)]
  ]) {
    for (let size = 1; size <= input.length; ++size) yield [`${size}-${unit} chunks`, chunksOf(input, size)];
  }
};

// Wrap a string, or an array of ready chunks, as a Web `ReadableStream`: the
// mirror of `readString` from `tests/helpers.js`. `quant` is a chunk size.
//
// Usage: `chain([readWebString(input), parser(), stringer()])` is the Web
// equivalent of `chain([readString(input), parser(), stringer()])` on Node.
export const readWebString = (input, quant) => {
  const chunks = Array.isArray(input) ? input : quant ? chunksOf(input, quant) : [input];
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i < chunks.length) controller.enqueue(chunks[i++]);
      else controller.close();
    }
  });
};

// Drain any async-iterable token / chunk source to an array. Substrate-agnostic:
// works on a Node `Duplex` (iterable via `[Symbol.asyncIterator]` since Node 10)
// AND on a `stream-chain/web` chain output (which exposes `.readable` —
// the helper detects which shape it received).
export const drain = async source => {
  const readable = source[Symbol.asyncIterator] ? source : source.readable;
  const out = [];
  for await (const chunk of readable) out.push(chunk);
  return out;
};

// Feed values into a TransformStream's writable, close it, drain the readable,
// return the collected output. Mirrors the Node-side `stream.write(...); stream.end()`
// + `stream.on('data', …)` pattern in a substrate-agnostic shape.
export const writeAndCollect = async (transform, values) => {
  const writer = transform.writable.getWriter();
  const reader = transform.readable.getReader();
  const out = [];
  const readP = (async () => {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      out.push(value);
    }
  })();
  const writeP = (async () => {
    for (const v of values) await writer.write(v);
    await writer.close();
  })();
  await Promise.all([writeP, readP]);
  return out;
};
