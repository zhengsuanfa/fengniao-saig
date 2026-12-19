// 在工作台中直接复用报价复核台（quote27.html）的核算与复核模块，保证总览与报价页结论一致。
import source from "./quote27.html?raw";

let core;
export function quoteCore() {
  if (!core) {
    const code = source.match(/<script>("use strict";[^]*?module\.exports = Quote;)\s*<\/script>/)[1];
    const module = {};
    new Function("module", code)(module);
    core = module.exports;
  }
  return core;
}
