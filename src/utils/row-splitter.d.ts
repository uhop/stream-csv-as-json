/// <reference types="node" />

import {Duplex, DuplexOptions} from 'node:stream';
import type {
  RowSplitterOptions as CoreRowSplitterOptions,
  RowSplitterItem as CoreRowSplitterItem,
  RowSource as CoreRowSource
} from '../core/utils/row-splitter.js';

/**
 * Turns CSV text into rows as `{key, value}` items, straight from text, with no tokens in between.
 *
 * The first row names the properties, and each row after it is an object. The items are those of
 * `parser()`, `asObjects()`, and `streamValues()` of `stream-json`. Use those when you need filters, a separator of
 * several characters, or fields too long to hold.
 *
 * Node-flavored entry: the returned factory has both `rowSplitter.asStream(options)`
 * (Node Duplex) and `rowSplitter.asWebStream(options)` (Web `TransformStream`-shaped pair) attached.
 *
 * @param options - Splitter configuration.
 * @returns A composable function for use in a `chain()` pipeline.
 * @throws `SyntaxError` on an unterminated quoted field, or on a character after a closing quote other than the
 *   separator, CR, or LF. It names the row.
 * @throws `RangeError` when a row held between input chunks is longer than `maxRowLength`, or when `separator` is not
 *   one character.
 */
declare function rowSplitter(options: rowSplitter.RowSplitterOptions & {header: false}): rowSplitter.RowSource<string[]>;
declare function rowSplitter<T = Record<string, string>>(options?: rowSplitter.RowSplitterOptions): rowSplitter.RowSource<T>;

declare namespace rowSplitter {
  /** Options for `rowSplitter`. Extends Node.js `DuplexOptions`. */
  export interface RowSplitterOptions extends CoreRowSplitterOptions, DuplexOptions {}
  /** An item: `key` counts the rows from zero, without the header row, and `value` is the row. */
  export type RowSplitterItem<T = Record<string, string>> = CoreRowSplitterItem<T>;
  /** Stage shape of the splitter: `text` → items. */
  export type RowSource<T = Record<string, string>> = CoreRowSource<T>;

  /** Creates a splitter as a Node Duplex stream (writable: text, readable: object mode). */
  export function asStream(options?: RowSplitterOptions): Duplex;
  /** Creates a splitter as a Web `TransformStream`-shaped pair. */
  export function asWebStream(options?: RowSplitterOptions): {readable: ReadableStream; writable: WritableStream};
}

type RowSplitterOptions = rowSplitter.RowSplitterOptions;
type RowSplitterItem<T = Record<string, string>> = rowSplitter.RowSplitterItem<T>;
type RowSource<T = Record<string, string>> = rowSplitter.RowSource<T>;

export default rowSplitter;
export {rowSplitter};
export type {RowSplitterOptions, RowSplitterItem, RowSource};
