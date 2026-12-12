/* Core: namespace, palette, state, history, events. Classic script (no modules) so the app also works from file://. */
window.GW = window.GW || {};
(function (GW) {
  'use strict';

  // The design canvas is the real screen of the selected watch (280 x 280 on the fēnix 6X Pro, 260 x 260 on the fēnix 6): what you see,
  // the coordinates you read and the pixels that are built are the same. Every design remembers the size it was drawn at (design.size,
  // 280 when missing) and is converted when it is opened on another watch.
  GW.DEVICES = [
    { id: 'fenix6xpro', products: ['fenix6xpro'], name: 'fēnix 6X Pro', size: 280 },
    { id: 'fenix6', products: ['fenix6', 'fenix6pro'], name: 'fēnix 6 / 6 Pro', size: 260 },
    { id: 'fr255', products: ['fr255', 'fr255m'], name: 'Forerunner 255 / 255 Music', size: 260 },
    { id: 'venu445mm', products: ['venu445mm'], name: 'Venu 4 45mm / D2 Air X15 (AMOLED)', size: 454, amoled: true },
    { id: 'venu441mm', products: ['venu441mm'], name: 'Venu 4 41mm (AMOLED)', size: 390, amoled: true }
  ];
  GW.DEVICE = GW.DEVICES[0];
  try { var sd = localStorage.getItem('gw.device'); GW.DEVICES.forEach(function (x) { if (x.id === sd) GW.DEVICE = x; }); } catch (e) { }
  GW.SIZE = GW.DEVICE.size;

  // Scales every size and position of a design by f (rounded to whole pixels); used when a design moves between screens.
  var SCALE_KEYS = {
    text: ['x', 'y', 'fontSize'], arc: ['cx', 'cy', 'r', 'pen'], ticks: ['cx', 'cy', 'r', 'len', 'majorLen', 'width', 'majorWidth'],
    hands: ['cx', 'cy', 'hLen', 'hW', 'mLen', 'mW', 'sLen', 'sW', 'sTail', 'hub'], shape: ['x', 'y', 'x2', 'y2', 'w', 'h', 'r', 'pen', 'rad'],
    image: ['x', 'y', 'w', 'h'], barchart: ['x', 'y', 'w', 'h', 'gap'], movebar: ['x', 'y', 'w', 'h', 'gap'], moon: ['x', 'y', 'r'], binary: ['x', 'y', 'r', 'gap'],
    wxicon: ['x', 'y', 'size'], worldmap: ['x', 'y', 'w', 'h', 'msize'], sunicon: ['x', 'y', 'r'], icon: ['x', 'y'], seggauge: ['x', 'y', 'r', 'gap', 'owidth', 'w', 'h', 'slant'], sectorgauge: ['cx', 'cy', 'r', 'pen', 'gap'], dfcell: ['x', 'y', 'w', 'h', 'dx', 'dy']
  };
  var THIN = { pen: 1, width: 1, majorWidth: 1, hW: 1, mW: 1, sW: 1, w: 1, h: 1, r: 1, msize: 1 };
  GW.scaleElement = function (el, f) {
    (SCALE_KEYS[el.type] || []).forEach(function (k) {
      if (typeof el[k] !== 'number' || !el[k]) return;
      var v = Math.round(el[k] * f); el[k] = (k in THIN && el[k] > 0) ? Math.max(THIN[k], v) : v;
    });
    return el;
  };
  GW.scaleDesign = function (d, f) {
    d.elements.forEach(function (el) { GW.scaleElement(el, f); });
    (d.fonts || []).forEach(function (fo) { if (fo.px) fo.px = Math.max(6, Math.round(fo.px * f)); if (fo.spacing) fo.spacing = Math.round(fo.spacing * f); });
    return d;
  };
  GW.convertSize = function (d, to) {
    var from = d.size || 280;
    if (from !== to) GW.scaleDesign(d, to / from);
    d.size = to; return d;
  };
  function applyScreen() { GW.SIZE = GW.DEVICE.size; GW.rebuildSysFonts && GW.rebuildSysFonts(); GW.rebuildLayouts && GW.rebuildLayouts(); }
  GW.setDevice = function (id) {
    var old = GW.SIZE;
    GW.DEVICES.forEach(function (x) { if (x.id === id) GW.DEVICE = x; });
    try { localStorage.setItem('gw.device', GW.DEVICE.id); } catch (e) { }
    if (GW.DEVICE.size === old) return false;
    applyScreen();
    GW.convertSize(GW.design, GW.SIZE);
    GW.emit('structure'); GW.history.commit();
    return true;
  };

  // ---------- helpers ----------
  GW.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  GW.uid = function (p) { return (p || 'e') + Math.random().toString(36).slice(2, 8); };
  GW.clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  GW.rad = function (d) { return d * Math.PI / 180; };
  GW.pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  GW.slug = function (s, fallback) {
    var r = String(s || '').replace(/[^A-Za-z0-9]+/g, ' ').trim();
    if (!r) return fallback || 'Watchface';
    r = r.split(' ').map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join('');
    if (/^[0-9]/.test(r)) r = 'Face' + r;
    return r;
  };

  // ---------- 64-color palette (fenix 6 MIP: 2 bits per channel) ----------
  var LV = [0x00, 0x55, 0xAA, 0xFF];
  GW.LEVELS = LV;
  function hex2(n) { return (n < 16 ? '0' : '') + n.toString(16); }
  GW.q = function (hex) {
    if (!hex || hex[0] !== '#' || hex.length < 7) return '#000000';
    if (GW.DEVICE.amoled) return hex.slice(0, 7).toLowerCase();   // an AMOLED screen shows every colour: no snapping to the 64-colour grid
    var r = parseInt(hex.substr(1, 2), 16), g = parseInt(hex.substr(3, 2), 16), b = parseInt(hex.substr(5, 2), 16);
    function s(v) { return hex2(Math.round(v / 85) * 85); }
    return '#' + s(r) + s(g) + s(b);
  };
  GW.PALETTE = [];
  for (var r = 0; r < 4; r++) for (var g = 0; g < 4; g++) for (var b = 0; b < 4; b++)
    GW.PALETTE.push('#' + hex2(LV[r]) + hex2(LV[g]) + hex2(LV[b]));
  // Monkey C hex literal
  GW.mcColor = function (hex) { return '0x' + GW.q(hex).slice(1).toUpperCase(); };
  // dim version of a color (for gauge tracks) kept on the 64-color grid
  GW.dim = function (hex, k) {
    k = k == null ? 0.25 : k;
    var q = GW.q(hex);
    function ch(i) { return Math.round(parseInt(q.substr(i, 2), 16) * k / 85) * 85; }
    return '#' + hex2(ch(1)) + hex2(ch(3)) + hex2(ch(5));
  };

  // ---------- events ----------
  var handlers = {};
  GW.on = function (ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); };
  GW.emit = function (ev, a, b) { (handlers[ev] || []).forEach(function (fn) { fn(a, b); }); };

  // ---------- state ----------
  GW.blankDesign = function () {
    return { name: 'My Watchface', bg: '#000000', bgImage: null, fonts: [], elements: [], size: GW.SIZE };
  };
  GW.design = GW.blankDesign();
  GW.assets = {};        // assetId -> { dataUrl, img (HTMLImageElement) }
  GW.selId = null;
  GW.sim = {
    live: true, minutes: 10 * 60 + 9, seconds: 36,
    steps: 7340, stepGoal: 10000, calories: 1180, calGoal: 2200, floors: 7, floorGoal: 10,
    battery: 78, batteryDays: 6.4, hr: 64, bodyBat: 71, stress: 28, spo2: 97, resp: 14,
    intMins: 95, intDay: 22, intGoal: 150, distance: 6.2, notif: 3, temp: 17, wx: 1, lat: 41.01, lon: 28.98,
    runHr: 162, runKm: 7.37, runAvg: 318, runPlanKm: 10, lapNo: 8, lapKm: 0.41, lapPace: 305, lastLap: 312,
    runPace: 308, runCad: 172, runPow: 248, runAvgHr: 158, runMaxHr: 176, runAscent: 84, runCal: 512,
    altitude: 312, moveBar: 2, recovery: 16, tempLow: 18, tempHigh: 31, windDeg: 315, windMps: 3.3, runWeekKm: 18.4, sunrise: 6 * 60 + 52, sunset: 18 * 60 + 14,
    metric: true, is24: true
  };

  GW.getAsset = function (id) { return GW.assets[id]; };
  GW.addAsset = function (dataUrl, cb) {
    var id = GW.uid('a');
    var img = new Image();
    img.onload = function () { GW.assets[id] = { dataUrl: dataUrl, img: img, w: img.naturalWidth, h: img.naturalHeight }; cb && cb(id, GW.assets[id]); };
    img.src = dataUrl;
    return id;
  };

  GW.findEl = function (id) {
    var els = GW.design.elements;
    for (var i = 0; i < els.length; i++) if (els[i].id === id) return els[i];
    return null;
  };
  GW.selected = function () { return GW.selId ? GW.findEl(GW.selId) : null; };
  GW.select = function (id) {
    GW.selId = id;
    var el = id && GW.findEl(id);
    if (el && GW.design.kind === 'datafield' && el.slot != null) GW.design.dfSlot = el.slot;   // working on a field's content makes its slot the current one
    GW.emit('select', id);
  };

  // ---------- history (undo / redo) ----------
  var stack = [], idx = -1, LIMIT = 80;
  function snapshot() { return JSON.stringify(GW.design); }
  GW.history = {
    reset: function () { stack = [snapshot()]; idx = 0; GW.emit('history'); },
    commit: function () {
      var s = snapshot();
      if (s === stack[idx]) return;
      stack = stack.slice(0, idx + 1); stack.push(s);
      if (stack.length > LIMIT) stack.shift();
      idx = stack.length - 1;
      GW.emit('history'); GW.save();
    },
    undo: function () { if (idx > 0) { idx--; GW.design = JSON.parse(stack[idx]); afterRestore(); } },
    redo: function () { if (idx < stack.length - 1) { idx++; GW.design = JSON.parse(stack[idx]); afterRestore(); } },
    canUndo: function () { return idx > 0; },
    canRedo: function () { return idx < stack.length - 1; }
  };
  function afterRestore() {
    if (GW.selId && !GW.findEl(GW.selId)) GW.selId = null;
    GW.emit('history'); GW.emit('structure'); GW.emit('select', GW.selId); GW.save();
  }

  // Call after any mutation of the design. structural=true re-renders panels.
  GW.touch = function (structural) { GW.emit(structural ? 'structure' : 'change'); };
  GW.commit = function (structural) { GW.touch(structural); GW.history.commit(); };

  // ---------- persistence ----------
  var KEYS = { watch: 'gw.design.v1', field: 'gw.design.field.v1' };
  GW.modeOf = function (d) { return (d || GW.design).kind === 'datafield' ? 'field' : 'watch'; };
  var saveTimer = null;
  GW.serialize = function () {
    var used = {}, a = {};
    function mark(id) { if (id && GW.assets[id]) used[id] = 1; }
    GW.design.elements.forEach(function (e) { mark(e.asset); });
    mark(GW.design.bgImage);
    GW.design.fonts.forEach(function (f) { mark(f.asset); });
    Object.keys(used).forEach(function (id) { a[id] = GW.assets[id].dataUrl; });
    return { v: 1, design: GW.design, assets: a };
  };
  GW.saveNow = function () {
    try { localStorage.setItem(KEYS[GW.modeOf()], JSON.stringify(GW.serialize())); } catch (e) { /* quota / private mode */ }
  };
  GW.save = function () {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(GW.saveNow, 250);
  };
  GW.loadFrom = function (obj, done) {
    var d = obj.design || obj;
    if (d.rotate === 'both') d.rotate = 'r30';   // the old "both" option is gone
    var assets = obj.assets || {};
    var ids = Object.keys(assets), n = ids.length;
    var fontOf = {};
    (d.fonts || []).forEach(function (f) { if (f.asset) fontOf[f.asset] = f; });
    GW.assets = {};
    function fin() {
      var drawnAt = d.size || 280;   // the screen size this design was made for
      (d.elements || []).forEach(function (e) {   // icons drawn from shapes in earlier versions become the nearest real icon
        if (e.type === 'icon' && GW.ICON_LEGACY && GW.ICON_LEGACY[e.kind]) { e.kind = GW.ICON_LEGACY[e.kind]; e.size = e.size <= 16 ? 16 : (e.size <= 20 ? 20 : 24); delete e.accent; }
      });
      (d.elements || []).forEach(function (e) { if (e.type === 'hexgauge') { e.type = 'seggauge'; e.shape = 'hex'; } });   // the hexagon gauge became a shape of the segment gauge
      if (GW.ex) GW.ex.migrate(d);   // older "show only when" rules become a formula
      GW.design = Object.assign(GW.blankDesign(), d, { size: drawnAt });
      if (GW.design.kind === 'datafield') GW.design.elements.forEach(function (e) { if (e.slot == null) e.slot = GW.design.dfSlot || 0; });
      if (GW.design.kind === 'datafield' && !GW.design.dfEdgesApplied) { GW.applyEdges(GW.design); GW.design.dfEdgesApplied = true; }   // older designs: put the layout's dividing lines on the cells once
      (GW.design.elements || []).forEach(function (e) {   // the "last activity" data points are gone: keep the element as plain text
        if (e.type === 'text' && (e.source === 'lastKm' || e.source === 'lastPace')) { e.source = 'custom'; e.text = '--'; }
      });
      GW.design.elements = (GW.design.elements || []).filter(function (e) { return GW.types[e.type]; }); // drop element types that no longer exist
      GW.design.fonts = GW.design.fonts || [];
      GW.convertSize(GW.design, GW.SIZE);   // opened on another watch: scale it to this screen
      GW.selId = null;
      GW.history.reset();
      GW.emit('structure'); GW.emit('select', null);
      done && done();
    }
    if (!n) return fin();
    ids.forEach(function (id) {
      if (fontOf[id]) {
        GW.registerUploadedFont(fontOf[id].family, assets[id], fontOf[id].weight).then(function () { GW.assets[id] = { dataUrl: assets[id], font: true }; if (--n === 0) fin(); },
          function () { if (--n === 0) fin(); });
        return;
      }
      var img = new Image();
      img.onload = function () { GW.assets[id] = { dataUrl: assets[id], img: img, w: img.naturalWidth, h: img.naturalHeight }; if (--n === 0) fin(); };
      img.onerror = function () { if (--n === 0) fin(); };
      img.src = assets[id];
    });
  };
  // ---------- saved layouts (the library behind the Save button) ----------
  // One shared library for everybody: layouts live on the server (api/layouts.js, Vercel Blob), so whatever one person saves everyone sees.
  // Saving under a name that already exists, a built-in preset's name included, updates that layout; a new name adds one.
  // Until the server store is connected (or when the site is opened from a plain file / local server) the library falls back to this browser only.
  var LKEY = 'gw.layouts.v1';
  var shared = { on: false, list: [], sig: '', why: '', meta: { seeded: [], applied: [] } };      // on: the server store answered (or answered once before); list: its layouts
  var PKEY = 'gw.layouts.pending.v1', CKEY = 'gw.layouts.cache.v1';
  function lkey(n) { return String(n || '').trim().toLowerCase(); }
  function same(a, b) { return a.kind === b.kind && lkey(a.name) === lkey(b.name); }
  function readJ(k) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } }
  function writeJ(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function localAll() { return readJ(LKEY); }
  function pending() { return readJ(PKEY); }
  function setPending(list) { writeJ(PKEY, list); }
  function sigOf(list) { return list.map(function (l) { return l.kind + '|' + l.name + '|' + l.ts; }).sort().join('\n'); }
  function call(method, qs, body) {
    return fetch('/api/layouts' + (qs || ''), { method: method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.message || ('HTTP ' + r.status)); return j; }); });
  }
  // a save is written to this browser first and stays there until the server has confirmed it: a failed or interrupted upload never loses a layout
  function upload(entry, done) {
    call('POST', '', entry).then(function () { setPending(pending().filter(function (p) { return !(same(p, entry) && p.ts <= entry.ts); })); done && done(null); },
      function (e) { done && done(e); });
  }
  function merged() {   // the server's list with any layouts still waiting to be uploaded on top
    var list = shared.list.slice();
    pending().forEach(function (p) { var i = -1; list.forEach(function (l, k) { if (same(l, p)) i = k; }); if (i >= 0) { if (p.ts >= list[i].ts) list[i] = p; } else list.push(p); });
    return list;
  }
  GW.layouts = {
    shared: function () { return shared.on; },
    why: function () { return shared.why; },
    unsynced: function () { return pending().length; },
    all: function () { return shared.on ? merged() : localAll(); },
    find: function (name, kind) { return GW.layouts.all().filter(function (l) { return l.kind === kind && lkey(l.name) === lkey(name); })[0] || null; },
    // fetch the shared library; done(changed) says whether the list differs from before. Layouts that were only in this browser, or whose upload failed, are sent up.
    refresh: function (done) {
      call('GET').then(function (j) {
        if (!j.configured) { shared.on = false; shared.why = j.reason || ''; done && done(false); return; }
        var was = shared.sig; shared.on = true; shared.why = ''; shared.list = j.layouts || []; shared.meta = j.meta || { seeded: [], applied: [] }; writeJ(CKEY, shared.list);
        var finish = done; done = function (ch) { if (GW.maintainLibrary) GW.maintainLibrary(function (m) { shared.sig = sigOf(merged()); finish && finish(ch || m); }); else finish && finish(ch); };   // then: put built-in layouts in the library, apply patches
        if (j.errors && j.errors.length && GW.toast) GW.toast(j.errors.length + ' shared layout' + (j.errors.length > 1 ? 's' : '') + ' could not be read from the server: ' + j.errors[0]);
        var up = pending().concat(localAll()).filter(function (l) { var s = shared.list.filter(function (x) { return same(x, l); })[0]; return !s || l.ts > s.ts; });
        if (!up.length) { if (localAll().length) { try { localStorage.removeItem(LKEY); } catch (e) { } } shared.sig = sigOf(merged()); done && done(was !== shared.sig); return; }
        var left = up.length, bad = 0;
        up.forEach(function (l) { upload(l, function (e) { if (e) bad++; else { var i = -1; shared.list.forEach(function (x, k) { if (same(x, l)) i = k; }); i >= 0 ? shared.list[i] = l : shared.list.push(l); }
          if (--left === 0) { if (!bad) { try { localStorage.removeItem(LKEY); } catch (e2) { } } writeJ(CKEY, shared.list); shared.sig = sigOf(merged());
            if (GW.toast) GW.toast(bad ? bad + ' layout' + (bad > 1 ? 's' : '') + ' still not uploaded: kept in this browser and will retry' : up.length + ' layout' + (up.length > 1 ? 's' : '') + ' sent to the shared library');
            done && done(true); } }); });
      }, function (e) {
        // the server did not answer: keep working from the last list this browser saw instead of showing an empty library
        var cache = readJ(CKEY); if (cache.length || shared.on) { if (!shared.on) { shared.on = true; shared.list = cache; } shared.why = 'offline: ' + (e && e.message || ''); done && done(false); return; }
        shared.on = false; shared.why = 'the server did not answer (' + (e && e.message || 'offline') + ')'; done && done(false);
      });
    },
    meta: function () { return shared.meta; },
    // add or replace one layout in the shared library (kept in this browser until the server has it)
    put: function (entry, cb) {
      var p = pending().filter(function (x) { return !same(x, entry); }); p.push(entry); setPending(p);
      var i = -1; shared.list.forEach(function (x, k) { if (same(x, entry)) i = k; }); i >= 0 ? shared.list[i] = entry : shared.list.push(entry); shared.sig = sigOf(merged());
      upload(entry, function (e) { if (!e) writeJ(CKEY, shared.list); cb && cb(e); });
    },
    addMeta: function (m) {
      shared.meta = { seeded: (shared.meta.seeded || []).concat(m.seeded || []), applied: (shared.meta.applied || []).concat(m.applied || []) };
      call('POST', '', { meta: m }).then(null, function () { });
    },
    save: function (cb) {
      var d = GW.design, kind = GW.modeOf(), name = String(d.name || '').trim() || 'Untitled', updated = false;
      var entry = { name: name, kind: kind, ts: Date.now(), data: GW.serialize() };
      var old = shared.on && merged().filter(function (l) { return same(l, entry); })[0]; if (old && old.device) entry.device = old.device;   // a pixel-matched layout keeps its watch
      if (shared.on) {
        updated = merged().some(function (l) { return same(l, entry); });
        var p = pending().filter(function (x) { return !same(x, entry); }); p.push(entry);
        if (!writeJ(PKEY, p)) return { ok: false, name: name };   // browser storage full
        shared.sig = sigOf(merged());
        upload(entry, function (e) {
          if (!e) { var i = -1; shared.list.forEach(function (x, k) { if (same(x, entry)) i = k; }); i >= 0 ? shared.list[i] = entry : shared.list.push(entry); writeJ(CKEY, shared.list); }
          cb && cb(e);
          if (e && GW.toast) GW.toast('NOT saved to the shared library yet (' + e.message + '). It is kept in this browser and will be sent next time the site opens.');
        });
        return { ok: true, updated: updated, name: name, shared: true, pending: true };
      }
      var l2 = localAll();
      for (var k = 0; k < l2.length; k++) if (same(l2[k], entry)) { l2[k] = entry; updated = true; break; }
      if (!updated) l2.push(entry);
      if (!writeJ(LKEY, l2)) return { ok: false, name: name };
      return { ok: true, updated: updated, name: name };
    },
    // built-in layouts you removed from the list (kept in this browser only: it is a view setting; "restore" brings them back)
    hidden: function (kind) { try { return (JSON.parse(localStorage.getItem('gw.hidden.v1') || '[]')).filter(function (h) { return h.kind === kind; }).map(function (h) { return lkey(h.name); }); } catch (e) { return []; } },
    hide: function (name, kind) {
      var all; try { all = JSON.parse(localStorage.getItem('gw.hidden.v1') || '[]'); } catch (e) { all = []; }
      all.push({ name: name, kind: kind }); try { localStorage.setItem('gw.hidden.v1', JSON.stringify(all)); } catch (e) { }
    },
    restoreHidden: function (kind) {
      var all; try { all = JSON.parse(localStorage.getItem('gw.hidden.v1') || '[]'); } catch (e) { all = []; }
      try { localStorage.setItem('gw.hidden.v1', JSON.stringify(all.filter(function (h) { return h.kind !== kind; }))); } catch (e) { }
    },
    remove: function (name, kind) {
      if (shared.on) {
        shared.list = shared.list.filter(function (l) { return !(l.kind === kind && lkey(l.name) === lkey(name)); }); setPending(pending().filter(function (l) { return !(l.kind === kind && lkey(l.name) === lkey(name)); })); writeJ(CKEY, shared.list); shared.sig = sigOf(shared.list);
        call('DELETE', '?kind=' + encodeURIComponent(kind) + '&name=' + encodeURIComponent(name)).then(null, function (e) { GW.toast && GW.toast('Could not delete from the shared library: ' + e.message); });
        return;
      }
      var list = localAll().filter(function (l) { return !(l.kind === kind && lkey(l.name) === lkey(name)); });
      try { localStorage.setItem(LKEY, JSON.stringify(list)); } catch (e) { }
    }
  };
  GW.loadSaved = function (mode) {
    try { var s = localStorage.getItem(KEYS[mode || 'watch']); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  };
})(window.GW);
