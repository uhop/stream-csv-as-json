// @ts-self-types="./escape-regexp.d.ts"

// the hyphen too: the result also goes inside a character class
const escapeRegExp = text => text.replace(/[\\^$.*+?()[\]{}|-]/g, '\\$&');

export default escapeRegExp;
export {escapeRegExp};
