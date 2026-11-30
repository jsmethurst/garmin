/* Sector gauge: a gauge made of whole segments laid round a circle (a "segmented ring"). Every segment is its own small filled shape with corners on whole
   pixels, and the gaps between segments are the same width everywhere, so the segments are crisp and exactly aligned from ring to ring. A segment is lit whole
   or not at all (1 to n lit). The preview and the watch fill the very same shapes. */
(function (GW) {
  'use strict';
  var T = GW.types, q = GW.q, rad = GW.rad;

  // the corners of every segment, in whole pixels
  function segments(el) {
    var n = Math.max(1, Math.min(24, Math.round(el.n || 8))), R1 = el.r + el.pen / 2, R0 = el.r - el.pen / 2, d = Math.max(0, el.gap || 0) / 2, out = [];
    function onCircle(R, b, side, along) {            // the point on circle R, d pixels inside the segment from the radial line at angle b (clock degrees)
      var a = rad(b), ux = Math.sin(a), uy = -Math.cos(a), tx = Math.cos(a), ty = Math.sin(a), s = side * d, t = Math.sqrt(Math.max(0, R * R - s * s));
      return [t * ux + s * tx, t * uy + s * ty];
    }
    for (var i = 0; i < n; i++) {
      var b0 = el.start + el.sweep * i / n, b1 = el.start + el.sweep * (i + 1) / n, bm = (b0 + b1) / 2;
      function mid(R) { var a = rad(bm); return [R * Math.sin(a), -R * Math.cos(a)]; }
      var pts = [onCircle(R1, b0, 1), mid(R1), onCircle(R1, b1, -1), onCircle(R0, b1, -1), mid(R0), onCircle(R0, b0, 1)];
      out.push(pts.map(function (p) { return [Math.round(el.cx + p[0]), Math.round(el.cy + p[1])]; }));
    }
    return out;
  }
  GW.sectorSegments = segments;
  function litCount(el, env) { var n = segments(el).length; return Math.floor(GW.arcProgress(el, env) * n + 1e-9); }

  T.sectorgauge = {
    label: 'Sector gauge (whole segments)', icon: '◔',
    defaults: function () { return { type: 'sectorgauge', name: 'Sector gauge', cx: 140, cy: 140, r: 125, pen: 11, start: 4, sweep: 64, n: 8, gap: 3, source: 'steps', min: null, max: null, color: '#00ffff', unlit: '#333333' }; },
    pos: [['cx', 'cy']],
    draw: function (ctx, el, env) {
      var lit = litCount(el, env);
      segments(el).forEach(function (pts, i) {
        ctx.fillStyle = q(i < lit ? el.color : el.unlit); ctx.beginPath();
        pts.forEach(function (p, k) { k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.fill();
      });
    },
    box: function (el) { var r = el.r + el.pen / 2; return { x: el.cx - r, y: el.cy - r, w: r * 2, h: r * 2 }; },
    hit: function (el, x, y) {
      var dx = x - el.cx, dy = y - el.cy, d = Math.sqrt(dx * dx + dy * dy);
      if (Math.abs(d - el.r) > el.pen / 2 + 4) return false;
      var a = (Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360) % 360, off = ((a - el.start) % 360 + 360) % 360;
      return off <= el.sweep + 4;
    },
    fields: function (el) {
      var s = GW.sources[el.source] || {};
      return [
        { k: 'source', t: 'source', label: 'Measures', kinds: ['num'] },
        { t: 'row', fields: [{ k: 'min', t: 'numopt', label: 'Empty at', ph: s.goal || s.mcGoal ? '0' : String((s.range || [0])[0]) },
          { k: 'max', t: 'numopt', label: 'Full at', ph: s.mcGoal ? 'daily goal' : String((s.range || [0, 100])[1]) }] },
        { t: 'h', label: 'Look' },
        { t: 'row', fields: [{ k: 'color', t: 'color', label: 'Lit' }, { k: 'unlit', t: 'color', label: 'Unlit' }] },
        { t: 'row', fields: [{ k: 'n', t: 'num', label: 'Segments', min: 1, max: 24 }, { k: 'gap', t: 'num', label: 'Gap between segments (px)', min: 0, max: 12 }] },
        { t: 'row', fields: [{ k: 'pen', t: 'num', label: 'Thickness', min: 2, max: 40 }, { k: 'r', t: 'num', label: 'Radius (middle of the ring)', min: 10, max: 200 }] },
        { t: 'h', label: 'Sweep (clock degrees: 0 = 12 o’clock, clockwise)' },
        { k: 'start', t: 'range', label: 'Start', min: 0, max: 359 },
        { k: 'sweep', t: 'range', label: 'Length', min: 10, max: 360 },
        { t: 'h', label: 'Centre' },
        { t: 'row', fields: [{ k: 'cx', t: 'num', label: 'X', min: -50, max: 330 }, { k: 'cy', t: 'num', label: 'Y', min: -50, max: 330 }] }
      ];
    },
    // Monkey C: the corner points are constants worked out here; the watch only counts the lit segments and fills each one
    gen: function (el, cg) {
      var s = GW.sources[el.source]; if (!s || !s.mcNum) return [];
      (s.imports || []).forEach(cg.imp); (s.perms || []).forEach(cg.perm); cg.helper('prog');
      var segs = segments(el), n = segs.length, id = String(el.id).replace(/[^A-Za-z0-9]/g, ''), r = s.range || [0, 100];
      var mn = el.min != null ? el.min : (s.mcGoal ? 0 : r[0]), mx = el.max != null ? String(el.max) : (s.mcGoal ? s.mcGoal(el, cg) : String(r[1]));
      cg.member('    const SG_' + id + ' = [\n        ' + segs.map(function (pts) { return '[' + pts.map(function (p) { return '[' + p[0] + ', ' + p[1] + ']'; }).join(', ') + ']'; }).join(',\n        ') + '\n    ];');
      return ['var p = prog(' + s.mcNum(el, cg) + ', ' + mn + ', ' + mx + ');',
        'var lit = (p * ' + n + '.0f).toNumber();',
        'for (var i = 0; i < ' + n + '; i++) {',
        '    dc.setColor((i < lit) ? ' + GW.mcColor(el.color) + ' : ' + GW.mcColor(el.unlit) + ', Graphics.COLOR_TRANSPARENT);',
        '    dc.fillPolygon(SG_' + id + '[i]);',
        '}'];
    }
  };
})(window.GW);
