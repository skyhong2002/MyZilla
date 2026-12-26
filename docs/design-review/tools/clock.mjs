// Preloaded into the review server so created, updated and expiry dates agree
// with the browser clock fixed in states.mjs: node --import ./clock.mjs ...
import { NOW } from "./states.mjs";
const RealDate = Date;
const offset = NOW - RealDate.now();
globalThis.Date = class extends RealDate {
  constructor(...args) {
    if (args.length) super(...args);
    else super(RealDate.now() + offset);
  }
  static now() {
    return RealDate.now() + offset;
  }
};
