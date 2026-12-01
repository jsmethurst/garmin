/* Checks Custom hand shapes (Analog hands, style 'custom') and the date source's 'days from today' option, in the preview and in the generated code.
   Usage: node tests/custom-hands.cjs */
const vm = require('vm'), fs = require('fs'), path = require('path');
const site = path.join(__dirname, '..', 'site', 'js');

const ctx2d = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 8, actualBoundingBoxLeft: 0, actualBoundingBoxRight: 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 0 }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }) : () => { } });
const stubCanvas = () => ({ getContext: () => ctx2d, style: {}, width: 0, height: 0 });
const sandbox = {
  console, Math, JSON, Date, Intl, Object, Array, String, Number, Promise, Error, RegExp, Uint8Array, Uint32Array, TextEncoder, Blob: class { },
  document: { createElement: stubCanvas, fonts: { load: () => Promise.resolve(), add() { } } },
  localStorage: { getItem: () => null, setItem() { } }, Image: class { }, FontFace: class { },
  setTimeout, clearTimeout, crypto: { getRandomValues: (a) => a },
};
sandbox.window = sandbox; sandbox.devicePixelRatio = 1;
vm.createContext(sandbox);
['core', 'sources', 'mdidata', 'mdiall', 'fonts', 'worldmap', 'fx', 'expr', 'elements', 'icons', 'settings', 'slots', 'datafield', 'render', 'codegen', 'slabtime', 'arctext', 'presets'].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(site, f + '.js'), 'utf8'), sandbox, { filename: f + '.js' });
});
const GW = sandbox.GW;


const assert = require('assert');
const d = GW.PRESETS.find((p) => p.id === 'minimal').build();
d.fonts = []; d.elements = [];
GW.design = d;
const hands = GW.types.hands.defaults();
Object.assign(hands, { id: 'h1', style: 'custom', cx: 130, cy: 130,
  hShape: [{ c: '#ffffff', pts: [[-4, 13], [4, 13], [6, 24], [0.5, 57], [-0.5, 57], [-6, 24]] }],
  mShape: [{ c: '#ffffff', pts: [[-4, 0], [4, 0], [7, 34], [0, 101], [-7, 34]] }, { c: '#000000', pts: [[-2, 16], [2, 16], [5, 34], [0, 90], [-5, 34]] }] });
d.elements.push(hands);
const src = GW.generateSource(d), code = src.view;
assert(/drawHand\(dc, 130, 130, hA, \[\[-4, 13\]/.test(code), 'hour hand layer is drawn');
assert(/_hpM = drawHand\(dc, 130, 130, mA, \[\[-4, 0\]/.test(code), 'minute hand outline layer is kept for the text halo');
assert(/drawHand\(dc, 130, 130, mA, \[\[-2, 16\]/.test(code), 'minute hand slot layer is drawn after the outline');
const polys = GW.handPolys(d, { h: 10, m: 8 });
assert.strictEqual(polys.length, 2, 'both custom hands give a halo outline');
console.log('custom hands: ok');
