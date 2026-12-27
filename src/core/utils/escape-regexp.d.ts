/**
 * Internal: escapes text for use in a regular expression, inside a character class or outside of one.
 * Not part of the public API.
 */
declare function escapeRegExp(text: string): string;

export default escapeRegExp;
export {escapeRegExp};
