/* Element types. Each: defaults, fields (inspector), draw (preview), box/hit, pos (draggable keys), gen (Monkey C). */
(function (GW) {
  'use strict';
  var T = GW.types = {};
  var q = GW.q, rad = GW.rad, clamp = GW.clamp;
  var N = function (v) { return Math.round(v); };

  function dashRect(ctx, b, col) {
    ctx.save(); ctx.strokeStyle = col || '#ffd400'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.strokeRect(b.x - 0.5, b.y - 0.5, b.w + 1, b.h + 1); ctx.restore();
  }
  GW.dashRect = dashRect;

  // Garmin arc angle (0 = 3 o'clock, counter-clockwise) from clock angle (0 = 12 o'clock, clockwise)
  function G(clockDeg) { return (((90 - clockDeg) % 360) + 360) % 360; }
  GW.garminAngle = function (c) { return N(G(c)); };

  // Use a data source in codegen: imports + permissions
  function useSource(src, cg) {
    (src.imports || []).forEach(cg.imp);
    (src.perms || []).forEach(cg.perm);
  }

  function ptsToMc(pts) { return '[' + pts.map(function (p) { return '[' + N(p[0]) + ', ' + N(p[1]) + ']'; }).join(', ') + ']'; }

  // ================= TEXT =================
  // Every character a text element can show, or null when that is not known (then the whole set is exported).
  GW.textChars = function (el) {
    var s = GW.sources[el.source], D = '0123456789', c;
    if (!s) return null;
    if (s.chars !== undefined) return s.chars == null ? null : s.chars + (el.prefix || '') + (el.suffix || '') + ' ';   // a data slot's text: all its readings' characters
    switch (el.source) {
      case 'custom': c = el.text == null ? '' : el.text; break;
      case 'time': c = D + (el.sep || ''); break;
      case 'hour': case 'minute': case 'second': c = D; break;
      case 'ampm': c = 'AMP'; break;
      case 'date': c = GW.dateChars(el.fmt || 'ddd DD MMM', el.tr); break;
      case 'weatherDesc': c = GW.WX_NAMES.join(''); break;
      case 'nyZone': c = 'EDTS'; break;
      case 'sunrise': case 'sunset': case 'sunNext': case 'nyTime': c = D + ':-'; break;
      case 'stepGoal': case 'workoutDist': c = D + '.-'; break;
      case 'temp': c = D + '.-'; break;
      default:
        if (s.kind === 'num' && el.source !== 'moonIllum') c = D + '.-'; else return null;
    }
    c += (el.prefix || '') + (el.suffix || '') + ' ';
    return el.upper ? c.toUpperCase() : c;
  };

  T.text = {
    label: 'Text / data', icon: 'T',
    defaults: function () {
      return { type: 'text', name: 'Text', x: 140, y: 140, source: 'time', font: 'FONT_NUMBER_HOT', color: '#ffffff', justify: 'C',
        prefix: '', suffix: '', upper: false, hmode: 'auto', lz: true, secs: false, sep: ':', fmt: 'ddd DD MMM', unit: 'auto', text: 'HELLO' };
    },
    pos: [['x', 'y']],
    string: function (el, env) {
      var s = (el.prefix || '') + GW.srcStr(el, env) + (el.suffix || '');
      if (el.lower) s = GW.trLower(s);
      return el.upper ? s.toUpperCase() : s;
    },
    draw: function (ctx, el, env) {
      if (el.rot) { // rotated copy (export option): turn the text about its own anchor point
        ctx.save(); ctx.translate(el.x, el.y); ctx.rotate(rad(el.rot));
        GW.drawText(ctx, GW.fontFor(el), T.text.string(el, env), 0, 0, el.justify, q(el.color), el.vtop); ctx.restore(); return;
      }
      if (el.halo) {   // a thin outline around the text, visible only where a hand lies under it (as if the hand were cut away behind a bold copy of the text)
        var polys = GW.handPolys(GW.design, env);
        if (polys.length) {
          ctx.save(); ctx.beginPath();
          polys.forEach(function (pts) { pts.forEach(function (p, i) { i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.closePath(); });
          ctx.clip('nonzero');
          GW.haloOffsets(el.haloW || 1).forEach(function (d) { GW.drawText(ctx, GW.fontFor(el), T.text.string(el, env), el.x + d[0], el.y + d[1], el.justify, q(el.halo), el.vtop); });
          ctx.restore();
        }
      }
      if (GW.fx.textStyled(el)) { GW.fx.drawText(ctx, el, env, T.text.string(el, env), T); return; }
      GW.drawText(ctx, GW.fontFor(el), T.text.string(el, env), el.x, el.y, el.justify, q(el.color), el.vtop);
    },
    box: function (el, env, ctx) { return GW.layoutText(ctx, GW.fontFor(el), T.text.string(el, env), el.x, el.y, el.justify, el.vtop); },
    fields: function (el) {
      var src = GW.sources[el.source] || {}, o = src.opts || [], f = [];
      f.push({ k: 'source', t: 'source', label: 'Shows' });
      if (o.indexOf('text') >= 0) f.push({ k: 'text', t: 'text', label: 'Text' });
      if (o.indexOf('hmode') >= 0) f.push({ k: 'hmode', t: 'seg', label: 'Clock', opts: [['auto', 'Watch'], ['h24', '24h'], ['h12', '12h']] });
      if (o.indexOf('ampm1') >= 0) f.push({ k: 'ap1', t: 'check', label: 'Just A or P (not AM / PM)' });
      if (o.indexOf('lz') >= 0) f.push({ k: 'lz', t: 'check', label: 'Leading zero on hour' });
      if (o.indexOf('secs') >= 0) f.push({ k: 'secs', t: 'check', label: 'Show seconds' });
      if (o.indexOf('sep') >= 0) f.push({ k: 'sep', t: 'seg', label: 'Separator', opts: [[':', ':'], ['.', '.'], [' ', 'space'], ['', 'none']] });
      if (o.indexOf('datefmt') >= 0) f.push({ t: 'datefmt' });
      if (o.indexOf('trnames') >= 0) f.push({ k: 'tr', t: 'check', label: 'Turkish names' });
      if (o.indexOf('unit_temp') >= 0) f.push({ k: 'unit', t: 'seg', label: 'Unit', opts: [['auto', 'Watch'], ['C', '°C'], ['F', '°F']] });
      if (o.indexOf('unit_dist') >= 0) f.push({ k: 'unit', t: 'seg', label: 'Unit', opts: [['auto', 'Watch'], ['km', 'km'], ['mi', 'mi']] });
      if (o.indexOf('unit_alt') >= 0) f.push({ k: 'unit', t: 'seg', label: 'Unit', opts: [['auto', 'Watch'], ['m', 'm'], ['ft', 'ft']] });
      f.push({ t: 'h', label: 'Style' });
      f.push({ k: 'font', t: 'font', label: 'Typeface' });
      var bf = GW.customFont(el.font);
      if (bf && bf.prebuilt) f.push({ t: 'note', text: 'A prebuilt bitmap font: one fixed size, exactly as drawn.' });
      if (bf && !bf.prebuilt) {
        f.push({ t: 'row', fields: [{ k: 'fontSize', t: 'numopt', label: 'Size (px)', ph: String(bf.px) }, { k: 'capH', t: 'numopt', label: 'or cap height (px)', ph: '' }, { t: 'spacing' }] });
        f.push({ t: 'row', fields: [{ t: 'thicken' }, { t: 'aa' }] });
        if (bf.upload) f.push({ t: 'weight' });
        f.push({ t: 'glyphs' }); f.push({ t: 'tabular' }); f.push({ t: 'uniform' }); f.push({ t: 'fontsizes' });
      }
      f.push({ k: 'vtop', t: 'check', label: 'Y is the top of the line (like Garmin’s own drawText), not its middle' });
      f.push({ k: 'color', t: 'color', label: 'Color' });
      GW.fx.textFields(el).forEach(function (x) { f.push(x); });
      f.push({ k: 'justify', t: 'seg', label: 'Align on X', opts: [['L', 'Left'], ['C', 'Centre'], ['R', 'Right']] });
      f.push({ t: 'row', fields: [{ k: 'prefix', t: 'text', label: 'Before' }, { k: 'suffix', t: 'text', label: 'After' }] });
      f.push({ k: 'upper', t: 'check', label: 'UPPERCASE' });
      f.push({ k: 'lower', t: 'check', label: 'lowercase (Turkish dates and names are lowered correctly)' });
      f.push({ k: 'halo', t: 'optcolor', label: 'Outline where an analog hand is under it' });
      f.push({ t: 'h', label: 'Position (text centre line)' });
      f.push({ t: 'row', fields: [{ k: 'x', t: 'num', label: 'X', min: -50, max: 330 }, { k: 'y', t: 'num', label: 'Y', min: -50, max: 330 }] });
      return f;
    },
    gen: function (el, cg) {
      var src = GW.sources[el.source]; if (!src) return [];
      useSource(src, cg);
      var parts = [];
      if (el.prefix) parts.push(GW.mcLit(el.prefix));
      parts.push(src.mcStr(el, cg));
      if (el.suffix) parts.push(GW.mcLit(el.suffix));
      var expr = parts.join(' + ');
      if (el.upper) expr = '(' + expr + ').toUpper()';
      if (el.lower && !(el.source === 'date' && el.tr)) expr = '(' + expr + ').toLower()';   // Turkish dates carry their own lower-case tables
      var j = { L: 'LEFT', C: 'CENTER', R: 'RIGHT' }[el.justify] || 'CENTER';
      var fid = GW.fontFor(el), cf = el.rot && GW.customFont(fid);
      var tch = GW.textChars(el);
      if (cf) cg.fontChars(fid + '_r' + (el.rot < 0 ? 'n' + Math.round(-el.rot) : Math.round(el.rot)), null); else cg.fontChars(fid, tch);   // a turned copy keeps the whole set
      if (cf) { // bitmap fonts cannot be rotated on the watch: use a copy whose glyph images are pre-rotated and place them one by one
        var met = GW.fontMetrics(cf), k = (met.asc - met.desc) / 2, th = rad(el.rot), rf = cg.rotFont(fid, el.rot);
        cg.helper('rotTxt');
        return [
          'dc.setColor(' + GW.mcColor(el.color) + ', Graphics.COLOR_TRANSPARENT);',
          'rotTxt(dc, ' + rf.ref + ', ' + rf.adv + ', ' + rf.m + ', ' + expr + ', ' + (el.x - k * Math.sin(th)).toFixed(1) + ', ' + (el.y + k * Math.cos(th)).toFixed(1) + ', ' + ({ L: 0, C: 1, R: 2 }[el.justify] == null ? 1 : { L: 0, C: 1, R: 2 }[el.justify]) + ');'
        ];
      }
      var out = [];
      if (el.halo && (cg.design.elements || []).some(function (e) { return e.type === 'hands' && !e.hidden; })) {
        cg.helper('hugText');
        var hw = el.haloW || 1, offs = 'HALO_' + hw;   // one shared constant per outline width, not a new list on every redraw
        cg.member('    const HALO_' + hw + ' = [' + GW.haloOffsets(hw).map(function (d) { return '[' + d[0] + ', ' + d[1] + ']'; }).join(', ') + '];');
        out.push('hugText(dc, ' + expr + ', ' + cg.font(fid) + ', ' + N(el.x) + ', ' + N(el.y) + ', Graphics.TEXT_JUSTIFY_' + j + (el.vtop ? '' : ' | Graphics.TEXT_JUSTIFY_VCENTER') + ', ' + GW.mcColor(el.halo) + ', ' + offs + ');');
      }
      if (GW.fx.textStyled(el)) return GW.fx.genText(el, cg, expr, cg.font(fid), 'Graphics.TEXT_JUSTIFY_' + j + (el.vtop ? '' : ' | Graphics.TEXT_JUSTIFY_VCENTER'), out);
      out.push('dc.setColor(' + GW.mcColor(el.color) + ', Graphics.COLOR_TRANSPARENT);',
        'dc.drawText(' + N(el.x) + ', ' + N(el.y) + ', ' + cg.font(fid) + ', ' + expr + ', Graphics.TEXT_JUSTIFY_' + j + (el.vtop ? '' : ' | Graphics.TEXT_JUSTIFY_VCENTER') + ');');
      return out;
    }
  };

  // ================= ARC GAUGE =================
  // the round end of an arc: a filled circle on the watch (2 * hw + 1 pixels across), made just as wide as the stroke, never wider
  function capHw(el) { return Math.max(1, Math.floor((el.pen - 1) / 2)); }
  function arcProgress(el, env) {
    var s = GW.sources[el.source]; if (!s || !s.num) return 0;
    var v = s.num(env); if (v == null) return 0;
    var r = GW.srcRange(el.source, env);
    var mn = el.min != null ? el.min : r[0], mx = el.max != null ? el.max : r[1];
    return mx > mn ? clamp((v - mn) / (mx - mn), 0, 1) : 0;
  }
  function arcPoint(cx, cy, r, clockDeg) { var a = rad(clockDeg - 90); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
  GW.arcProgress = arcProgress;

  // Segmented arc: the sweep is cut into `segs` equal slices separated by `segGap` px (turned into degrees with gap / r); slice i covers
  // the value range [i/N, (i+1)/N] and is filled in proportion to it. Whole degrees, so the preview and the watch agree.
  function arcSlices(el) {
    var n = Math.max(1, Math.min(60, N(el.segs || 1))), sgn = el.dir === 'ccw' ? -1 : 1, closed = el.sweep >= 359;
    var gd = Math.max(0, el.segGap || 0) / Math.max(1, el.r) * 180 / Math.PI, a = (el.sweep - (closed ? n : n - 1) * gd) / n, out = [];
    a = Math.max(1, a);
    for (var i = 0; i < n; i++) out.push({ s: N(el.start + sgn * i * (a + gd)), len: Math.max(1, N(a)) });
    return out;
  }
  function segArcDraw(ctx, el, env) {
    var p = arcProgress(el, env), sl = arcSlices(el), n = sl.length, cw = el.dir !== 'ccw', sgn = cw ? 1 : -1, hw = capHw(el) + 0.5;
    var col = q(el.color), trk = el.track === 'none' ? null : (el.track === 'auto' ? GW.dim(el.color) : q(el.track));
    var cols = GW.fx.isGrad(el) ? GW.fx.ramp(el.color, el.color2 || '#0000ff', el.grad, n) : null, lastEnd = el.start, lastCol = cols ? cols[0] : col;
    ctx.lineCap = 'butt';
    function arcTo(s0, deg, color) {
      ctx.strokeStyle = color; ctx.lineWidth = el.pen;
      var a0 = rad(s0 - 90); ctx.beginPath(); ctx.arc(el.cx, el.cy, el.r, a0, a0 + sgn * rad(deg), !cw); ctx.stroke();
    }
    function cap(deg, color) { var pt = arcPoint(el.cx, el.cy, el.r, deg); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(pt[0], pt[1], hw, 0, Math.PI * 2); ctx.fill(); }
    sl.forEach(function (c, i) {
      var f = clamp(p * n - i, 0, 1), fl = el.segWhole ? (f >= 1 ? c.len : 0) : Math.floor(c.len * f), ci = cols ? cols[i] : col;   // segWhole: a segment is lit whole or not at all
      if (trk) arcTo(c.s, c.len, trk);
      if (fl > 0) { arcTo(c.s, fl, ci); lastEnd = c.s + sgn * fl; lastCol = ci; }
      if (el.round && c.len < 359) {
        if (trk) cap(c.s + sgn * c.len, trk);
        if (fl > 0) cap(c.s, ci); else if (trk) cap(c.s, trk);
        if (fl > 0) cap(c.s + sgn * fl, ci);
      }
    });
    GW.fx.drawMarker(ctx, el, lastEnd, el.mkColor ? q(el.mkColor) : lastCol);
  }
  T.arc = {
    label: 'Arc gauge', icon: '◠',
    defaults: function () {
      return { type: 'arc', name: 'Arc', cx: 140, cy: 140, r: 128, pen: 9, start: 225, sweep: 270, dir: 'cw', source: 'steps',
        min: null, max: null, color: '#00ffff', track: 'auto', round: true, grad: 'none', mk: 'none', mks: 5, mkp: 'on' };
    },
    pos: [['cx', 'cy']],
    draw: function (ctx, el, env) {
      if ((el.segs || 1) > 1) return segArcDraw(ctx, el, env);
      var p = arcProgress(el, env), cw = el.dir !== 'ccw', sgn = cw ? 1 : -1;
      var a0 = rad(el.start - 90), hw = capHw(el) + 0.5;
      var col = q(el.color), trk = el.track === 'none' ? null : (el.track === 'auto' ? GW.dim(el.color) : q(el.track));
      ctx.lineCap = 'butt';
      function arcTo(deg, color) {
        ctx.strokeStyle = color; ctx.lineWidth = el.pen;
        ctx.beginPath(); ctx.arc(el.cx, el.cy, el.r, a0, a0 + sgn * rad(deg), !cw); ctx.stroke();
      }
      var realFill = Math.floor(el.sweep * p), fill = (el.nofill && (el.segs || 1) <= 1) ? 0 : realFill, gr = GW.fx.isGrad(el) ? GW.fx.arcBands(el) : null, colS = col, colE = col;
      if (trk) arcTo(Math.min(el.sweep, 359), trk);
      if (gr) {   // a gradient fixed along the sweep, revealed by the fill; each band is drawn a degree long so no seam shows
        colS = q(gr.c[0]); colE = colS;
        for (var gi = 0; gi < gr.n && gr.d[gi] < fill; gi++) {
          var g0 = gr.d[gi], g1 = Math.min(gr.b[gi], fill);
          ctx.strokeStyle = q(gr.c[gi]); ctx.lineWidth = el.pen; colE = q(gr.c[gi]);
          ctx.beginPath(); ctx.arc(el.cx, el.cy, el.r, a0 + sgn * rad(g0), a0 + sgn * rad(g1), !cw); ctx.stroke();
        }
      } else if (fill > 0) arcTo(fill, col);
      function cap(deg, color) {
        var pt = arcPoint(el.cx, el.cy, el.r, el.start + sgn * deg);
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(pt[0], pt[1], hw, 0, Math.PI * 2); ctx.fill();
      }
      if (el.round && el.sweep < 359) {
        if (trk) cap(el.sweep, trk);
        if (fill > 0) cap(0, colS); else if (trk) cap(0, trk);
        if (fill > 0) cap(fill, colE);
      } else if (el.round && fill > 0 && fill < 359) {   // a full ring has no ends of its own: only the filled part gets round ends
        cap(0, colS); cap(fill, colE);
      }
      GW.fx.drawMarker(ctx, el, el.start + sgn * realFill, el.mkColor ? q(el.mkColor) : colE);
    },
    box: function (el) { var r = el.r + el.pen / 2; return { x: el.cx - r, y: el.cy - r, w: r * 2, h: r * 2 }; },
    hit: function (el, x, y) {
      var dx = x - el.cx, dy = y - el.cy, d = Math.sqrt(dx * dx + dy * dy);
      if (Math.abs(d - el.r) > el.pen / 2 + 6) return false;
      var a = (Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360) % 360; // clock angle
      var off = el.dir === 'ccw' ? ((el.start - a) + 720) % 360 : ((a - el.start) + 720) % 360;
      return off <= el.sweep + 6 || off >= 354;
    },
    fields: function (el) {
      var s = GW.sources[el.source] || {}, gr = GW.fx.isGrad(el);
      return [
        { k: 'source', t: 'source', label: 'Measures', kinds: ['num'] },
        { t: 'row', fields: [{ k: 'min', t: 'numopt', label: 'Empty at', ph: s.goal || s.mcGoal ? '0' : String((s.range || [0])[0]) },
          { k: 'max', t: 'numopt', label: 'Full at', ph: s.mcGoal ? 'daily goal' : String((s.range || [0, 100])[1]) }] },
        { t: 'h', label: 'Look' },
        { k: 'color', t: 'color', label: gr ? 'Gradient: start color' : 'Fill color' },
        { t: 'fxpresets', ks: { on: 'grad', c1: 'color', c2: 'color2' } },
        { k: 'grad', t: 'seg', label: 'Color style', opts: [['none', 'Solid'], ['rainbow', 'Rainbow'], ['blend', 'Blend']] },
        gr ? { k: 'color2', t: 'fxcolor', label: 'Gradient: end color' } : null,
        gr ? { k: 'gcoarse', t: 'check', label: 'Coarse bands (off = smooth: blends the watch’s 64 colours by dithering)' } : null,
        gr && el.gcoarse ? { k: 'gsteps', t: 'num', label: 'Bands', min: 2, max: 48 } : null,
        (el.segs || 1) <= 1 ? { k: 'nofill', t: 'check', label: 'No fill (hide the filled arc; only the track and the end marker show)' } : null,
        { k: 'track', t: 'track', label: 'Track' },
        { k: 'round', t: 'check', label: 'Rounded ends' },
        { t: 'row', fields: [{ k: 'segs', t: 'num', label: 'Segments (1 = one arc)', min: 1, max: 60 }, (el.segs || 1) > 1 ? { k: 'segGap', t: 'num', label: 'Gap (px)', min: 0, max: 20 } : null].filter(Boolean) },
        (el.segs || 1) > 1 ? { k: 'segWhole', t: 'check', label: 'Light whole segments only (no partly lit segment)' } : null,
        { t: 'row', fields: [{ k: 'pen', t: 'num', label: 'Thickness', min: 1, max: 40 }, { k: 'r', t: 'num', label: 'Radius', min: 5, max: 200 }] },
        { t: 'h', label: 'Sweep (clock degrees: 0 = 12 o’clock)' },
        { k: 'start', t: 'range', label: 'Start', min: 0, max: 359 },
        { k: 'sweep', t: 'range', label: 'Length', min: 10, max: 360 },
        { k: 'dir', t: 'seg', label: 'Direction', opts: [['cw', 'Clockwise'], ['ccw', 'Counter-clockwise']] },
        { t: 'h', label: 'Centre' },
        { t: 'row', fields: [{ k: 'cx', t: 'num', label: 'X', min: -50, max: 330 }, { k: 'cy', t: 'num', label: 'Y', min: -50, max: 330 }] }
      ].filter(Boolean).concat(GW.fx.markerFields(el));
    },
    gen: function (el, cg) {
      var s = GW.sources[el.source]; if (!s || !s.mcNum) return [];
      useSource(s, cg); cg.helper('prog'); cg.helper('ang');
      var cw = el.dir !== 'ccw', sw = Math.min(N(el.sweep), 359);
      var sg = GW.garminAngle(el.start), dirC = cw ? 'Graphics.ARC_CLOCKWISE' : 'Graphics.ARC_COUNTER_CLOCKWISE';
      var endT = GW.garminAngle(el.start + (cw ? 1 : -1) * sw);
      var r = s.range || [0, 100];
      var mn = el.min != null ? el.min : (s.mcGoal ? 0 : r[0]);
      var mx = el.max != null ? String(el.max) : (s.mcGoal ? s.mcGoal(el, cg) : String(r[1]));
      var track = el.track === 'none' ? null : GW.mcColor(el.track === 'auto' ? GW.dim(el.color) : el.track);
      var fc = GW.mcColor(el.color), cx = N(el.cx), cy = N(el.cy), R = N(el.r), hw = capHw(el);
      var L = [], grad = GW.fx.isGrad(el), aid = String(el.id).replace(/[^A-Za-z0-9]/g, ''), mk = el.mk && el.mk !== 'none';
      var mkCol = el.mkColor ? GW.mcColor(el.mkColor) : null;
      if ((el.segs || 1) > 1) {
        // the slice angles are class constants built once; the loop below only reads them
        var sl = arcSlices(el), n = sl.length, id = String(el.id).replace(/[^A-Za-z0-9]/g, '');
        cg.member('    const ARC_' + id + '_S = [' + sl.map(function (c) { return GW.garminAngle(c.s); }).join(', ') + '];');
        cg.member('    const ARC_' + id + '_E = [' + sl.map(function (c) { return GW.garminAngle(c.s + (cw ? 1 : -1) * c.len); }).join(', ') + '];');
        cg.member('    const ARC_' + id + '_L = [' + sl.map(function (c) { return c.len; }).join(', ') + '];');
        var S = 'ARC_' + id + '_S[i]', E = 'ARC_' + id + '_E[i]', Ln = 'ARC_' + id + '_L[i]';
        var fcI = fc;
        if (grad) {   // each slice has its own color from the gradient
          cg.member('    const ARC_' + id + '_C = [' + GW.fx.ramp(el.color, el.color2 || '#0000ff', el.grad, n).map(GW.mcColor).join(', ') + '];');
          fcI = 'ARC_' + id + '_C[i]';
        }
        L.push('var q = prog(' + s.mcNum(el, cg) + ', ' + mn + ', ' + mx + ') * ' + n + '.0f;');
        if (mk) L.push('var ma = ' + sg + ';', 'var mc = ' + (grad ? 'ARC_' + id + '_C[0]' : fc) + ';');
        L.push('dc.setPenWidth(' + N(el.pen) + ');');
        L.push('for (var i = 0; i < ' + n + '; i++) {');
        L.push('    var f = q - i;', '    if (f < 0.0f) { f = 0.0f; }', '    if (f > 1.0f) { f = 1.0f; }', '    var fl = ' + (el.segWhole ? '(f >= 1.0f) ? ' + Ln + ' : 0;' : '(' + Ln + ' * f).toNumber();'));
        if (track) L.push('    dc.setColor(' + track + ', Graphics.COLOR_TRANSPARENT);', '    dc.drawArc(' + cx + ', ' + cy + ', ' + R + ', ' + dirC + ', ' + S + ', ' + E + ');');
        L.push('    if (fl > 0) {', '        dc.setColor(' + fcI + ', Graphics.COLOR_TRANSPARENT);', '        dc.drawArc(' + cx + ', ' + cy + ', ' + R + ', ' + dirC + ', ' + S + ', ang(' + S + (cw ? ' - ' : ' + ') + 'fl));');
        if (mk) L.push('        ma = ang(' + S + (cw ? ' - ' : ' + ') + 'fl);', '        mc = ' + fcI + ';');
        L.push('    }');
        if (el.round) {
          cg.helper('cap');
          var ok = sl[0].len < 359;
          if (ok) {
            if (track) L.push('    dc.setColor(' + track + ', Graphics.COLOR_TRANSPARENT);', '    cap(dc, ' + cx + ', ' + cy + ', ' + R + ', ' + E + ', ' + hw + ');');
            L.push('    dc.setColor(' + (track ? '(fl > 0) ? ' + fcI + ' : ' + track : fcI) + ', Graphics.COLOR_TRANSPARENT);', '    cap(dc, ' + cx + ', ' + cy + ', ' + R + ', ' + S + ', ' + hw + ');');
            L.push('    if (fl > 0) {', '        dc.setColor(' + fcI + ', Graphics.COLOR_TRANSPARENT);', '        cap(dc, ' + cx + ', ' + cy + ', ' + R + ', ang(' + S + (cw ? ' - ' : ' + ') + 'fl), ' + hw + ');', '    }');
          }
        }
        L.push('}');
        if (mk) L.push('dc.setColor(' + (mkCol || 'mc') + ', Graphics.COLOR_TRANSPARENT);', GW.fx.genMarker(el, cg, 'ma', mkCol || 'mc'));
        L.push('dc.setPenWidth(1);');
        return L;
      }
      L.push('var p = prog(' + s.mcNum(el, cg) + ', ' + mn + ', ' + mx + ');');
      L.push('var f = (' + sw + '.0 * p).toNumber();');
      var nf = !!el.nofill, FM = nf ? 'fm' : 'f';
      if (nf) L.push('var fm = f;', 'f = 0;');
      L.push('dc.setPenWidth(' + N(el.pen) + ');');
      if (track) {
        L.push('dc.setColor(' + track + ', Graphics.COLOR_TRANSPARENT);');
        L.push('dc.drawArc(' + cx + ', ' + cy + ', ' + R + ', ' + dirC + ', ' + sg + ', ' + endT + ');');
      }
      var fcS = fc, fcE = fc, ending = '(f > 0)';
      if (grad) {   // a gradient fixed along the sweep: one short arc per band, each a degree long so no seam shows
        var gr = GW.fx.arcBands(el), P = 'ARC_' + aid;
        cg.member('    const ' + P + '_C = [' + gr.c.map(GW.mcColor).join(', ') + '];');
        cg.member('    const ' + P + '_D = [' + gr.d.join(', ') + '];');
        cg.member('    const ' + P + '_B = [' + gr.b.join(', ') + '];');
        L.push('var gi = 0;', 'for (var i = 0; i < ' + gr.n + '; i++) {', '    if (' + P + '_D[i] >= f) { break; }', '    var gb = ' + P + '_B[i];', '    if (gb > f) { gb = f; }',
          '    dc.setColor(' + P + '_C[i], Graphics.COLOR_TRANSPARENT);',
          '    dc.drawArc(' + cx + ', ' + cy + ', ' + R + ', ' + dirC + ', ang(' + sg + (cw ? ' - ' : ' + ') + P + '_D[i]), ang(' + sg + (cw ? ' - ' : ' + ') + 'gb));', '    gi = i;', '}');
        fcS = P + '_C[0]'; fcE = P + '_C[gi]';
      } else {
        L.push('if (f > 0) {');
        L.push('    dc.setColor(' + fc + ', Graphics.COLOR_TRANSPARENT);');
        L.push('    dc.drawArc(' + cx + ', ' + cy + ', ' + R + ', ' + dirC + ', ' + sg + ', ang(' + sg + (cw ? ' - ' : ' + ') + 'f));');
        L.push('}');
      }
      if (el.round && sw < 359) {
        cg.helper('cap');
        if (track) {
          L.push('dc.setColor(' + track + ', Graphics.COLOR_TRANSPARENT);');
          L.push('cap(dc, ' + cx + ', ' + cy + ', ' + R + ', ' + endT + ', ' + hw + ');');
        }
        L.push('dc.setColor(' + (track ? '(f > 0) ? ' + fcS + ' : ' + track : fcS) + ', Graphics.COLOR_TRANSPARENT);');
        L.push('cap(dc, ' + cx + ', ' + cy + ', ' + R + ', ' + sg + ', ' + hw + ');');
        L.push('if (f > 0) {');
        L.push('    dc.setColor(' + fcE + ', Graphics.COLOR_TRANSPARENT);');
        L.push('    cap(dc, ' + cx + ', ' + cy + ', ' + R + ', ang(' + sg + (cw ? ' - ' : ' + ') + 'f), ' + hw + ');');
        L.push('}');
      } else if (el.round) {   // a full ring: only the filled part gets round ends
        cg.helper('cap');
        L.push('if (f > 0 && f < 359) {');
        L.push('    dc.setColor(' + fcS + ', Graphics.COLOR_TRANSPARENT);');
        L.push('    cap(dc, ' + cx + ', ' + cy + ', ' + R + ', ' + sg + ', ' + hw + ');');
        L.push('    dc.setColor(' + fcE + ', Graphics.COLOR_TRANSPARENT);');
        L.push('    cap(dc, ' + cx + ', ' + cy + ', ' + R + ', ang(' + sg + (cw ? ' - ' : ' + ') + 'f), ' + hw + ');');
        L.push('}');
      }
      if (mk) L.push('dc.setColor(' + (mkCol || fcE) + ', Graphics.COLOR_TRANSPARENT);', GW.fx.genMarker(el, cg, 'ang(' + sg + (cw ? ' - ' : ' + ') + FM + ')', mkCol || fcE));
      L.push('dc.setPenWidth(1);');
      return L;
    }
  };

  // ================= TICKS (dial markers) =================
  T.ticks = {
    label: 'Dial ticks', icon: '┼',
    defaults: function () {
      return { type: 'ticks', name: 'Ticks', cx: 140, cy: 140, r: 138, len: 7, count: 60, major: 5, majorLen: 15, width: 1, majorWidth: 3, color: '#aaaaaa', majorColor: '#ffffff' };
    },
    pos: [['cx', 'cy']],
    draw: function (ctx, el) {
      for (var i = 0; i < el.count; i++) {
        var maj = el.major > 0 && i % el.major === 0, a = rad(i * 360 / el.count - 90);
        var len = maj ? el.majorLen : el.len, c = Math.cos(a), s = Math.sin(a);
        var tw = maj ? el.majorWidth : el.width;
        if (el.flat && tw >= 2) {   // a filled rectangle with whole-pixel corners, like the watch draws it
          var hw = tw / 2, nx = -s * hw, ny = c * hw, x1 = el.cx + el.r * c, y1 = el.cy + el.r * s, x2 = el.cx + (el.r - len) * c, y2 = el.cy + (el.r - len) * s;
          ctx.fillStyle = q(maj ? el.majorColor : el.color); ctx.beginPath();
          [[x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x2 - nx, y2 - ny], [x2 + nx, y2 + ny]].forEach(function (p, j) { var X = Math.floor(p[0] + 0.5), Y = Math.floor(p[1] + 0.5); if (j) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
          ctx.closePath(); ctx.fill(); continue;
        }
        ctx.strokeStyle = q(maj ? el.majorColor : el.color); ctx.lineWidth = maj ? el.majorWidth : el.width; ctx.lineCap = el.round && ctx.lineWidth >= 3 ? 'round' : 'butt';
        ctx.beginPath(); ctx.moveTo(el.cx + el.r * c, el.cy + el.r * s); ctx.lineTo(el.cx + (el.r - len) * c, el.cy + (el.r - len) * s); ctx.stroke();
      }
    },
    box: function (el) { return { x: el.cx - el.r, y: el.cy - el.r, w: el.r * 2, h: el.r * 2 }; },
    hit: function (el, x, y) {
      var d = Math.hypot(x - el.cx, y - el.cy);
      return d <= el.r + 4 && d >= el.r - Math.max(el.len, el.majorLen) - 4;
    },
    fields: function () {
      return [
        { k: 'count', t: 'seg', label: 'Marks', opts: [[12, '12'], [24, '24'], [48, '48'], [60, '60'], [120, '120']], num: true },
        { k: 'major', t: 'num', label: 'Big mark every', min: 0, max: 60 },
        { k: 'round', t: 'check', label: 'Rounded ends (marks 3 px or wider)' },
        { k: 'flat', t: 'check', label: 'Square ends, drawn as filled shapes (crisper than thick lines; marks 2 px or wider)' },
        { t: 'h', label: 'Small marks' },
        { k: 'color', t: 'color', label: 'Color' },
        { t: 'row', fields: [{ k: 'len', t: 'num', label: 'Length', min: 1, max: 40 }, { k: 'width', t: 'num', label: 'Width', min: 1, max: 8 }] },
        { t: 'h', label: 'Big marks' },
        { k: 'majorColor', t: 'color', label: 'Color' },
        { t: 'row', fields: [{ k: 'majorLen', t: 'num', label: 'Length', min: 1, max: 40 }, { k: 'majorWidth', t: 'num', label: 'Width', min: 1, max: 8 }] },
        { t: 'h', label: 'Placement' },
        { k: 'r', t: 'range', label: 'Outer radius', min: 20, max: 200 },
        { t: 'row', fields: [{ k: 'cx', t: 'num', label: 'X', min: -50, max: 330 }, { k: 'cy', t: 'num', label: 'Y', min: -50, max: 330 }] }
      ];
    },
    gen: function (el, cg) {
      var n = N(el.count), L = [];
      L.push('for (var i = 0; i < ' + n + '; i++) {');
      L.push('    var a = i * ' + (360 / n) + ' * Math.PI / 180.0;');
      L.push('    var s = Math.sin(a);');
      L.push('    var c = Math.cos(a);');
      var cx = N(el.cx), cy = N(el.cy), r = N(el.r);
      function seg(len, w) {
        var x1 = cx + ' + ((' + r + ') * s).toNumber()', y1 = cy + ' - ((' + r + ') * c).toNumber()', x2 = cx + ' + ((' + (r - len) + ') * s).toNumber()', y2 = cy + ' - ((' + (r - len) + ') * c).toNumber()';
        if (el.flat && w >= 2) {   // a rotated rectangle filled with whole-pixel corners: square ends and no soft edge
          var hw2 = w / 2;
          return '    var xa = (' + cx + ' + (' + r + ') * s).toFloat();\n    var ya = (' + cy + ' - (' + r + ') * c).toFloat();\n    var xb = (' + cx + ' + (' + (r - len) + ') * s).toFloat();\n    var yb = (' + cy + ' - (' + (r - len) + ') * c).toFloat();\n    var nx = (' + hw2 + ' * c).toFloat();\n    var ny = (' + hw2 + ' * s).toFloat();\n    dc.fillPolygon([[(xa - nx + 0.5).toNumber(), (ya - ny + 0.5).toNumber()], [(xa + nx + 0.5).toNumber(), (ya + ny + 0.5).toNumber()], [(xb + nx + 0.5).toNumber(), (yb + ny + 0.5).toNumber()], [(xb - nx + 0.5).toNumber(), (yb - ny + 0.5).toNumber()]]);';
        }
        if (!(el.round && w >= 3)) return '    dc.drawLine(' + x1 + ', ' + y1 + ', ' + x2 + ', ' + y2 + ');';
        var hw = Math.round(w / 2);   // round ends: a filled circle at each end of the line
        return '    var xa = ' + x1 + ';\n    var ya = ' + y1 + ';\n    var xb = ' + x2 + ';\n    var yb = ' + y2 + ';\n    dc.drawLine(xa, ya, xb, yb);\n    dc.fillCircle(xa, ya, ' + hw + ');\n    dc.fillCircle(xb, yb, ' + hw + ');';
      }
      if (el.major > 0) {
        L.push('    if (i % ' + N(el.major) + ' == 0) {');
        L.push('        dc.setPenWidth(' + N(el.majorWidth) + ');');
        L.push('        dc.setColor(' + GW.mcColor(el.majorColor) + ', Graphics.COLOR_TRANSPARENT);');
        L.push('    ' + seg(N(el.majorLen), N(el.majorWidth)));
        L.push('    } else {');
        L.push('        dc.setPenWidth(' + N(el.width) + ');');
        L.push('        dc.setColor(' + GW.mcColor(el.color) + ', Graphics.COLOR_TRANSPARENT);');
        L.push('    ' + seg(N(el.len), N(el.width)));
        L.push('    }');
      } else {
        L.push('    dc.setPenWidth(' + N(el.width) + ');');
        L.push('    dc.setColor(' + GW.mcColor(el.color) + ', Graphics.COLOR_TRANSPARENT);');
        L.push(seg(N(el.len), N(el.width)));
      }
      L.push('}');
      L.push('dc.setPenWidth(1);');
      return L;
    }
  };

  // ================= ANALOG HANDS =================
  function handPoly(style, w, len, tail) {
    var h = w / 2;
    if (style === 'bar') return [[-h, -tail], [h, -tail], [h, len], [-h, len]];
    if (style === 'sword') return [[-h, -tail], [h, -tail], [h, len * 0.62], [0, len], [-h, len * 0.62]];
    return [[-h, -tail], [h, -tail], [Math.max(0.5, h / 3), len], [-Math.max(0.5, h / 3), len]]; // taper
  }
  // the "capsule" hand (Apple-style): a thin stem from the pivot, then a rounded outlined bar with a dark inside
  function capsulePts(w, y0, y1) {
    var r = w / 2, pts = [], d;
    for (d = 0; d <= 180; d += 30) pts.push([r * Math.cos(rad(d)), y0 + r - r * Math.sin(rad(d))]);
    for (d = 0; d <= 180; d += 30) pts.push([-r * Math.cos(rad(d)), y1 - r + r * Math.sin(rad(d))]);
    return pts;
  }
  function capsuleLayers(el, w, len, line) {
    var y0 = Math.round(len * (el.capGap == null ? 0.3 : el.capGap)), t = el.capT == null ? 2 : el.capT, st = el.capStem == null ? 3 : el.capStem, fill = el.capFill || '#000000';
    return [{ pts: [[-st / 2, -4], [st / 2, -4], [st / 2, y0 + w / 2], [-st / 2, y0 + w / 2]], c: line }, { pts: capsulePts(w, y0, len), c: line, outer: true },
      { pts: capsulePts(Math.max(2, w - 2 * t), y0 + t, len - t), c: fill }];
  }
  function rotPts(pts, cx, cy, ang) {
    var s = Math.sin(ang), c = Math.cos(ang);
    return pts.map(function (p) { return [cx + p[0] * c + p[1] * s, cy + p[0] * s - p[1] * c]; });
  }
  // the hour and minute hand shapes for the time in env: text can carry a thin outline that shows only where a hand lies under it
  // custom hand shapes: a list of filled layers per hand, drawn in order (the first is the outline used by the text halo). Points are in the hand's own
  // frame: x across (right = positive), y along the hand (outwards = positive), in pixels, from the pivot.
  function customLayers(el, k) { var a = el[k]; return Array.isArray(a) ? a.filter(function (l) { return l && Array.isArray(l.pts) && l.pts.length >= 3; }) : []; }
  GW.handPolys = function (design, env) {
    var h = (design.elements || []).filter(function (e) { return e.type === 'hands' && !e.hidden && e.only !== 'top'; })[0];
    if (!h) return [];
    var hA = ((env.h % 12) * 60 + env.m) * Math.PI / 360, mA = env.m * Math.PI / 30;
    if (h.style === 'custom') return [customLayers(h, 'hShape'), customLayers(h, 'mShape')].map(function (L, i) { return L.length ? rotPts(L[0].pts, h.cx, h.cy, i ? mA : hA) : []; }).filter(function (pl) { return pl.length; });
    if (h.style === 'capsule') return [rotPts(capsuleLayers(h, h.hW, h.hLen, h.hColor)[1].pts, h.cx, h.cy, hA), rotPts(capsuleLayers(h, h.mW, h.mLen, h.mColor)[1].pts, h.cx, h.cy, mA)];
    return [rotPts(handPoly(h.style, h.hW, h.hLen, h.hLen * 0.12), h.cx, h.cy, hA), rotPts(handPoly(h.style, h.mW, h.mLen, h.mLen * 0.1), h.cx, h.cy, mA)];
  };
  function haloOffsets(w) { var o = []; for (var dx = -w; dx <= w; dx++) for (var dy = -w; dy <= w; dy++) if ((dx || dy) && dx * dx + dy * dy <= w * w + 1) o.push([dx, dy]); return o; }
  GW.haloOffsets = haloOffsets;
  T.hands = {
    label: 'Analog hands', icon: '◔',
    defaults: function () {
      return { type: 'hands', name: 'Hands', cx: 140, cy: 140, style: 'taper', hLen: 70, hW: 10, hColor: '#ffffff', mLen: 108, mW: 8, mColor: '#ffffff',
        sShow: true, sLen: 122, sW: 2, sColor: '#ff5500', sTail: 26, hub: 6, hubColor: '#ff5500', oW: 0, oColor: '#000000' };
    },
    pos: [['cx', 'cy']],
    draw: function (ctx, el, env) {
      var hA = ((env.h % 12) * 60 + env.m) * Math.PI / 360, mA = env.m * Math.PI / 30, sA = env.sec * Math.PI / 30;
      function poly(pts, col) {
        ctx.fillStyle = col; ctx.beginPath();
        pts.forEach(function (p, i) { i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
        ctx.closePath(); ctx.fill();
      }
      var o = el.oW || 0, hm = el.only !== 'top', top = el.only !== 'hm', cust = el.style === 'custom', cap = el.style === 'capsule' || cust;   // 'hm': hour and minute hands only, 'top': second hand and cap only (so they can be layered apart)
      if (hm && cust) {
        customLayers(el, 'hShape').forEach(function (l) { poly(rotPts(l.pts, el.cx, el.cy, hA), q(l.c)); });
        customLayers(el, 'mShape').forEach(function (l) { poly(rotPts(l.pts, el.cx, el.cy, mA), q(l.c)); });
      } else if (hm && cap) {
        capsuleLayers(el, el.hW, el.hLen, el.hColor).forEach(function (l) { poly(rotPts(l.pts, el.cx, el.cy, hA), q(l.c)); });
        capsuleLayers(el, el.mW, el.mLen, el.mColor).forEach(function (l) { poly(rotPts(l.pts, el.cx, el.cy, mA), q(l.c)); });
      }
      if (hm && !cap && o > 0) poly(rotPts(handPoly(el.style, el.hW + 2 * o, el.hLen + o, el.hLen * 0.12 + o), el.cx, el.cy, hA), q(el.oColor));
      if (hm && !cap) poly(rotPts(handPoly(el.style, el.hW, el.hLen, el.hLen * 0.12), el.cx, el.cy, hA), q(el.hColor));
      if (hm && !cap && o > 0) poly(rotPts(handPoly(el.style, el.mW + 2 * o, el.mLen + o, el.mLen * 0.1 + o), el.cx, el.cy, mA), q(el.oColor));
      if (hm && !cap) poly(rotPts(handPoly(el.style, el.mW, el.mLen, el.mLen * 0.1), el.cx, el.cy, mA), q(el.mColor));
      if (top && el.sShow) {
        ctx.strokeStyle = q(el.sColor); ctx.lineWidth = el.sW; ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(el.cx - el.sTail * Math.sin(sA), el.cy + el.sTail * Math.cos(sA));
        ctx.lineTo(el.cx + el.sLen * Math.sin(sA), el.cy - el.sLen * Math.cos(sA)); ctx.stroke();
      }
      if (top && el.hub > 0) { if (o > 0) { ctx.fillStyle = q(el.oColor); ctx.beginPath(); ctx.arc(el.cx, el.cy, el.hub + o, 0, Math.PI * 2); ctx.fill(); } ctx.fillStyle = q(el.hubColor); ctx.beginPath(); ctx.arc(el.cx, el.cy, el.hub, 0, Math.PI * 2); ctx.fill(); }
    },
    box: function (el) { var r = Math.max(el.mLen, el.sShow ? el.sLen : 0, 12); return { x: el.cx - r, y: el.cy - r, w: r * 2, h: r * 2 }; },
    hit: function (el, x, y) {
      // only the hands themselves (and the hub) count, so clicks pass through to things underneath
      var env = GW.env(), hA = ((env.h % 12) * 60 + env.m) * Math.PI / 360, mA = env.m * Math.PI / 30, sA = env.sec * Math.PI / 30;
      function near(a, len, tail, w) {
        var dx = Math.sin(a), dy = -Math.cos(a), px = x - el.cx, py = y - el.cy;
        var t = px * dx + py * dy, d = Math.abs(-px * dy + py * dx); // along / perpendicular distance
        return t >= -tail - 3 && t <= len + 3 && d <= w / 2 + 5;
      }
      if (el.hub > 0 && Math.hypot(x - el.cx, y - el.cy) <= el.hub + 4) return true;
      return near(hA, el.hLen, el.hLen * 0.12, el.hW) || near(mA, el.mLen, el.mLen * 0.1, el.mW) || (el.sShow && near(sA, el.sLen, el.sTail, el.sW));
    },
    fields: function (el) {
      return [
        { k: 'style', t: 'seg', label: 'Hand style', opts: [['bar', 'Bar'], ['taper', 'Taper'], ['sword', 'Sword'], ['capsule', 'Capsule'], ['custom', 'Custom']] },
        el.style === 'custom' ? { k: 'hShape', t: 'json', label: 'Hour hand shape: layers [{"c":"#ffffff","pts":[[x,y],…]}] (x across, y along the hand, from the pivot)' } : null,
        el.style === 'custom' ? { k: 'mShape', t: 'json', label: 'Minute hand shape (same format; a later layer paints over an earlier one, e.g. a black slot)' } : null,
        el.style === 'capsule' ? { t: 'row', fields: [{ k: 'capGap', t: 'num', label: 'Stem part (0–1)', min: 0, max: 0.8, step: 0.05 }, { k: 'capT', t: 'num', label: 'Outline px', min: 1, max: 6 }, { k: 'capStem', t: 'num', label: 'Stem px', min: 1, max: 8 }] } : null,
        el.style === 'capsule' ? { k: 'capFill', t: 'color', label: 'Inside color' } : null,
        { k: 'only', t: 'seg', label: 'Draws', opts: [['', 'All'], ['hm', 'Hour + minute'], ['top', 'Second + cap']] },
        { t: 'h', label: 'Hour hand' },
        { k: 'hColor', t: 'color', label: 'Color' },
        { t: 'row', fields: [{ k: 'hLen', t: 'num', label: 'Length', min: 10, max: 140 }, { k: 'hW', t: 'num', label: 'Width', min: 2, max: 30 }] },
        { t: 'h', label: 'Minute hand' },
        { k: 'mColor', t: 'color', label: 'Color' },
        { t: 'row', fields: [{ k: 'mLen', t: 'num', label: 'Length', min: 10, max: 140 }, { k: 'mW', t: 'num', label: 'Width', min: 2, max: 30 }] },
        { t: 'h', label: 'Second hand (only while awake)' },
        { k: 'sShow', t: 'check', label: 'Show second hand' },
        el.sShow ? { k: 'sColor', t: 'color', label: 'Color' } : null,
        el.sShow ? { t: 'row', fields: [{ k: 'sLen', t: 'num', label: 'Length', min: 10, max: 140 }, { k: 'sTail', t: 'num', label: 'Tail', min: 0, max: 60 }, { k: 'sW', t: 'num', label: 'Width', min: 1, max: 8 }] } : null,
        { t: 'h', label: 'Outline (hour and minute hands)' },
        { k: 'oColor', t: 'color', label: 'Color' },
        { k: 'oW', t: 'num', label: 'Thickness (0 = none)', min: 0, max: 6 },
        { t: 'h', label: 'Centre cap' },
        { k: 'hubColor', t: 'color', label: 'Color' },
        { k: 'hub', t: 'num', label: 'Radius (0 = none)', min: 0, max: 20 },
        { t: 'h', label: 'Pivot' },
        { t: 'row', fields: [{ k: 'cx', t: 'num', label: 'X', min: 0, max: 280 }, { k: 'cy', t: 'num', label: 'Y', min: 0, max: 280 }] }
      ].filter(Boolean);
    },
    gen: function (el, cg) {
      cg.need('clk'); cg.helper('drawHand');
      var cx = N(el.cx), cy = N(el.cy), L = [];
      var hm = el.only !== 'top', top = el.only !== 'hm';
      if (hm) { L.push('var hA = ((_clk.hour % 12) * 60 + _clk.min) * Math.PI / 360.0;'); L.push('var mA = _clk.min * Math.PI / 30.0;'); }
      cg.member('    var _hpH = null;'); cg.member('    var _hpM = null;');
      var o = el.oW || 0;
      var cust = el.style === 'custom', cap = el.style === 'capsule' || cust;
      if (hm && cust) {
        [['hA', 'hShape', '_hpH'], ['mA', 'mShape', '_hpM']].forEach(function (hd) {
          customLayers(el, hd[1]).forEach(function (l, i) {
            L.push('dc.setColor(' + GW.mcColor(l.c) + ', Graphics.COLOR_TRANSPARENT);');
            L.push((i === 0 ? hd[2] + ' = ' : '') + 'drawHand(dc, ' + cx + ', ' + cy + ', ' + hd[0] + ', ' + ptsToMc(l.pts) + ');');
          });
        });
      } else if (hm && cap) {
        [['hA', el.hW, el.hLen, el.hColor, '_hpH'], ['mA', el.mW, el.mLen, el.mColor, '_hpM']].forEach(function (hd) {
          capsuleLayers(el, hd[1], hd[2], hd[3]).forEach(function (l) {
            L.push('dc.setColor(' + GW.mcColor(l.c) + ', Graphics.COLOR_TRANSPARENT);');
            L.push((l.outer ? hd[4] + ' = ' : '') + 'drawHand(dc, ' + cx + ', ' + cy + ', ' + hd[0] + ', ' + ptsToMc(l.pts) + ');');
          });
        });
      }
      if (hm && !cap && o > 0) {
        L.push('dc.setColor(' + GW.mcColor(el.oColor) + ', Graphics.COLOR_TRANSPARENT);');
        L.push('drawHand(dc, ' + cx + ', ' + cy + ', hA, ' + ptsToMc(handPoly(el.style, el.hW + 2 * o, el.hLen + o, el.hLen * 0.12 + o)) + ');');
      }
      if (hm && !cap) L.push('dc.setColor(' + GW.mcColor(el.hColor) + ', Graphics.COLOR_TRANSPARENT);');
      if (hm && !cap) L.push('_hpH = drawHand(dc, ' + cx + ', ' + cy + ', hA, ' + ptsToMc(handPoly(el.style, el.hW, el.hLen, el.hLen * 0.12)) + ');');
      if (hm && !cap && o > 0) {
        L.push('dc.setColor(' + GW.mcColor(el.oColor) + ', Graphics.COLOR_TRANSPARENT);');
        L.push('drawHand(dc, ' + cx + ', ' + cy + ', mA, ' + ptsToMc(handPoly(el.style, el.mW + 2 * o, el.mLen + o, el.mLen * 0.1 + o)) + ');');
      }
      if (hm && !cap) L.push('dc.setColor(' + GW.mcColor(el.mColor) + ', Graphics.COLOR_TRANSPARENT);');
      if (hm && !cap) L.push('_hpM = drawHand(dc, ' + cx + ', ' + cy + ', mA, ' + ptsToMc(handPoly(el.style, el.mW, el.mLen, el.mLen * 0.1)) + ');');
      if (top && el.sShow) {
        L.push('if (!_isSleeping) {');
        L.push('    var sA = _clk.sec * Math.PI / 30.0;');
        L.push('    dc.setColor(' + GW.mcColor(el.sColor) + ', Graphics.COLOR_TRANSPARENT);');
        L.push('    dc.setPenWidth(' + N(el.sW) + ');');
        L.push('    dc.drawLine(' + cx + ' - (' + N(el.sTail) + ' * Math.sin(sA)).toNumber(), ' + cy + ' + (' + N(el.sTail) + ' * Math.cos(sA)).toNumber(), ' +
          cx + ' + (' + N(el.sLen) + ' * Math.sin(sA)).toNumber(), ' + cy + ' - (' + N(el.sLen) + ' * Math.cos(sA)).toNumber());');
        L.push('    dc.setPenWidth(1);');
        L.push('}');
      }
      if (top && el.hub > 0) {
        if (o > 0) { L.push('dc.setColor(' + GW.mcColor(el.oColor) + ', Graphics.COLOR_TRANSPARENT);'); L.push('dc.fillCircle(' + cx + ', ' + cy + ', ' + N(el.hub + o) + ');'); }
        L.push('dc.setColor(' + GW.mcColor(el.hubColor) + ', Graphics.COLOR_TRANSPARENT);');
        L.push('dc.fillCircle(' + cx + ', ' + cy + ', ' + N(el.hub) + ');');
      }
      return L;
    }
  };


  // ================= HONEYCOMB GRID (lines only) =================
  // A honeycomb drawn as one set of lines: every edge once, running on past the screen edge. Cells up to ring `skip` count as one merged shape,
  // so no lines are drawn between them. Corners are worked out from one global lattice and rounded once, so neighbouring cells share exact corners.
  var HEXN = [[0, 1], [-1, 1], [-1, 0]];   // the neighbour across edge 0, 1 and 2 (the other three edges belong to the neighbours)
  function hexDist(q, r) { return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); }
  function hexCorner(el, q, r, k) {
    var a = rad(30 + 60 * k);
    return [Math.floor(el.cx + Math.sqrt(3) * el.r * (q + r / 2) + el.r * Math.cos(a) + 0.5001), Math.floor(el.cy + 1.5 * el.r * r + el.r * Math.sin(a) + 0.5001)];
  }
  T.hexgrid = {
    label: 'Honeycomb lines', icon: '⬡',
    defaults: function () { return { type: 'hexgrid', name: 'Honeycomb', cx: 140, cy: 140, r: 31, skip: 1, pen: 2, color: '#ffffff' }; },
    pos: [['cx', 'cy']],
    draw: function (ctx, el) {
      ctx.strokeStyle = q(el.color); ctx.lineWidth = el.pen; ctx.lineCap = 'round';
      for (var qq = -7; qq <= 7; qq++) for (var rr = -7; rr <= 7; rr++) {
        if (Math.abs(qq + rr) > 7) continue;
        var bx = el.cx + Math.sqrt(3) * el.r * (qq + rr / 2), by = el.cy + 1.5 * el.r * rr;
        if (bx < -el.r * 2 || bx > GW.SIZE + el.r * 2 || by < -el.r * 2 || by > GW.SIZE + el.r * 2) continue;
        var d = hexDist(qq, rr);
        for (var k = 0; k < 3; k++) {
          if (d <= el.skip && hexDist(qq + HEXN[k][0], rr + HEXN[k][1]) <= el.skip) continue;
          var a = hexCorner(el, qq, rr, k), b = hexCorner(el, qq, rr, (k + 1) % 6);
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        }
      }
    },
    box: function (el) { return { x: el.cx - 7 * el.r, y: el.cy - 7 * el.r, w: 14 * el.r, h: 14 * el.r }; },
    fields: function () {
      return [
        { k: 'color', t: 'color', label: 'Line color' },
        { t: 'row', fields: [{ k: 'r', t: 'num', label: 'Cell size', min: 8, max: 80 }, { k: 'pen', t: 'num', label: 'Line width', min: 1, max: 6 }] },
        { k: 'skip', t: 'num', label: 'Rings in the middle drawn as one shape', min: 0, max: 6 },
        { t: 'row', fields: [{ k: 'cx', t: 'num', label: 'Centre X', min: -50, max: 330 }, { k: 'cy', t: 'num', label: 'Centre Y', min: -50, max: 330 }] }
      ];
    },
    gen: function (el, cg) {
      var id = String(el.id).replace(/[^A-Za-z0-9]/g, ''), size = GW.SIZE, R = el.r, hw = Math.floor(el.pen / 2);
      var vx = [], vy = []; for (var k = 0; k < 6; k++) { vx.push((R * Math.cos(rad(30 + 60 * k))).toFixed(4)); vy.push((R * Math.sin(rad(30 + 60 * k))).toFixed(4)); }
      cg.member('    const HEX_' + id + '_X = [' + vx.join(', ') + '];'); cg.member('    const HEX_' + id + '_Y = [' + vy.join(', ') + '];');
      var L = ['dc.setColor(' + GW.mcColor(el.color) + ', Graphics.COLOR_TRANSPARENT);', 'dc.setPenWidth(' + N(el.pen) + ');',
        'for (var q = -7; q <= 7; q++) {', '    for (var r = -7; r <= 7; r++) {', '        var s = -q - r;', '        if (s.abs() > 7) { continue; }',
        '        var bx = ' + N(el.cx) + ' + (' + (Math.sqrt(3) * R).toFixed(4) + ' * (q + r / 2.0));',
        '        var by = ' + N(el.cy) + ' + (' + (1.5 * R).toFixed(4) + ' * r);',
        '        if (bx < -' + (2 * R) + ' || bx > ' + (size + 2 * R) + ' || by < -' + (2 * R) + ' || by > ' + (size + 2 * R) + ') { continue; }',
        '        var d = q.abs();', '        if (r.abs() > d) { d = r.abs(); }', '        if (s.abs() > d) { d = s.abs(); }',
        '        for (var k = 0; k < 3; k++) {',
        '            var nq = q + HEX_NQ[k];', '            var nr = r + HEX_NR[k];', '            var dn = nq.abs();', '            if (nr.abs() > dn) { dn = nr.abs(); }', '            if ((nq + nr).abs() > dn) { dn = (nq + nr).abs(); }',
        '            if (d <= ' + N(el.skip) + ' && dn <= ' + N(el.skip) + ') { continue; }',
        '            var k2 = (k + 1) % 6;',
        '            var x1 = (bx + HEX_' + id + '_X[k] + 0.5001).toNumber();', '            var y1 = (by + HEX_' + id + '_Y[k] + 0.5001).toNumber();',
        '            var x2 = (bx + HEX_' + id + '_X[k2] + 0.5001).toNumber();', '            var y2 = (by + HEX_' + id + '_Y[k2] + 0.5001).toNumber();',
        '            dc.drawLine(x1, y1, x2, y2);'];
      if (hw > 0) L.push('            dc.fillCircle(x1, y1, ' + hw + ');', '            dc.fillCircle(x2, y2, ' + hw + ');');   // round joins at the corners
      L.push('        }', '    }', '}', 'dc.setPenWidth(1);');
      cg.member('    const HEX_NQ = [0, -1, -1];'); cg.member('    const HEX_NR = [1, 1, 0];');
      return L;
    }
  };

  // ================= SHAPE =================
  // a pointy-top hexagon with whole-pixel corners (so the preview matches the watch exactly)
  function hexPts(x, y, r) { var o = []; for (var k = 0; k < 6; k++) { var a = rad(30 + 60 * k); o.push([Math.round(x) + Math.round(r * Math.cos(a)), Math.round(y) + Math.round(r * Math.sin(a))]); } return o; }
  // a triangle in a w x h box, the tip pointing up, down, left or right (whole pixels)
  function triPts(el) {
    var x = Math.round(el.x), y = Math.round(el.y), hw = Math.round(el.w / 2), hh = Math.round(el.h / 2), d = el.tdir || 'up';
    if (d === 'down') return [[x, y + hh], [x + hw, y - hh], [x - hw, y - hh]];
    if (d === 'left') return [[x - hw, y], [x + hw, y - hh], [x + hw, y + hh]];
    if (d === 'right') return [[x + hw, y], [x - hw, y - hh], [x - hw, y + hh]];
    return [[x, y - hh], [x + hw, y + hh], [x - hw, y + hh]];
  }
  T.shape = {
    label: 'Line / box / circle / hexagon / triangle', icon: '▭',
    defaults: function () {
      return { type: 'shape', name: 'Shape', kind: 'rect', x: 140, y: 140, x2: 200, y2: 140, w: 80, h: 40, r: 30, fill: true, pen: 2, rad: 0, color: '#ffffff' };
    },
    pos: function (el) { return el.kind === 'line' ? [['x', 'y'], ['x2', 'y2']] : [['x', 'y']]; },
    draw: function (ctx, el) {
      var col = q(el.color);
      ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = el.pen; ctx.lineCap = 'butt';
      if (el.kind === 'line') { var lo = (el.pen % 2) ? 0.5 : 0; ctx.beginPath(); ctx.moveTo(el.x + lo, el.y + lo); ctx.lineTo(el.x2 + lo, el.y2 + lo); ctx.stroke(); }   // a 1 px line sits on the pixel centre, as on the watch (otherwise a straight line smears over two rows and vanishes)
      else if (el.kind === 'circle') { ctx.beginPath(); ctx.arc(el.x, el.y, el.r, 0, Math.PI * 2); el.fill ? ctx.fill() : ctx.stroke(); }
      else if (el.kind === 'tri') { ctx.beginPath(); triPts(el).forEach(function (p, i) { i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.closePath(); el.fill ? ctx.fill() : ctx.stroke(); }
      else if (el.kind === 'hex') { ctx.beginPath(); hexPts(el.x, el.y, el.r).forEach(function (p, i) { i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.closePath(); el.fill ? ctx.fill() : ctx.stroke(); }
      else if (el.rot) {
        var c = GW.rectPts(el); ctx.beginPath(); c.forEach(function (p, i) { i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.closePath(); el.fill ? ctx.fill() : ctx.stroke();
      } else {
        var x = el.x - el.w / 2, y = el.y - el.h / 2;
        ctx.beginPath();
        if (el.rad > 0 && ctx.roundRect) ctx.roundRect(x, y, el.w, el.h, el.rad); else ctx.rect(x, y, el.w, el.h);
        el.fill ? ctx.fill() : ctx.stroke();
      }
    },
    box: function (el) {
      if (el.kind === 'line') return { x: Math.min(el.x, el.x2), y: Math.min(el.y, el.y2), w: Math.abs(el.x2 - el.x), h: Math.abs(el.y2 - el.y) };
      if (el.kind === 'circle' || el.kind === 'hex') return { x: el.x - el.r, y: el.y - el.r, w: el.r * 2, h: el.r * 2 };
      return { x: el.x - el.w / 2, y: el.y - el.h / 2, w: el.w, h: el.h };
    },
    hit: function (el, x, y) {
      if (el.kind === 'line') {
        var ax = el.x, ay = el.y, bx = el.x2, by = el.y2, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
        var t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1);
        return Math.hypot(x - (ax + t * dx), y - (ay + t * dy)) <= Math.max(5, el.pen / 2 + 3);
      }
      if (el.kind === 'circle' || el.kind === 'hex') {
        var d = Math.hypot(x - el.x, y - el.y);
        return el.fill ? d <= el.r + 2 : Math.abs(d - el.r) <= el.pen / 2 + 5;
      }
      var b = T.shape.box(el);
      if (el.fill) return x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2;
      var o = el.pen / 2 + 4;
      return x >= b.x - o && x <= b.x + b.w + o && y >= b.y - o && y <= b.y + b.h + o && !(x > b.x + o && x < b.x + b.w - o && y > b.y + o && y < b.y + b.h - o);
    },
    fields: function (el) {
      var f = [{ k: 'kind', t: 'seg', label: 'Shape', opts: [['rect', 'Box'], ['circle', 'Circle'], ['hex', 'Hexagon'], ['tri', 'Triangle'], ['line', 'Line']] }, { k: 'color', t: 'color', label: 'Color' }];
      if (el.kind !== 'line') f.push({ k: 'fill', t: 'check', label: 'Filled' });
      if (el.kind === 'line' || !el.fill) f.push({ k: 'pen', t: 'num', label: 'Line width', min: 1, max: 30 });
      if (el.kind === 'rect' || el.kind === 'tri') {
        f.push({ t: 'row', fields: [{ k: 'w', t: 'num', label: 'Width', min: 1, max: 400 }, { k: 'h', t: 'num', label: 'Height', min: 1, max: 400 }] });
        if (el.kind === 'tri') f.push({ k: 'tdir', t: 'seg', label: 'Tip points', opts: [['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right']] });
        else f.push({ k: 'rad', t: 'num', label: 'Corner radius', min: 0, max: 100 });
      }
      if (el.kind === 'circle' || el.kind === 'hex') f.push({ k: 'r', t: 'range', label: el.kind === 'hex' ? 'Size (centre to corner)' : 'Radius', min: 1, max: 200 });
      f.push({ t: 'h', label: el.kind === 'line' ? 'Start point' : 'Centre' });
      f.push({ t: 'row', fields: [{ k: 'x', t: 'num', label: 'X', min: -50, max: 330 }, { k: 'y', t: 'num', label: 'Y', min: -50, max: 330 }] });
      if (el.kind === 'line') {
        f.push({ t: 'h', label: 'End point' });
        f.push({ t: 'row', fields: [{ k: 'x2', t: 'num', label: 'X', min: -50, max: 330 }, { k: 'y2', t: 'num', label: 'Y', min: -50, max: 330 }] });
      }
      return f;
    },
    gen: function (el, cg) {
      var c = GW.mcColor(el.color), L = ['dc.setColor(' + c + ', Graphics.COLOR_TRANSPARENT);'];
      if (el.kind === 'line') {
        L.push('dc.setPenWidth(' + N(el.pen) + ');');
        L.push('dc.drawLine(' + N(el.x) + ', ' + N(el.y) + ', ' + N(el.x2) + ', ' + N(el.y2) + ');');
        L.push('dc.setPenWidth(1);');
      } else if (el.kind === 'circle') {
        if (el.fill) L.push('dc.fillCircle(' + N(el.x) + ', ' + N(el.y) + ', ' + N(el.r) + ');');
        else { L.push('dc.setPenWidth(' + N(el.pen) + ');'); L.push('dc.drawCircle(' + N(el.x) + ', ' + N(el.y) + ', ' + N(el.r) + ');'); L.push('dc.setPenWidth(1);'); }
      } else if (el.kind === 'tri') {
        var tp = triPts(el).map(function (p) { return '[' + p[0] + ', ' + p[1] + ']'; }).join(', ');
        if (el.fill) L.push('dc.fillPolygon([' + tp + ']);');
        else { L.push('dc.setPenWidth(' + N(el.pen) + ');'); L.push('var tp = [' + tp + '];'); L.push('for (var i = 0; i < 3; i++) { dc.drawLine(tp[i][0], tp[i][1], tp[(i + 1) % 3][0], tp[(i + 1) % 3][1]); }'); L.push('dc.setPenWidth(1);'); }
      } else if (el.kind === 'hex') {
        var hp = hexPts(el.x, el.y, el.r).map(function (p) { return '[' + p[0] + ', ' + p[1] + ']'; }).join(', ');
        if (el.fill) L.push('dc.fillPolygon([' + hp + ']);');
        else { L.push('dc.setPenWidth(' + N(el.pen) + ');'); L.push('var hp = [' + hp + '];'); L.push('for (var i = 0; i < 6; i++) { dc.drawLine(hp[i][0], hp[i][1], hp[(i + 1) % 6][0], hp[(i + 1) % 6][1]); }'); L.push('dc.setPenWidth(1);'); }
      } else if (el.rot) {
        var rp = GW.rectPts(el).map(function (p) { return '[' + N(p[0]) + ', ' + N(p[1]) + ']'; }).join(', ');
        if (el.fill) L.push('dc.fillPolygon([' + rp + ']);');
        else { L.push('dc.setPenWidth(' + N(el.pen) + ');'); L.push('var pp = [' + rp + '];'); L.push('for (var i = 0; i < 4; i++) { dc.drawLine(pp[i][0], pp[i][1], pp[(i + 1) % 4][0], pp[(i + 1) % 4][1]); }'); L.push('dc.setPenWidth(1);'); }
      } else {
        var x = N(el.x - el.w / 2), y = N(el.y - el.h / 2), w = N(el.w), h = N(el.h), rr = N(el.rad);
        if (el.fill) L.push(rr > 0 ? 'dc.fillRoundedRectangle(' + x + ', ' + y + ', ' + w + ', ' + h + ', ' + rr + ');' : 'dc.fillRectangle(' + x + ', ' + y + ', ' + w + ', ' + h + ');');
        else {
          L.push('dc.setPenWidth(' + N(el.pen) + ');');
          L.push(rr > 0 ? 'dc.drawRoundedRectangle(' + x + ', ' + y + ', ' + w + ', ' + h + ', ' + rr + ');' : 'dc.drawRectangle(' + x + ', ' + y + ', ' + w + ', ' + h + ');');
          L.push('dc.setPenWidth(1);');
        }
      }
      return L;
    }
  };

  // ================= IMAGE =================
  T.image = {
    label: 'Image (PNG)', icon: '▣',
    defaults: function () { return { type: 'image', name: 'Image', x: 140, y: 140, w: 60, h: 60, asset: null }; },
    pos: [['x', 'y']],
    draw: function (ctx, el) {
      var a = GW.assets[el.asset];
      if (a) { ctx.imageSmoothingEnabled = true; ctx.drawImage(a.img, el.x - el.w / 2, el.y - el.h / 2, el.w, el.h); }
      else { ctx.strokeStyle = '#888'; ctx.setLineDash([4, 3]); ctx.strokeRect(el.x - el.w / 2, el.y - el.h / 2, el.w, el.h); ctx.setLineDash([]); }
    },
    box: function (el) { return { x: el.x - el.w / 2, y: el.y - el.h / 2, w: el.w, h: el.h }; },
    fields: function (el) {
      return [
        { t: 'imagepick' },
        { t: 'row', fields: [{ k: 'w', t: 'num', label: 'Width', min: 1, max: 400 }, { k: 'h', t: 'num', label: 'Height', min: 1, max: 400 }] },
        { t: 'row', fields: [{ k: 'x', t: 'num', label: 'X (centre)', min: -50, max: 330 }, { k: 'y', t: 'num', label: 'Y (centre)', min: -50, max: 330 }] },
        { t: 'note', text: 'The image is resized to exactly this size when you export. Keep icons small: every pixel costs watch memory.' }
      ];
    },
    gen: function (el, cg) {
      if (!el.asset) return [];
      var v = cg.image(el.asset, N(el.w), N(el.h));
      return ['if (' + v + ' != null) {', '    dc.drawBitmap(' + N(el.x - el.w / 2) + ', ' + N(el.y - el.h / 2) + ', ' + v + ');', '}'];
    }
  };

  // ================= BAR CHART =================
  var BC = {
    steps: { label: 'Steps', kind: 0, today: function (e) { return e.sim.steps; }, scale: function (e) { return e.sim.stepGoal; } },
    calories: { label: 'Calories', kind: 1, today: function (e) { return e.sim.calories; }, scale: function (e) { return e.sim.calGoal; } },
    intMins: { label: 'Intensity minutes', kind: 2, today: function (e) { return Math.round(e.sim.intMins / 4); }, scale: function () { return 45; } },
    floors: { label: 'Floors', kind: 3, today: function (e) { return e.sim.floors; }, scale: function (e) { return e.sim.floorGoal; } }
  };
  var BC_PREV = [0.62, 0.95, 0.41, 1.1, 0.78, 0.33, 0.88];
  function bcValues(el, env) {
    var b = BC[el.source] || BC.steps, v = BC_PREV.map(function (f) { return Math.round(f * b.scale(env)); });
    v.push(el.source === 'intMins' && el.todayWeek ? env.sim.intMins : b.today(env)); return v;
  }
  // which of the 8 history values a bar chart shows: 8 bars = the last 7 days + today; 7 bars = the previous 7 days, or today + the previous 6
  function bcShape(el) {
    if (el.bars === 7) return el.span === 'today' ? { n: 7, off: 1, today: 6 } : { n: 7, off: 0, today: -1 };
    return { n: 8, off: 0, today: 7 };
  }
  T.barchart = {
    label: 'Bar chart (8 days)', icon: '▥',
    defaults: function () { return { type: 'barchart', name: 'Bar chart', x: 140, y: 200, w: 120, h: 34, source: 'steps', gap: 2, color: '#00aaff', todayColor: '#ffff00', unlit: null, bars: 8, span: 'prev', goal: false, goalColor: '#ff5555' }; },
    pos: [['x', 'y']],
    draw: function (ctx, el, env) {
      var sh = bcShape(el), all = bcValues(el, env), vals = all.slice(sh.off, sh.off + sh.n), n = sh.n;
      var goal = el.goal && el.source === 'steps' ? env.sim.stepGoal : 0, mx = Math.max(1, goal);
      vals.forEach(function (v) { mx = Math.max(mx, v); });
      var bw = Math.max(1, Math.floor((el.w - (n - 1) * el.gap) / n)), totalW = n * bw + (n - 1) * el.gap, left = Math.round(el.x - totalW / 2), bottom = el.y + el.h / 2;   // the bars are centred on X (from the true total width), as on the watch
      vals.forEach(function (v, i) {
        var bh = Math.floor(v / mx * el.h); if (bh < 1 && v > 0) bh = 1;
        if (el.unlit) { ctx.fillStyle = q(el.unlit); ctx.fillRect(left + i * (bw + el.gap), bottom - el.h, bw, el.h); }   // full-height track behind the bar
        ctx.fillStyle = q(i === sh.today ? el.todayColor : el.color);
        ctx.fillRect(left + i * (bw + el.gap), bottom - bh, bw, bh);
      });
      if (goal) { var gy = bottom - Math.floor(goal / mx * el.h); ctx.fillStyle = q(el.goalColor); ctx.fillRect(left, gy, totalW, 1); }
    },
    box: function (el) { return { x: el.x - el.w / 2, y: el.y - el.h / 2, w: el.w, h: el.h }; },
    fields: function (el) {
      return [
        { k: 'source', t: 'select', label: 'Chart of', opts: Object.keys(BC).map(function (k) { return [k, BC[k].label]; }) },
        { k: 'color', t: 'color', label: 'Bar color' },
        { k: 'todayColor', t: 'color', label: 'Today color' },
        { k: 'unlit', t: 'optcolor', label: 'Unlit color (empty track behind each bar)' },
        { k: 'bars', t: 'seg', label: 'Bars', opts: [[8, '8'], [7, '7']], num: true },
        el.bars === 7 ? { k: 'span', t: 'seg', label: 'The 7 bars are', opts: [['prev', 'Previous 7 days'], ['today', 'Today + previous 6']] } : null,
        el.source === 'intMins' ? { k: 'todayWeek', t: 'check', label: 'Last bar = this week\'s total (otherwise today\'s minutes)' } : null,
        el.source === 'steps' ? { k: 'goal', t: 'check', label: 'Show step-goal line' } : null,
        el.goal && el.source === 'steps' ? { k: 'goalColor', t: 'color', label: 'Goal line color' } : null,
        { t: 'row', fields: [{ k: 'w', t: 'num', label: 'Width', min: 16, max: 280 }, { k: 'h', t: 'num', label: 'Height', min: 6, max: 140 }, { k: 'gap', t: 'num', label: 'Gap', min: 0, max: 8 }] },
        { t: 'row', fields: [{ k: 'x', t: 'num', label: 'X (centre)', min: -50, max: 330 }, { k: 'y', t: 'num', label: 'Y (centre)', min: -50, max: 330 }] },
        { t: 'note', text: 'Sample data: the preview shows made-up values for the seven earlier days (and today from the Test data tab). On the watch the bars are your real history.' }
      ].filter(Boolean);
    },
    gen: function (el, cg) {
      cg.need('act'); cg.helper('histVals');
      var b = BC[el.source] || BC.steps, gap = N(el.gap), sh = bcShape(el), n = sh.n, bw = Math.max(1, Math.floor((el.w - (n - 1) * gap) / n));
      var totalW = n * bw + (n - 1) * gap, left = N(el.x - totalW / 2), bottom = N(el.y + el.h / 2), H = N(el.h);   // centred on X from the true total width, same as the preview
      var goal = el.goal && el.source === 'steps';
      var kind = (el.source === 'intMins' && el.todayWeek) ? 4 : b.kind;   // 4: the last bar shows this week's total instead of today's minutes
      var vi = sh.off ? 'v[i + ' + sh.off + ']' : 'v[i]';
      var L = ['var v = histVals(' + kind + ');', 'var mx = 1;'];
      if (goal) { cg.helper('stepGoalNow'); L.push('var g = stepGoalNow();', 'if (g > mx) { mx = g; }'); }
      L.push('for (var i = 0; i < ' + n + '; i++) { if (' + vi + ' > mx) { mx = ' + vi + '; } }');
      L.push('for (var i = 0; i < ' + n + '; i++) {');
      if (el.unlit) {
        L.push('    dc.setColor(' + GW.mcColor(el.unlit) + ', Graphics.COLOR_TRANSPARENT);');
        L.push('    dc.fillRectangle(' + left + ' + i * ' + (bw + gap) + ', ' + (bottom - H) + ', ' + bw + ', ' + H + ');');
      }
      L.push('    var bh = (' + vi + '.toFloat() / mx.toFloat() * ' + H + '.0).toNumber();');
      L.push('    if (bh < 1 && ' + vi + ' > 0) { bh = 1; }');
      L.push('    dc.setColor(' + (sh.today >= 0 ? '(i == ' + sh.today + ') ? ' + GW.mcColor(el.todayColor) + ' : ' + GW.mcColor(el.color) : GW.mcColor(el.color)) + ', Graphics.COLOR_TRANSPARENT);');
      L.push('    dc.fillRectangle(' + left + ' + i * ' + (bw + gap) + ', ' + bottom + ' - bh, ' + bw + ', bh);');
      L.push('}');
      if (goal) {
        L.push('dc.setColor(' + GW.mcColor(el.goalColor) + ', Graphics.COLOR_TRANSPARENT);');
        L.push('dc.fillRectangle(' + left + ', ' + bottom + ' - (g.toFloat() / mx.toFloat() * ' + H + '.0).toNumber(), ' + totalW + ', 1);');
      }
      return L;
    }
  };

  // ================= MOVE BAR =================
  var MB_RAMP = ['#0055aa', '#00aa55', '#aaaa00', '#ff5500', '#ff0000'];
  T.movebar = {
    label: 'Move bar', icon: '▰',
    defaults: function () { return { type: 'movebar', name: 'Move bar', x: 140, y: 236, w: 100, h: 8, gap: 3, ramp: true, color: '#ff5500', off: '#555555' }; },
    pos: [['x', 'y']],
    draw: function (ctx, el, env) {
      var lvl = env.sim.moveBar, sw = Math.max(1, Math.floor((el.w - 4 * el.gap) / 5)), left = el.x - el.w / 2, top = el.y - el.h / 2;
      for (var i = 0; i < 5; i++) {
        ctx.fillStyle = q(i < lvl ? (el.ramp ? MB_RAMP[i] : el.color) : el.off);
        ctx.fillRect(left + i * (sw + el.gap), top, sw, el.h);
      }
    },
    box: function (el) { return { x: el.x - el.w / 2, y: el.y - el.h / 2, w: el.w, h: el.h }; },
    fields: function (el) {
      return [
        { k: 'ramp', t: 'check', label: 'Garmin-style color ramp' },
        !el.ramp ? { k: 'color', t: 'color', label: 'Lit color' } : null,
        { k: 'off', t: 'color', label: 'Unlit color' },
        { t: 'row', fields: [{ k: 'w', t: 'num', label: 'Width', min: 20, max: 280 }, { k: 'h', t: 'num', label: 'Height', min: 2, max: 40 }, { k: 'gap', t: 'num', label: 'Gap', min: 0, max: 10 }] },
        { t: 'row', fields: [{ k: 'x', t: 'num', label: 'X (centre)', min: -50, max: 330 }, { k: 'y', t: 'num', label: 'Y (centre)', min: -50, max: 330 }] },
        { t: 'note', text: 'Sample data: the preview shows made-up values for the seven earlier days (and today from the Test data tab). On the watch the bars are your real history.' }
      ].filter(Boolean);
    },
    gen: function (el, cg) {
      cg.need('act'); cg.helper('moveNow');
      var sw = Math.max(1, Math.floor((el.w - 4 * el.gap) / 5)), left = N(el.x - el.w / 2), top = N(el.y - el.h / 2);
      var L = ['var lvl = moveNow();'];
      if (el.ramp) L.push('var cols = [' + MB_RAMP.map(GW.mcColor).join(', ') + '];');
      L.push('for (var i = 0; i < 5; i++) {');
      L.push('    dc.setColor((i < lvl) ? ' + (el.ramp ? 'cols[i]' : GW.mcColor(el.color)) + ' : ' + GW.mcColor(el.off) + ', Graphics.COLOR_TRANSPARENT);');
      L.push('    dc.fillRectangle(' + left + ' + i * ' + (sw + N(el.gap)) + ', ' + top + ', ' + sw + ', ' + N(el.h) + ');');
      L.push('}');
      return L;
    }
  };

  // ================= MOON PHASE =================
  var moonCanvas = null;
  function moonLines(r, p, flip) {
    var out = [], c = Math.cos(2 * Math.PI * p);
    for (var dy = -r; dy <= r; dy++) {
      var hw = Math.floor(Math.sqrt(r * r - dy * dy)), xt = Math.trunc(hw * c), x0, x1;
      if (p < 0.5) { x0 = xt; x1 = hw; } else { x0 = -hw; x1 = -xt; }
      if (flip) { var t = x0; x0 = -x1; x1 = -t; }
      if (x1 >= x0) out.push([dy, x0, x1]);
    }
    return out;
  }
  T.moon = {
    label: 'Moon phase', icon: '☾',
    defaults: function () { return { type: 'moon', name: 'Moon', x: 140, y: 140, r: 28, lit: '#ffffaa', dark: '#555555', rim: null, flip: false }; },
    pos: [['x', 'y']],
    draw: function (ctx, el, env) {
      var p = GW.moonPhase(env.now), r = Math.round(el.r), d = r * 2 + 1;
      ctx.fillStyle = q(el.dark); ctx.beginPath(); ctx.arc(el.x, el.y, r, 0, Math.PI * 2); ctx.fill();
      // lit part is 1px scanlines, exactly like on the watch: build it at 1:1 and blit it without smoothing (avoids seams when scaled)
      var oc = moonCanvas || (moonCanvas = document.createElement('canvas'));
      oc.width = oc.height = d; var ox = oc.getContext('2d');
      ox.fillStyle = q(el.lit);
      moonLines(r, p, el.flip).forEach(function (l) { ox.fillRect(r + l[1], r + l[0], l[2] - l[1] + 1, 1); });
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(oc, Math.round(el.x) - r, Math.round(el.y) - r);
      if (el.rim) { ctx.strokeStyle = q(el.rim); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(el.x, el.y, el.r, 0, Math.PI * 2); ctx.stroke(); }
    },
    box: function (el) { return { x: el.x - el.r, y: el.y - el.r, w: el.r * 2, h: el.r * 2 }; },
    hit: function (el, x, y) { return Math.hypot(x - el.x, y - el.y) <= el.r + 3; },
    fields: function (el) {
      return [
        { k: 'lit', t: 'color', label: 'Lit side' },
        { k: 'dark', t: 'color', label: 'Dark side' },
        { k: 'rim', t: 'optcolor', label: 'Outline' },
        { k: 'flip', t: 'check', label: 'Southern hemisphere (mirror)' },
        { k: 'r', t: 'range', label: 'Radius', min: 6, max: 120 },
        { t: 'row', fields: [{ k: 'x', t: 'num', label: 'X', min: -50, max: 330 }, { k: 'y', t: 'num', label: 'Y', min: -50, max: 330 }] },
        { t: 'note', text: 'Computed on the watch from the date: no data connection needed.' }
      ];
    },
    gen: function (el, cg) {
      cg.imp('Toybox.Time'); cg.helper('moonPhase');
      var R = N(el.r), cx = N(el.x), cy = N(el.y), L = [];
      L.push('var p = moonPhase();');
      L.push('var c = Math.cos(2.0 * Math.PI * p);');
      L.push('dc.setColor(' + GW.mcColor(el.dark) + ', Graphics.COLOR_TRANSPARENT);');
      L.push('dc.fillCircle(' + cx + ', ' + cy + ', ' + R + ');');
      L.push('dc.setColor(' + GW.mcColor(el.lit) + ', Graphics.COLOR_TRANSPARENT);');
      L.push('for (var dy = -' + R + '; dy <= ' + R + '; dy++) {');
      L.push('    var hw = Math.sqrt(' + (R * R) + ' - dy * dy).toNumber();');
      L.push('    var xt = (hw * c).toNumber();');
      L.push('    var x0 = (p < 0.5) ? xt : -hw;');
      L.push('    var x1 = (p < 0.5) ? hw : -xt;');
      if (el.flip) L.push('    var t = x0; x0 = -x1; x1 = -t;');
      L.push('    if (x1 >= x0) { dc.drawLine(' + cx + ' + x0, ' + cy + ' + dy, ' + cx + ' + x1, ' + cy + ' + dy); }');
      L.push('}');
      if (el.rim) {
        L.push('dc.setColor(' + GW.mcColor(el.rim) + ', Graphics.COLOR_TRANSPARENT);');
        L.push('dc.drawCircle(' + cx + ', ' + cy + ', ' + R + ');');
      }
      return L;
    }
  };

  // ================= BINARY CLOCK =================
  function binaryDots(el) {
    var cols = [[2, 1], [8, 4, 2, 1], [4, 2, 1], [8, 4, 2, 1], [4, 2, 1], [8, 4, 2, 1]], n = el.secs ? 6 : 4;
    var pitch = el.r * 2 + el.gap, gg = Math.round(pitch * 0.5), dots = [], xs = [];
    for (var c = 0; c < n; c++) xs.push(c * pitch + (c >= 2 ? gg : 0) + (c >= 4 ? gg : 0));
    var total = xs[n - 1], x0 = el.x - total / 2;
    for (c = 0; c < n; c++) cols[c].forEach(function (bit) {
      var row = Math.log2(bit);
      dots.push({ x: N(x0 + xs[c]), y: N(el.y + 1.5 * pitch - row * pitch), col: c, bit: bit });
    });
    return dots;
  }
  T.binary = {
    label: 'Binary clock', icon: '⁞',
    defaults: function () { return { type: 'binary', name: 'Binary clock', x: 140, y: 140, r: 9, gap: 6, on: '#00ff55', off: '#005500', secs: false, hmode: 'auto' }; },
    pos: [['x', 'y']],
    draw: function (ctx, el, env) {
      var use24 = el.hmode === 'h24' ? true : (el.hmode === 'h12' ? false : env.sim.is24), h = env.h;
      if (!use24) { h = h % 12; if (h === 0) h = 12; }
      var d = [Math.floor(h / 10), h % 10, Math.floor(env.m / 10), env.m % 10, Math.floor(env.sec / 10), env.sec % 10];
      binaryDots(el).forEach(function (p) {
        ctx.fillStyle = q((d[p.col] & p.bit) ? el.on : el.off);
        ctx.beginPath(); ctx.arc(p.x, p.y, el.r, 0, Math.PI * 2); ctx.fill();
      });
    },
    box: function (el) {
      var ds = binaryDots(el), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      ds.forEach(function (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
      return { x: x0 - el.r, y: y0 - el.r, w: x1 - x0 + el.r * 2, h: y1 - y0 + el.r * 2 };
    },
    fields: function () {
      return [
        { k: 'on', t: 'color', label: 'Lit dot' },
        { k: 'off', t: 'color', label: 'Unlit dot' },
        { k: 'hmode', t: 'seg', label: 'Clock', opts: [['auto', 'Watch'], ['h24', '24h'], ['h12', '12h']] },
        { k: 'secs', t: 'check', label: 'Show seconds (awake only)' },
        { t: 'row', fields: [{ k: 'r', t: 'num', label: 'Dot radius', min: 2, max: 20 }, { k: 'gap', t: 'num', label: 'Spacing', min: 1, max: 20 }] },
        { t: 'row', fields: [{ k: 'x', t: 'num', label: 'X (centre)', min: -50, max: 330 }, { k: 'y', t: 'num', label: 'Y (centre)', min: -50, max: 330 }] },
        { t: 'note', text: 'Columns read left to right: hour tens, hour ones, minute tens, minute ones. Dot values 8-4-2-1 from the top.' }
      ];
    },
    gen: function (el, cg) {
      cg.need('clk'); cg.helper('hourNum');
      var dots = binaryDots(el), L = [];
      var mode = { h24: 1, h12: 2 }[el.hmode] || 0;
      L.push('var _h = hourNum(' + mode + ');');
      var d = '[_h / 10, _h % 10, _clk.min / 10, _clk.min % 10' + (el.secs ? ', (_isSleeping ? 0 : _clk.sec / 10), (_isSleeping ? 0 : _clk.sec % 10)' : '') + ']';
      L.push('var d = ' + d + ';');
      L.push('var dots = [' + dots.map(function (p) { return '[' + p.x + ', ' + p.y + ', ' + p.col + ', ' + p.bit + ']'; }).join(', ') + '];');
      L.push('for (var i = 0; i < dots.size(); i++) {');
      L.push('    var q = dots[i];');
      L.push('    dc.setColor(((d[q[2]] & q[3]) != 0) ? ' + GW.mcColor(el.on) + ' : ' + GW.mcColor(el.off) + ', Graphics.COLOR_TRANSPARENT);');
      L.push('    dc.fillCircle(q[0], q[1], ' + N(el.r) + ');');
      L.push('}');
      return L;
    }
  };

  // ================= WEATHER ICON (vector, no bitmaps) =================
  // Primitives in a 40x40 box centred on 0,0. Shared by preview and Monkey C generation.
  function cloud(dx, dy, col) {
    return [{ t: 'c', x: dx - 9, y: dy + 3, r: 7, c: col }, { t: 'c', x: dx, y: dy - 3, r: 10, c: col }, { t: 'c', x: dx + 9, y: dy + 3, r: 7, c: col }, { t: 'r', x: dx - 9, y: dy + 3, w: 18, h: 7, c: col }];
  }
  function sunRays(cx, cy, r0, r1, col) {
    var out = [];
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4; out.push({ t: 'l', x: cx + r0 * Math.cos(a), y: cy + r0 * Math.sin(a), x2: cx + r1 * Math.cos(a), y2: cy + r1 * Math.sin(a), p: 2, c: col }); }
    return out;
  }
  var Y = '#ffff00', W = '#ffffff', GR = '#aaaaaa', DK = '#555555', BL = '#00aaff';
  var WX_PRIMS = [
    [{ t: 'c', x: 0, y: 0, r: 9, c: Y }].concat(sunRays(0, 0, 13, 18, Y)),                                   // 0 clear
    [{ t: 'c', x: -8, y: -8, r: 7, c: Y }].concat(sunRays(-8, -8, 10, 14, Y), cloud(3, 5, W)),               // 1 part cloudy
    cloud(-6, -6, GR).concat(cloud(3, 3, W)),                                                                // 2 cloudy
    cloud(0, -6, GR).concat([-8, 0, 8].map(function (x) { return { t: 'l', x: x, y: 8, x2: x - 3, y2: 16, p: 2, c: BL }; })), // 3 rain
    cloud(0, -6, GR).concat([[-8, 12], [0, 16], [8, 12]].map(function (p) { return { t: 'c', x: p[0], y: p[1], r: 2, c: W }; })), // 4 snow
    cloud(0, -7, DK).concat([{ t: 'p', pts: [[3, 4], [-5, 14], [0, 14], [-4, 22], [7, 10], [1, 10]], c: Y }]), // 5 storm
    [-9, -3, 3, 9].map(function (y, i) { return { t: 'l', x: -14 + (i % 2) * 3, y: y, x2: 14 - ((i + 1) % 2) * 3, y2: y, p: 3, c: GR }; }),     // 6 fog
    cloud(0, -6, GR).concat([{ t: 'l', x: -6, y: 8, x2: -9, y2: 15, p: 2, c: BL }, { t: 'l', x: 6, y: 8, x2: 3, y2: 15, p: 2, c: BL }, { t: 'c', x: 0, y: 14, r: 2, c: W }]), // 7 sleet
    cloud(0, 0, DK)                                                                                          // 8 unknown
  ];
  function wxPrims(group, el) {
    var k = el.size / 40, mono = el.mono;
    return WX_PRIMS[group].map(function (p) {
      var o = { t: p.t, c: mono || p.c, p: p.p };
      function sc(v) { return N(v * k); }
      if (p.t === 'c') { o.x = sc(p.x); o.y = sc(p.y); o.r = Math.max(1, sc(p.r)); }
      else if (p.t === 'r') { o.x = sc(p.x); o.y = sc(p.y); o.w = Math.max(1, sc(p.w)); o.h = Math.max(1, sc(p.h)); }
      else if (p.t === 'l') { o.x = sc(p.x); o.y = sc(p.y); o.x2 = sc(p.x2); o.y2 = sc(p.y2); o.p = Math.max(1, sc(p.p)); }
      else { o.pts = p.pts.map(function (q) { return [sc(q[0]), sc(q[1])]; }); }
      return o;
    });
  }
  T.wxicon = {
    label: 'Weather icon', icon: '☀',
    defaults: function () { return { type: 'wxicon', name: 'Weather icon', x: 140, y: 140, size: 44, mono: null }; },
    pos: [['x', 'y']],
    draw: function (ctx, el, env) {
      wxPrims(env.sim.wx, el).forEach(function (p) {
        var col = q(p.c); ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = 'butt';
        if (p.t === 'c') { ctx.beginPath(); ctx.arc(el.x + p.x, el.y + p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
        else if (p.t === 'r') ctx.fillRect(el.x + p.x, el.y + p.y, p.w, p.h);
        else if (p.t === 'l') { ctx.lineWidth = p.p; ctx.beginPath(); ctx.moveTo(el.x + p.x, el.y + p.y); ctx.lineTo(el.x + p.x2, el.y + p.y2); ctx.stroke(); }
        else { ctx.beginPath(); p.pts.forEach(function (pt, i) { i ? ctx.lineTo(el.x + pt[0], el.y + pt[1]) : ctx.moveTo(el.x + pt[0], el.y + pt[1]); }); ctx.closePath(); ctx.fill(); }
      });
    },
    box: function (el) { return { x: el.x - el.size / 2, y: el.y - el.size / 2, w: el.size, h: el.size }; },
    fields: function () {
      return [
        { k: 'size', t: 'range', label: 'Size', min: 16, max: 120 },
        { k: 'mono', t: 'optcolor', label: 'Single color (optional)' },
        { t: 'row', fields: [{ k: 'x', t: 'num', label: 'X (centre)', min: -50, max: 330 }, { k: 'y', t: 'num', label: 'Y (centre)', min: -50, max: 330 }] },
        { t: 'note', text: 'Drawn from shapes on the watch, so it costs no image memory. Change the preview weather in the Test data tab.' }
      ];
    },
    gen: function (el, cg) {
      cg.helper('wxGroup'); cg.imp('Toybox.Weather');
      var L = ['var g = wxGroup();'], cx = N(el.x), cy = N(el.y);
      for (var g = 0; g < WX_PRIMS.length; g++) {
        L.push((g ? '} else if' : 'if') + ' (g == ' + g + ') {');
        wxPrims(g, el).forEach(function (p) {
          L.push('    dc.setColor(' + GW.mcColor(p.c) + ', Graphics.COLOR_TRANSPARENT);');
          if (p.t === 'c') L.push('    dc.fillCircle(' + (cx + p.x) + ', ' + (cy + p.y) + ', ' + p.r + ');');
          else if (p.t === 'r') L.push('    dc.fillRectangle(' + (cx + p.x) + ', ' + (cy + p.y) + ', ' + p.w + ', ' + p.h + ');');
          else if (p.t === 'l') { L.push('    dc.setPenWidth(' + p.p + ');'); L.push('    dc.drawLine(' + (cx + p.x) + ', ' + (cy + p.y) + ', ' + (cx + p.x2) + ', ' + (cy + p.y2) + ');'); L.push('    dc.setPenWidth(1);'); }
          else {
            // a class constant, so nothing is allocated while drawing
            var pn = ('WXP_' + g + '_' + cx + '_' + cy + '_' + el.size).replace(/-/g, 'n');
            cg.member('    const ' + pn + ' = ' + ptsToMc(p.pts.map(function (q) { return [cx + q[0], cy + q[1]]; })) + ';');
            L.push('    dc.fillPolygon(' + pn + ');');
          }
        });
      }
      L.push('}');
      return L;
    }
  };

  // ================= WORLD MAP + "you are here" =================
  // The built-in world map is drawn from vector outlines at exactly the size it is shown (and exported) at, so it is sharp at any size.
  var mapCache = {};
  // Drawn at the watch's own pixel size. Edges are crisp (each pixel is either land or empty) unless `smooth` is on.
  GW.worldMapCanvas = function (w, h, n, s, color, smooth, dp, ds) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    dp = dp > 0 ? Math.round(dp) : 0; ds = Math.max(1, Math.min(dp || 1, Math.round(ds || 2)));
    var key = [w, h, n, s, color, smooth ? 1 : 0, dp, ds].join('|'); if (mapCache[key]) return mapCache[key];
    var S = 6, big = document.createElement('canvas'); big.width = w * S; big.height = h * S; var x = big.getContext('2d');
    x.fillStyle = '#000000';
    function X(lon) { return (lon + 180) / 360 * w * S; }
    function Y(lat) { return (n - lat) / (n - s) * h * S; }
    (GW.WORLD_LAND || []).forEach(function (r) {
      [-360, 0, 360].forEach(function (off) {
        x.beginPath();
        for (var i = 0; i < r.length; i += 2) { var px = X(r[i] / 10 + off), py = Y(r[i + 1] / 10); if (i) x.lineTo(px, py); else x.moveTo(px, py); }
        x.closePath(); x.fill();
      });
    });
    var c = document.createElement('canvas'); c.width = w; c.height = h; var cx = c.getContext('2d');
    cx.imageSmoothingQuality = 'high'; cx.drawImage(big, 0, 0, w, h);
    var im = cx.getImageData(0, 0, w, h), d = im.data, rgb = q(color), t = document.createElement('canvas').getContext('2d');
    t.fillStyle = rgb; t.fillRect(0, 0, 1, 1); var col = t.getImageData(0, 0, 1, 1).data;
    for (var i = 0; i < d.length; i += 4) {
      var a = d[i + 3]; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2];
      d[i + 3] = smooth ? a : (a > 90 ? 255 : 0);
    }
    cx.putImageData(im, 0, 0);
    if (dp) {   // a grid of square dots instead of solid land: a dot is lit when its cell is at least 40% land
      var out = document.createElement('canvas'); out.width = w; out.height = h; var ox = out.getContext('2d'); ox.fillStyle = rgb;
      for (var gy = 0; gy + dp <= h + dp - 1; gy += dp) for (var gx = 0; gx + dp <= w + dp - 1; gx += dp) {
        var cw = Math.min(dp, w - gx), chh = Math.min(dp, h - gy), tot = 0;
        for (var yy = 0; yy < chh; yy++) for (var xx = 0; xx < cw; xx++) tot += d[((gy + yy) * w + gx + xx) * 4 + 3];
        if (tot / (cw * chh * 255) >= 0.4) { var off = Math.floor((dp - ds) / 2); ox.fillRect(gx + off, gy + off, Math.min(ds, w - gx - off), Math.min(ds, h - gy - off)); }
      }
      c = out;
    }
    var keys = Object.keys(mapCache); if (keys.length > 12) delete mapCache[keys[0]];
    return (mapCache[key] = c);
  };
  function mapLat(el) { var n = el.latN == null ? 90 : el.latN, s = el.latS == null ? -90 : el.latS; return [n, s]; }
  function ownMap(el) { return el.asset && el.asset !== 'worldmap' && GW.assets[el.asset] ? GW.assets[el.asset] : null; }   // an image you chose replaces the built-in map
  T.worldmap = {
    label: 'World map + location', icon: '◍', grips: true,
    defaults: function () { return { type: 'worldmap', name: 'World map', x: 140, y: 248, w: 104, h: 40, asset: null, land: '#3a3a3a', marker: '#ff5500', msize: 2, ring: false, latN: 80, latS: -58 }; },
    pos: [['x', 'y']],
    draw: function (ctx, el, env) {
      var own = ownMap(el), L = mapLat(el), x0 = el.x - el.w / 2, y0 = el.y - el.h / 2;
      if (own) ctx.drawImage(own.img, x0, y0, el.w, el.h);
      else {
        if (el.crisp || el.dots) {   // hard pixel edges: shown at the watch's own pixel size
          var cv = GW.worldMapCanvas(el.w, el.h, L[0], L[1], el.land || '#3a3a3a', !!el.dots, el.dots ? el.dpitch || 3 : 0, el.dsize || 2);
          ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(cv, x0, y0, Math.round(el.w), Math.round(el.h)); ctx.restore();
        } else {          // smooth edges: drawn at the screen's resolution so the preview is as clean as it can be
          var tr = ctx.getTransform(), k = Math.sqrt(Math.abs(tr.a * tr.d)) || 1;
          ctx.drawImage(GW.worldMapCanvas(el.w * k, el.h * k, L[0], L[1], el.land || '#3a3a3a', true), x0, y0, el.w, el.h);
        }
      }
      var mx = x0 + (env.sim.lon + 180) / 360 * el.w, my = y0 + (L[0] - env.sim.lat) / (L[0] - L[1]) * el.h;
      ctx.fillStyle = q(el.marker); ctx.strokeStyle = q(el.marker); ctx.lineWidth = 2;
      if (el.mshape === 'tri' || el.mshape === 'triup') {   // a triangle whose tip is on the spot
        var hw = Math.round(el.msize * 1.5) + 1, ht = Math.round(el.msize * 3) + 2, dy = el.mshape === 'tri' ? -ht : ht;
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - hw, my + dy); ctx.lineTo(mx + hw, my + dy); ctx.closePath(); ctx.fill(); return;
      }
      ctx.beginPath(); ctx.arc(mx, my, el.msize, 0, Math.PI * 2); ctx.fill();
      if (el.ring !== false) { ctx.beginPath(); ctx.arc(mx, my, el.msize + 3, 0, Math.PI * 2); ctx.stroke(); }
    },
    box: function (el) { return { x: el.x - el.w / 2, y: el.y - el.h / 2, w: el.w, h: el.h }; },
    fields: function (el) {
      return [
        { t: 'note', text: 'Shows where you are on a flat world map. The location comes from your phone (the weather location) or a GPS fix, and is Istanbul until the watch has one. Drag a corner grip on the map to resize it (the proportions stay); the map is redrawn sharp at any size.' },
        { k: 'land', t: 'color', label: 'Land color' },
        { k: 'marker', t: 'color', label: 'Dot color' },
        { k: 'mshape', t: 'seg', label: 'Marker shape', opts: [['dot', 'Dot'], ['tri', 'Triangle ▼'], ['triup', 'Triangle ▲']] },
        { k: 'msize', t: 'num', label: 'Marker size', min: 1, max: 12 },
        { k: 'ring', t: 'check', label: 'Ring around the dot (dot shape only)' },
        { k: 'crisp', t: 'check', label: 'Hard pixel edges (no blending)' },
        { k: 'dots', t: 'check', label: 'Dotted map (land drawn as a grid of square dots)' },
        el.dots ? { t: 'row', fields: [{ k: 'dpitch', t: 'num', label: 'Dot spacing (px)', min: 2, max: 8 }, { k: 'dsize', t: 'num', label: 'Dot size (px)', min: 1, max: 6 }] } : { t: 'note', text: 'Tick “Dotted map” to draw the land as dots instead of a solid shape.' },
        { t: 'row', fields: [{ k: 'w', t: 'num', label: 'Width', min: 20, max: 280 }, { k: 'h', t: 'num', label: 'Height', min: 10, max: 280 }] },
        { t: 'row', fields: [{ k: 'x', t: 'num', label: 'X (centre)', min: -50, max: 330 }, { k: 'y', t: 'num', label: 'Y (centre)', min: -50, max: 330 }] },
        { t: 'row', fields: [{ k: 'latN', t: 'num', label: 'Map top latitude', min: 1, max: 90 }, { k: 'latS', t: 'num', label: 'Map bottom latitude', min: -90, max: -1 }] },
        { t: 'imagepick' }
      ];
    },
    gen: function (el, cg) {
      cg.helper('locNow');
      var L = [], x0 = N(el.x - el.w / 2), y0 = N(el.y - el.h / 2), m = N(el.msize), ml = mapLat(el), w = N(el.w), h = N(el.h), id = el.asset;
      if (!ownMap(el)) {   // the built-in map becomes an image of exactly the size it is drawn at
        id = 'worldmap_' + [w, h, ml[0], ml[1], el.land || '', el.crisp ? 'c' : '', el.dots ? 'd' + (el.dpitch || 3) + 'x' + (el.dsize || 2) : ''].join('_').replace(/[^0-9a-z_]/gi, '');
        if (!GW.assets[id]) GW.assets[id] = { img: GW.worldMapCanvas(w, h, ml[0], ml[1], el.land || '#3a3a3a', el.dots ? true : !el.crisp, el.dots ? el.dpitch || 3 : 0, el.dsize || 2), w: w, h: h, synthetic: true };
      }
      if (!ownMap(el) && el.dots) {
        // a dotted map is drawn square by square from a small bit table instead of from a picture, so its land color can follow a color setting
        var dpp = Math.max(1, Math.round(el.dpitch || 3)), dss = Math.max(1, Math.min(dpp, Math.round(el.dsize || 2))), doff = Math.floor((dpp - dss) / 2);
        var dcv = GW.worldMapCanvas(w, h, ml[0], ml[1], '#ffffff', true, dpp, dss), dpx = dcv.getContext('2d').getImageData(0, 0, w, h).data;
        var ncol = Math.ceil(w / dpp), nrow = Math.ceil(h / dpp), bpr = Math.ceil(ncol / 8), bits = [];
        for (var br = 0; br < nrow; br++) for (var bb = 0; bb < bpr; bb++) {
          var bv = 0;
          for (var bk = 0; bk < 8; bk++) {
            var cc = bb * 8 + bk, px = cc * dpp + doff, py = br * dpp + doff;
            if (cc < ncol && px < w && py < h && dpx[(py * w + px) * 4 + 3] > 0) bv |= 1 << bk;
          }
          bits.push(bv);
        }
        L.push('var wm = [' + bits.join(', ') + ']b;');
        L.push('dc.setColor(' + GW.mcColor(el.land || '#3a3a3a') + ', Graphics.COLOR_TRANSPARENT);');
        L.push('for (var wr = 0; wr < ' + nrow + '; wr++) {', '    for (var wc = 0; wc < ' + ncol + '; wc++) {',
          '        if (((wm[wr * ' + bpr + ' + (wc >> 3)] >> (wc & 7)) & 1) == 1) {',
          '            dc.fillRectangle(' + (x0 + doff) + ' + wc * ' + dpp + ', ' + (y0 + doff) + ' + wr * ' + dpp + ', ' + dss + ', ' + dss + ');',
          '        }', '    }', '}');
      } else {
      var bmv = cg.image(id, w, h);
      L.push('if (' + bmv + ' != null) {', '    dc.drawBitmap(' + x0 + ', ' + y0 + ', ' + bmv + ');', '}');
      }
      L.push('var loc = locNow();');
      L.push('if (loc != null) {');
      L.push('    var mx = ' + x0 + ' + ((loc[1] + 180.0) / 360.0 * ' + w + '.0).toNumber();');
      L.push('    var my = ' + y0 + ' + (((' + ml[0] + '.0 - loc[0]) / ' + (ml[0] - ml[1]) + '.0) * ' + h + '.0).toNumber();');
      L.push('    dc.setColor(' + GW.mcColor(el.marker) + ', Graphics.COLOR_TRANSPARENT);');
      if (el.mshape === 'tri' || el.mshape === 'triup') {
        var thw = Math.round(el.msize * 1.5) + 1, tht = Math.round(el.msize * 3) + 2, tdy = el.mshape === 'tri' ? -tht : tht;
        L.push('    dc.fillPolygon([[mx, my], [mx - ' + thw + ', my + (' + tdy + ')], [mx + ' + thw + ', my + (' + tdy + ')]]);', '}');
        return L;
      }
      L.push('    dc.fillCircle(mx, my, ' + m + ');');
      if (el.ring !== false) { L.push('    dc.setPenWidth(2);', '    dc.drawCircle(mx, my, ' + (m + 3) + ');', '    dc.setPenWidth(1);'); }
      L.push('}');
      return L;
    }
  };

  // rotated rectangle corners (clockwise rotation about the box centre)
  GW.rectPts = function (el) {
    var a = rad(el.rot || 0), c = Math.cos(a), s = Math.sin(a), hw = el.w / 2, hh = el.h / 2;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(function (p) { return [el.x + p[0] * c - p[1] * s, el.y + p[0] * s + p[1] * c]; });
  };

  // ================= SUN ICON (sunrise / sunset picture) =================
  // geometry in absolute design coordinates, shared by the preview and the generator
  // ================= SUN MARK ON THE DIAL =================
  // The next sunrise or sunset as a small sun at its place on a 12-hour dial: before sunset the setting sun, after it the rising sun.
  function sunNextMin(env) {
    var now = env.h * 60 + env.m, sim = env.sim;
    if (now < sim.sunrise) return { min: sim.sunrise, set: false };
    if (now < sim.sunset) return { min: sim.sunset, set: true };
    return { min: sim.sunrise, set: false };
  }
  T.sunmark = {
    label: 'Next sun event on dial', icon: '☀',
    defaults: function () { return { type: 'sunmark', name: 'Sun on dial', cx: 140, cy: 140, rr: 112, r: 6, color: '#ff5500', halo: '#ffffff' }; },
    pos: [['cx', 'cy']],
    sunEl: function (el, env) {
      var n = sunNextMin(env), a = n.min * Math.PI / 360;   // 12 hours = one turn
      return { n: n, x: el.cx + el.rr * Math.sin(a), y: el.cy - el.rr * Math.cos(a), a: a };
    },
    draw: function (ctx, el, env) {
      var u = T.sunmark.sunEl(el, env);
      var kind = u.n.set ? 'set' : 'rise';
      if (el.halo) GW.haloOffsets(1).forEach(function (d) { T.sunicon.draw(ctx, { x: u.x + d[0], y: u.y + d[1], r: el.r, kind: kind, color: el.halo, rot: 0 }); });   // a 1 px outline round the icon only
      T.sunicon.draw(ctx, { x: u.x, y: u.y, r: el.r, kind: kind, color: el.color, rot: 0 });
    },
    box: function (el) { return { x: el.cx - el.rr - el.r * 2, y: el.cy - el.rr - el.r * 2, w: (el.rr + el.r * 2) * 2, h: (el.rr + el.r * 2) * 2 }; },
    hit: function (el, x, y) { var u = T.sunmark.sunEl(el, GW.env()); return Math.hypot(x - u.x, y - u.y) <= el.r * 2.2; },
    fields: function () {
      return [
        { k: 'color', t: 'color', label: 'Sun color' },
        { k: 'halo', t: 'optcolor', label: 'Thin outline round the sun (dial color)' },
        { k: 'r', t: 'range', label: 'Size', min: 3, max: 16 },
        { k: 'rr', t: 'range', label: 'Distance from centre', min: 20, max: 140 },
        { t: 'row', fields: [{ k: 'cx', t: 'num', label: 'Centre X', min: 0, max: 280 }, { k: 'cy', t: 'num', label: 'Centre Y', min: 0, max: 280 }] }
      ];
    },
    gen: function (el, cg) {
      cg.helper('sunMark'); cg.need('wx');
      var L = ['var mk = sunMark();', 'if (mk != null) {', '    var a = mk[0] * Math.PI / 360.0;',
        '    var sx = ' + N(el.cx) + ' + (' + N(el.rr) + ' * Math.sin(a)).toNumber();', '    var sy = ' + N(el.cy) + ' - (' + N(el.rr) + ' * Math.cos(a)).toNumber();'];
      if (el.halo) { L.push('    dc.setColor(' + GW.mcColor(el.halo) + ', Graphics.COLOR_TRANSPARENT);'); GW.haloOffsets(1).forEach(function (d) { L.push('    drawSun(dc, sx + (' + d[0] + '), sy + (' + d[1] + '), ' + N(el.r) + ', mk[1]);'); }); }
      L.push('    dc.setColor(' + GW.mcColor(el.color) + ', Graphics.COLOR_TRANSPARENT);', '    drawSun(dc, sx, sy, ' + N(el.r) + ', mk[1]);', '}');
      cg.helper('drawSun');
      return L;
    }
  };

  function sunGeom(el) {
    var r = el.r, a = rad(el.rot || 0), c = Math.cos(a), s = Math.sin(a), rise = el.kind !== 'set';
    var hy = r * 0.7, cy = rise ? hy - r * 0.2 : hy + r * 0.45;   // horizon line / disc centre (local, y down)
    function P(x, y) { return [el.x + x * c - y * s, el.y + x * s + y * c]; }
    var disc = [];
    for (var d = 180; d <= 360; d += 15) {                         // upper half of the disc, cut at the horizon
      var px = r * Math.cos(rad(d)), py = cy + r * Math.sin(rad(d));
      if (py <= hy) disc.push(P(px, py));
    }
    var yEnd = Math.min(hy, cy), xe = Math.sqrt(Math.max(0, r * r - (yEnd - cy) * (yEnd - cy)));
    var rays = [], list = rise ? [-150, -120, -90, -60, -30] : [-135, -90, -45];
    list.forEach(function (deg) {
      var x1 = r * 1.35 * Math.cos(rad(deg)), y1 = cy + r * 1.35 * Math.sin(rad(deg)), x2 = r * 1.85 * Math.cos(rad(deg)), y2 = cy + r * 1.85 * Math.sin(rad(deg));
      if (y2 < hy - 2) rays.push([P(x1, y1), P(x2, y2)]);
    });
    void xe;
    return { disc: disc, rays: rays, horizon: [P(-r * 2, hy), P(r * 2, hy)] };
  }
  T.sunicon = {
    label: 'Sun icon', icon: '☀',
    defaults: function () { return { type: 'sunicon', name: 'Sun', x: 140, y: 140, r: 8, kind: 'rise', color: '#ff5500', rot: 0 }; },
    pos: [['x', 'y']],
    draw: function (ctx, el) {
      var g = sunGeom(el), col = q(el.color);
      ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = 'butt';
      ctx.beginPath(); g.disc.forEach(function (p, i) { i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.fill();
      ctx.lineWidth = Math.max(1.5, el.r / 4);
      g.rays.forEach(function (rr) { ctx.beginPath(); ctx.moveTo(rr[0][0], rr[0][1]); ctx.lineTo(rr[1][0], rr[1][1]); ctx.stroke(); });
      ctx.beginPath(); ctx.moveTo(g.horizon[0][0], g.horizon[0][1]); ctx.lineTo(g.horizon[1][0], g.horizon[1][1]); ctx.stroke();
    },
    box: function (el) { var r = el.r * 2; return { x: el.x - r, y: el.y - r, w: r * 2, h: r * 2 }; },
    fields: function () {
      return [
        { k: 'kind', t: 'seg', label: 'Sun', opts: [['rise', 'Rising'], ['set', 'Setting']] },
        { k: 'color', t: 'color', label: 'Color' },
        { k: 'r', t: 'range', label: 'Size', min: 3, max: 30 },
        { t: 'row', fields: [{ k: 'x', t: 'num', label: 'X', min: -50, max: 330 }, { k: 'y', t: 'num', label: 'Y', min: -50, max: 330 }] }
      ];
    },
    gen: function (el) {
      var g = sunGeom(el), pen = Math.max(2, Math.round(el.r / 4)), L = ['dc.setColor(' + GW.mcColor(el.color) + ', Graphics.COLOR_TRANSPARENT);'];
      function pt(p) { return N(p[0]) + ', ' + N(p[1]); }
      if (g.disc.length > 2) L.push('dc.fillPolygon([' + g.disc.map(function (p) { return '[' + pt(p) + ']'; }).join(', ') + ']);');
      L.push('dc.setPenWidth(' + pen + ');');
      g.rays.forEach(function (rr) { L.push('dc.drawLine(' + pt(rr[0]) + ', ' + pt(rr[1]) + ');'); });
      L.push('dc.drawLine(' + pt(g.horizon[0]) + ', ' + pt(g.horizon[1]) + ');');
      L.push('dc.setPenWidth(1);');
      return L;
    }
  };

  // ---------- generic helpers used by the UI ----------
  GW.posPairs = function (el) { var p = T[el.type].pos; return typeof p === 'function' ? p(el) : p; };
  GW.elBox = function (el, ctx) { return T[el.type].box(el, GW.env(), ctx); };
  GW.hitEl = function (el, x, y, ctx) {
    var t = T[el.type];
    if (t.hit) return t.hit(el, x, y);
    var b = t.box(el, GW.env(), ctx), m = 4;
    return x >= b.x - m && x <= b.x + b.w + m && y >= b.y - m && y <= b.y + b.h + m;
  };
  GW.newElement = function (type, over) {
    var def = T[type].defaults();
    if (GW.SIZE !== 280) GW.scaleElement(def, GW.SIZE / 280);   // the defaults are written for 280 px; fit them to the selected screen
    var el = Object.assign({ id: GW.uid('e'), hidden: false, locked: false }, def, over || {});
    return el;
  };
})(window.GW);
