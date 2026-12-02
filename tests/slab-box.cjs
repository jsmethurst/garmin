/* Checks the Quadrant digits "Rectangular digits" option (box: true): it must take its own size and place and still export a digit table.
   Usage: node tests/slab-box.cjs */
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const site = path.join(__dirname, '..', 'site', 'js');
const ctx2d = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 8, actualBoundingBoxLeft: 0, actualBoundingBoxRight: 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 0 }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }) : () => { } });
const sandbox = {
  console, Math, JSON, Date, Intl, Object, Array, String, Number, Promise, Error, RegExp, Uint8Array, Uint8ClampedArray, Float32Array, TextEncoder, Blob: class { },
  document: { createElement: () => ({ getContext: () => ctx2d, style: {}, width: 0, height: 0 }), fonts: { load: () => Promise.resolve(), add() { } } },
  localStorage: { getItem: () => null, setItem() { } }, Image: class { }, FontFace: class { }, setTimeout, clearTimeout, crypto: { getRandomValues: (a) => a },
};
sandbox.window = sandbox; sandbox.devicePixelRatio = 1;
vm.createContext(sandbox);
['core', 'sources', 'mdidata', 'mdiall', 'fonts', 'worldmap', 'fx', 'expr', 'elements', 'icons', 'settings', 'slots', 'datafield', 'render', 'codegen', 'slabtime', 'presets'].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(site, f + '.js'), 'utf8'), sandbox, { filename: f + '.js' });
});
const GW = sandbox.GW;
const d = GW.PRESETS.find((p) => p.id === 'minimal').build();
d.fonts = []; d.elements = [];
GW.design = d;
const el = GW.newElement('slabtime', { name: 'Time', box: true, size: 100, cx: 204, cy: 150, dw: 56, dh: 46, dt: 8, dv: 11, gap: 6, gapY: 12, rd: 1.5 });
d.elements.push(el);
const f = GW.types.slabtime.fields(el).map((x) => x.t === 'row' ? x.fields.map((y) => y.k) : [x.k]).flat();
['box', 'cx', 'cy', 'dw', 'dh', 'dt', 'dv', 'gap', 'gapY'].forEach((k) => assert(f.includes(k), 'the inspector offers ' + k));
const code = GW.generateSource(d).view;
assert(/const SLAB_\w+ = \[/.test(code) && /function drawSlab\(/.test(code), 'the digit table and the drawing helper are generated');
assert.strictEqual((code.match(/drawSlab\(dc, SLAB_/g) || []).length, 4, 'four digits are drawn');
const old = GW.newElement('slabtime', { name: 'Time' });   // an older face (no box options) still works
d.elements = [old];
assert(/function drawSlab\(/.test(GW.generateSource(d).view), 'a face without the box options still exports');
console.log('slab box: ok');
