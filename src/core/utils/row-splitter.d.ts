import {Flushable, Many, none} from 'stream-chain/defs.js';

/**
 * Turns CSV text into rows as `{key, value}` items, straight from text, with no tokens in between.
 *
 * The first row names the properties, and each row after it is an object. The items are those of
 * `parser()`, `asObjects()`, and `streamValues()` of `stream-json`. Use those when you need filters, a separator of
 * several characters, or fields too long to hold.
 *
 * This is the pure, stream-agnostic factory — no `.asStream` / `.asWebStream` adapters
 * attached. For the Node-flavored entry (with both adapters) import from
 * `stream-csv-as-json/utils/row-splitter.js`; for the Web-only entry import from
 * `stream-csv-as-json/web/utils/row-splitter.js`.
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
  /** Options for `rowSplitter`. */
  export interface RowSplitterOptions {
    /** Take the property names from the first row. When `false`, every row is an array of strings. Default: `true`. */
    header?: boolean;
    /** Field separator, one character. Default: `','`. */
    separator?: string;
    /** Prefix for the name of a field with no name in the header row, followed by its index. Default: `'field'`. */
    fieldPrefix?: string;
    /**
     * Maximum length of a row held between input chunks, in UTF-16 code units: its text, plus one for each field that
     * ended. It covers the header row too. Past it, the splitter throws a `RangeError`; the check runs once per input
     * chunk. Default: `2 ** 26` (64 Mi). Pass `Infinity` to disable the limit.
     */
    maxRowLength?: number;
    /** Keep a byte-order mark (U+FEFF) that starts the input instead of dropping it. Default: `false`. */
    ignoreBOM?: boolean;
  }

  /** An item: `key` counts the rows from zero, without the header row, and `value` is the row. */
  export interface RowSplitterItem<T = Record<string, string>> {
    key: number;
    value: T;
  }

  /** Stage shape of the splitter: `text` → items. */
  export type RowSource<T = Record<string, string>> = Flushable<string, Many<RowSplitterItem<T>> | typeof none>;
}

/**
 * Internal: the splitter without its `fixUtf8Stream()` front, for the tests. The Node and Web entries don't export it.
 */
declare function csvRowSplitter(options?: rowSplitter.RowSplitterOptions): rowSplitter.RowSource<any>;

type RowSplitterOptions = rowSplitter.RowSplitterOptions;
type RowSplitterItem<T = Record<string, string>> = rowSplitter.RowSplitterItem<T>;
type RowSource<T = Record<string, string>> = rowSplitter.RowSource<T>;

export default rowSplitter;
export {rowSplitter, csvRowSplitter};
export type {RowSplitterOptions, RowSplitterItem, RowSource};
