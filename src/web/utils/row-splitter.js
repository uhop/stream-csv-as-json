// @ts-self-types="./row-splitter.d.ts"

import {asWebStream} from 'stream-chain/web';

import factory from '../../core/utils/row-splitter.js';

/** @type {any} */ (factory).asWebStream = options => asWebStream(factory(options), {...options, writableObjectMode: false, readableObjectMode: true});

export default factory;
export {factory as rowSplitter};
