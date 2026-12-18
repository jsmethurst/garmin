/* Data sources: each knows how to PREVIEW itself in the browser and how to READ the real value on the watch (Monkey C). */
(function (GW) {
  'use strict';
  var pad2 = GW.pad2;
  var DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  // ---------- environment (what the preview "sees") ----------
  GW.env = function () {
    var s = GW.sim, now = new Date(), h, m, sec;
    if (s.live) { h = now.getHours(); m = now.getMinutes(); sec = now.getSeconds(); }
    else { h = Math.floor(s.minutes / 60); m = s.minutes % 60; sec = s.seconds; }
    return { sim: s, h: h, m: m, sec: sec, y: now.getFullYear(), mo: now.getMonth() + 1, day: now.getDate(), dow: (s.dow != null && s.dow >= 0) ? s.dow : now.getDay(), now: now };
  };

  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function dayOfYear(y, mo, d) {
    var c = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    return c[mo - 1] + d + (mo > 2 && isLeap(y) ? 1 : 0);
  }
  GW.moonPhase = function (date) {
    var days = (date.getTime() / 1000 - 947182440) / 86400;
    var p = days / 29.530588853;
    return p - Math.floor(p);
  };
  function moonName(p) {
    if (p < 0.03 || p >= 0.97) return 'New moon';
    if (p < 0.22) return 'Waxing crescent';
    if (p < 0.28) return 'First quarter';
    if (p < 0.47) return 'Waxing gibbous';
    if (p < 0.53) return 'Full moon';
    if (p < 0.72) return 'Waning gibbous';
    if (p < 0.78) return 'Last quarter';
    return 'Waning crescent';
  }

  // ---------- time-of-day formatting ----------
  function hourStr(env, mode, lz) {
    var h = env.h;
    var use24 = mode === 'h24' ? true : (mode === 'h12' ? false : env.sim.is24);
    if (!use24) { h = h % 12; if (h === 0) h = 12; }
    return lz === false ? String(h) : pad2(h);
  }
  function minToStr(env, mins) {
    var h = Math.floor(mins / 60), m = mins % 60;
    if (!env.sim.is24) { h = h % 12; if (h === 0) h = 12; return h + ':' + pad2(m); }
    return pad2(h) + ':' + pad2(m);
  }

  // ---------- date tokens ----------
  GW.DATE_TOKEN_RE = /DDDD|ddd|DD|D|MMMM|MMM|MM|M|YYYY|YY/g;
  GW.dateParts = function (fmt) {
    var out = [], last = 0, m, re = new RegExp(GW.DATE_TOKEN_RE.source, 'g');
    while ((m = re.exec(fmt))) {
      if (m.index > last) out.push({ lit: fmt.slice(last, m.index) });
      out.push({ tok: m[0] });
      last = m.index + m[0].length;
    }
    if (last < fmt.length) out.push({ lit: fmt.slice(last) });
    return out;
  };
  GW.trLower = function (s) { return String(s).replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase(); };   // Turkish rules: İ → i, I → ı
  var TR_D3 = ['PAZ', 'PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT'];
  var TR_DAY = ['PAZAR', 'PAZARTESİ', 'SALI', 'ÇARŞAMBA', 'PERŞEMBE', 'CUMA', 'CUMARTESİ'];
  var TR_M3 = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA'];
  var TR_MON = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];
  // every character a date format can produce (so an exported font only needs those)
  GW.dateChars = function (fmt, tr) {
    var c = '';
    GW.dateParts(fmt).forEach(function (p) {
      if (p.lit != null) { c += p.lit; return; }
      switch (p.tok) {
        case 'DDDD': c += (tr ? TR_DAY : DOW).join(''); break;
        case 'ddd': c += (tr ? TR_D3 : DOW.map(function (d) { return d.slice(0, 3); })).join(''); break;
        case 'MMMM': c += (tr ? TR_MON : MON).join(''); break;
        case 'MMM': c += (tr ? TR_M3 : MON.map(function (d) { return d.slice(0, 3); })).join(''); break;
        default: c += '0123456789';
      }
    });
    return c;
  };
  function dateStr(env, fmt, tr) {
    return GW.dateParts(fmt).map(function (p) {
      if (p.lit != null) return p.lit;
      switch (p.tok) {
        case 'DDDD': return tr ? TR_DAY[env.dow] : DOW[env.dow];
        case 'ddd': return tr ? TR_D3[env.dow] : DOW[env.dow].slice(0, 3);
        case 'DD': return pad2(env.day);
        case 'D': return String(env.day);
        case 'MMMM': return tr ? TR_MON[env.mo - 1] : MON[env.mo - 1];
        case 'MMM': return tr ? TR_M3[env.mo - 1] : MON[env.mo - 1].slice(0, 3);
        case 'MM': return pad2(env.mo);
        case 'M': return String(env.mo);
        case 'YYYY': return String(env.y);
        case 'YY': return pad2(env.y % 100);
      }
    }).join('');
  }
  GW.DATE_PRESETS = [
    ['ddd DD MMM', 'Sat 06 Dec'], ['DDDD', 'Saturday'], ['ddd', 'Sat'], ['DD', '06'], ['MMM DD', 'Dec 06'],
    ['DD/MM', '06/12'], ['MM/DD', '12/06'], ['DD.MM.YYYY', '06.12.2025'], ['MMMM D', 'December 6']
  ];
  function trArr(a) { return '[' + a.map(function (x) { return '"' + x + '"'; }).join(', ') + ']'; }
  function mcLit(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }
  GW.mcLit = mcLit;

  // ---------- registry ----------
  // an option the wearer can change in the phone app (a time format, a unit) reaches the generated code as a variable: el._prm[key]
  GW.prm = function (el, key, lit) { return (el._prm && el._prm[key]) || lit; };
  var S = GW.sources = {};
  GW.sourceList = []; // ordered for menus
  function def(id, o) { o.id = id; S[id] = o; GW.sourceList.push(o); return o; }

  // --- Time ---
  def('time', {
    label: 'Time (HH:MM)', group: 'Time', kind: 'str', opts: ['hmode', 'lz', 'secs', 'sep'],
    str: function (el, env) {
      var sep = el.sep == null ? ':' : el.sep;
      return hourStr(env, el.hmode, el.lz) + sep + pad2(env.m) + (el.secs ? sep + pad2(env.sec) : '');
    },
    mcStr: function (el, cg) {
      cg.need('clk'); cg.helper('hourStr');
      var sep = mcLit(el.sep == null ? ':' : el.sep);
      return 'hourStr(' + GW.prm(el, 'hmode', ({ h24: 1, h12: 2 }[el.hmode] || 0)) + ', ' + GW.prm(el, 'lz', (el.lz === false ? 'false' : 'true')) + ') + ' + sep +
        ' + _clk.min.format("%02d")' + (el.secs ? ' + ' + sep + ' + _clk.sec.format("%02d")' : '');
    }
  });
  def('hour', {
    label: 'Hour', group: 'Time', kind: 'str', opts: ['hmode', 'lz'],
    str: function (el, env) { return hourStr(env, el.hmode, el.lz); },
    mcStr: function (el, cg) { cg.need('clk'); cg.helper('hourStr'); return 'hourStr(' + GW.prm(el, 'hmode', ({ h24: 1, h12: 2 }[el.hmode] || 0)) + ', ' + GW.prm(el, 'lz', (el.lz === false ? 'false' : 'true')) + ')'; }
  });
  def('minute', {
    label: 'Minute', group: 'Time', kind: 'num', range: [0, 60], opts: [],
    num: function (env) { return env.m + env.sec / 60; },
    str: function (el, env) { return pad2(env.m); },
    mcNum: function (el, cg) { cg.need('clk'); return '(_clk.min.toFloat() + _clk.sec.toFloat() / 60.0)'; },
    mcStr: function (el, cg) { cg.need('clk'); return '_clk.min.format("%02d")'; }
  });
  def('second', {
    label: 'Second', group: 'Time', kind: 'num', range: [0, 60], opts: [], live: true,
    num: function (env) { return env.sec; },
    str: function (el, env) { return pad2(env.sec); },
    mcNum: function (el, cg) { cg.need('clk'); return '_clk.sec'; },
    mcStr: function (el, cg) { cg.need('clk'); return '_clk.sec.format("%02d")'; }
  });
  def('ampm', {
    label: 'AM / PM', group: 'Time', kind: 'str', opts: ['ampm1'],
    str: function (el, env) { var s = env.h < 12 ? 'AM' : 'PM'; return el.ap1 ? s.charAt(0) : s; },
    mcStr: function (el, cg) { cg.need('clk'); return el.ap1 ? '((_clk.hour < 12) ? "A" : "P")' : '((_clk.hour < 12) ? "AM" : "PM")'; }
  });
  def('date', {
    label: 'Date', group: 'Time', kind: 'str', opts: ['datefmt', 'trnames'],
    str: function (el, env) { var s = dateStr(env, el.fmt || 'ddd DD MMM', el.tr); return el.lower ? GW.trLower(s) : s; },
    mcStr: function (el, cg) {
      var parts = GW.dateParts(el.fmt || 'ddd DD MMM'), out = [], lw = el.lower ? GW.trLower : function (x) { return x; }, sx = el.lower ? 'L' : '';
      var trArr = function (a) { return '[' + a.map(function (x) { return '"' + lw(x) + '"'; }).join(', ') + ']'; };   // lower case when the text asks for it: the watch cannot lower-case Turkish letters itself
      parts.forEach(function (p) {
        if (p.lit != null) { out.push(mcLit(p.lit)); return; }
        switch (p.tok) {
          case 'DDDD': if (el.tr) { cg.need('ds'); cg.member('    const TR_DAY' + sx + ' = ' + trArr(TR_DAY) + ';'); out.push('TR_DAY' + sx + '[_ds.day_of_week - 1]'); } else { cg.need('ds'); cg.member('    const EN_DAY' + sx + ' = ' + trArr(DOW) + ';'); out.push('EN_DAY' + sx + '[_ds.day_of_week - 1]'); } break;   // own list of full names: the watch's long format gives only "Fri" on some devices
          case 'ddd': if (el.tr) { cg.need('ds'); cg.member('    const TR_D3' + sx + ' = ' + trArr(TR_D3) + ';'); out.push('TR_D3' + sx + '[_ds.day_of_week - 1]'); } else { cg.need('dm'); out.push('_dm.day_of_week'); } break;
          case 'DD': cg.need('ds'); out.push('_ds.day.format("%02d")'); break;
          case 'D': cg.need('ds'); out.push('_ds.day.toString()'); break;
          case 'MMMM': if (el.tr) { cg.need('ds'); cg.member('    const TR_MON' + sx + ' = ' + trArr(TR_MON) + ';'); out.push('TR_MON' + sx + '[_ds.month - 1]'); } else { cg.need('ds'); cg.member('    const EN_MON' + sx + ' = ' + trArr(MON) + ';'); out.push('EN_MON' + sx + '[_ds.month - 1]'); } break;
          case 'MMM': if (el.tr) { cg.need('ds'); cg.member('    const TR_M3' + sx + ' = ' + trArr(TR_M3) + ';'); out.push('TR_M3' + sx + '[_ds.month - 1]'); } else { cg.need('dm'); out.push('_dm.month'); } break;
          case 'MM': cg.need('ds'); out.push('_ds.month.format("%02d")'); break;
          case 'M': cg.need('ds'); out.push('_ds.month.toString()'); break;
          case 'YYYY': cg.need('ds'); out.push('_ds.year.toString()'); break;
          case 'YY': cg.need('ds'); out.push('(_ds.year % 100).format("%02d")'); break;
        }
      });
      return out.length ? out.join(' + ') : '""';
    }
  });

  // --- numeric helper ---
  // fn = Monkey C helper name returning Number|null; goalFn = helper returning the goal
  function numeric(id, label, group, o) {
    o.label = label; o.group = group; o.kind = 'num';
    o.opts = o.opts || [];
    o.str = o.str || function (el, env) { var v = o.num(env); return v == null ? '--' : String(Math.round(v)); };
    o.mcNum = o.mcNum || function (el, cg) { cg.helper(o.fn); (o.needs || []).forEach(cg.need); return o.fn + '()'; };
    o.mcStr = o.mcStr || function (el, cg) { cg.helper('ns'); return 'ns(' + o.mcNum(el, cg) + ')'; };
    if (o.goalFn) o.mcGoal = function (el, cg) { cg.helper(o.goalFn); (o.needs || []).forEach(cg.need); return o.goalFn + '()'; };
    return def(id, o);
  }

  // --- Activity ---
  numeric('steps', 'Steps', 'Activity', { fn: 'stepsNow', goalFn: 'stepGoalNow', needs: ['act'], range: [0, 10000],
    num: function (e) { return e.sim.steps; }, goal: function (e) { return e.sim.stepGoal; } });
  def('stepGoal', {
    label: 'Steps goal', group: 'Activity', kind: 'str', opts: [],
    str: function (el, env) { return String(env.sim.stepGoal); },
    mcStr: function (el, cg) { cg.helper('stepGoalNow'); cg.need('act'); return 'stepGoalNow().toString()'; }
  });
  numeric('calories', 'Calories', 'Activity', { fn: 'calNow', needs: ['act'], range: [0, 2500],
    num: function (e) { return e.sim.calories; } });
  numeric('floors', 'Floors climbed', 'Activity', { fn: 'floorsNow', goalFn: 'floorGoalNow', needs: ['act'], range: [0, 10],
    num: function (e) { return e.sim.floors; }, goal: function (e) { return e.sim.floorGoal; } });
  numeric('intMins', 'Intensity minutes (week)', 'Activity', { fn: 'intNow', goalFn: 'intGoalNow', needs: ['act'], range: [0, 150],
    num: function (e) { return e.sim.intMins; }, goal: function (e) { return e.sim.intGoal; } });
  numeric('intDay', 'Intensity minutes (today)', 'Activity', { fn: 'intDayNow', needs: ['act'], range: [0, 60],
    num: function (e) { return e.sim.intDay; } });
  numeric('distance', 'Distance today', 'Activity', {
    fn: 'distNow', needs: ['act'], range: [0, 10], opts: ['unit_dist'],
    num: function (e) { return e.sim.metric ? e.sim.distance : e.sim.distance * 0.621371; },
    str: function (el, env) {
      var m = el.unit === 'mi' ? false : (el.unit === 'km' ? true : env.sim.metric);
      return (m ? env.sim.distance : env.sim.distance * 0.621371).toFixed(1);
    },
    mcNum: function (el, cg) { cg.need('act'); cg.helper('distNow'); return 'distNow(' + GW.prm(el, 'unit', ({ km: 1, mi: 2 }[el.unit] || 0)) + ')'; },
    mcStr: function (el, cg) { cg.need('act'); cg.helper('distNow'); return 'distNow(' + GW.prm(el, 'unit', ({ km: 1, mi: 2 }[el.unit] || 0)) + ').format("%.1f")'; }
  });
  // elapsedDistance only has a value during a recorded activity, so this reads "--" the rest of the time (unlike "Distance today")
  def('workoutDist', {
    label: 'Distance (current workout)', group: 'Activity', kind: 'str', opts: ['unit_dist'], imports: ['Toybox.Activity'],
    str: function (el, env) {
      var m = el.unit === 'mi' ? false : (el.unit === 'km' ? true : env.sim.metric);
      return (m ? env.sim.runKm : env.sim.runKm * 0.621371).toFixed(2);
    },
    mcStr: function (el, cg) { cg.helper('workoutDist'); return 'workoutDist(' + GW.prm(el, 'unit', ({ km: 1, mi: 2 }[el.unit] || 0)) + ')'; }
  });
  numeric('moveBar', 'Move bar level (0-5)', 'Activity', { fn: 'moveNow', needs: ['act'], range: [0, 5],
    num: function (e) { return e.sim.moveBar; } });

  // --- Body ---
  numeric('hr', 'Heart rate', 'Body', { fn: 'hrNow', range: [50, 180], perms: ['SensorHistory'], imports: ['Toybox.SensorHistory', 'Toybox.Activity'],
    num: function (e) { return e.sim.hr; } });
  numeric('bodyBat', 'Body Battery', 'Body', { fn: 'bodyBatNow', range: [0, 100], perms: ['SensorHistory'], imports: ['Toybox.SensorHistory'],
    num: function (e) { return e.sim.bodyBat; } });
  numeric('stress', 'Stress', 'Body', { fn: 'stressNow', range: [0, 100], perms: ['SensorHistory'], imports: ['Toybox.SensorHistory'],
    num: function (e) { return e.sim.stress; } });
  numeric('spo2', 'Pulse Ox (SpO2 %)', 'Body', { fn: 'spo2Now', range: [85, 100], perms: ['SensorHistory'], imports: ['Toybox.SensorHistory'],
    num: function (e) { return e.sim.spo2; } });
  numeric('resp', 'Respiration', 'Body', { fn: 'respNow', range: [6, 30], perms: ['SensorHistory'], imports: ['Toybox.SensorHistory'],
    num: function (e) { return e.sim.resp; } });

  // --- Device ---
  numeric('memFree', 'Watch memory free (KB, for testing)', 'Device', { fn: 'memFreeNow', needs: ['sys'], range: [0, 128], num: function () { return 61; } });
  numeric('memUsed', 'Watch memory used (KB, for testing)', 'Device', { fn: 'memUsedNow', needs: ['sys'], range: [0, 128], num: function () { return 63; } });
  numeric('battery', 'Battery %', 'Device', { fn: 'batteryNow', needs: ['sys'], range: [0, 100],
    num: function (e) { return e.sim.battery; } });
  numeric('batteryDays', 'Battery (days left)', 'Device', {
    fn: 'batteryDaysNow', needs: ['sys'], range: [0, 14],
    num: function (e) { return e.sim.batteryDays; },
    str: function (el, env) { return env.sim.batteryDays.toFixed(1); },
    mcStr: function (el, cg) { cg.need('sys'); cg.helper('batteryDaysNow'); return 'batteryDaysNow().format("%.1f")'; }
  });
  numeric('notif', 'Notifications', 'Device', { fn: 'notifNow', range: [0, 10],
    num: function (e) { return e.sim.notif; } });

  // --- Environment ---
  numeric('temp', 'Temperature', 'Environment', {
    fn: 'tempNow', needs: ['wx'], range: [-10, 40], opts: ['unit_temp'], imports: ['Toybox.Weather'],
    num: function (e) { return e.sim.metric ? e.sim.temp : e.sim.temp * 9 / 5 + 32; },
    str: function (el, env) {
      var c = el.unit === 'F' ? false : (el.unit === 'C' ? true : env.sim.metric);
      return String(Math.round(c ? env.sim.temp : env.sim.temp * 9 / 5 + 32));
    },
    mcNum: function (el, cg) { cg.need('wx'); cg.helper('tempNow'); return 'tempNow(' + GW.prm(el, 'unit', ({ C: 1, F: 2 }[el.unit] || 0)) + ')'; },
    mcStr: function (el, cg) { cg.helper('ns'); cg.need('wx'); cg.helper('tempNow'); return 'ns(tempNow(' + GW.prm(el, 'unit', ({ C: 1, F: 2 }[el.unit] || 0)) + '))'; }
  });
  [['tempLow', 'Temperature, today’s low', 'tempLowNow', 'tempLow'], ['tempHigh', 'Temperature, today’s high', 'tempHighNow', 'tempHigh']].forEach(function (d) {
    numeric(d[0], d[1], 'Environment', {
      fn: d[2], needs: ['wx'], range: [-10, 40], opts: ['unit_temp'], imports: ['Toybox.Weather'],
      num: function (e) { var v = e.sim[d[3]]; return e.sim.metric ? v : v * 9 / 5 + 32; },
      str: function (el, env) { var v = env.sim[d[3]], c = el.unit === 'F' ? false : (el.unit === 'C' ? true : env.sim.metric); return String(Math.round(c ? v : v * 9 / 5 + 32)); },
      mcNum: function (el, cg) { cg.need('wx'); cg.helper(d[2]); return d[2] + '(' + GW.prm(el, 'unit', ({ C: 1, F: 2 }[el.unit] || 0)) + ')'; },
      mcStr: function (el, cg) { cg.helper('ns'); cg.need('wx'); cg.helper(d[2]); return 'ns(' + d[2] + '(' + GW.prm(el, 'unit', ({ C: 1, F: 2 }[el.unit] || 0)) + '))'; }
    });
  });
  GW.WX_NAMES = ['Clear', 'Part cloudy', 'Cloudy', 'Rain', 'Snow', 'Storm', 'Fog', 'Sleet', '--'];
  def('weatherDesc', {
    label: 'Weather conditions', group: 'Environment', kind: 'str', opts: ['trnames'], imports: ['Toybox.Weather'],
    str: function (el, env) { return el.tr ? GW.WX_NAMES_TR[env.sim.wx] : GW.WX_NAMES[env.sim.wx]; },
    mcStr: function (el, cg) { cg.need('wx'); cg.helper(el.tr ? 'wxNameTr' : 'wxName'); return el.tr ? 'wxNameTr()' : 'wxName()'; }
  });
  GW.WX_NAMES_TR = ['AÇIK', 'PARÇALI BULUTLU', 'BULUTLU', 'YAĞMURLU', 'KARLI', 'FIRTINALI', 'SİSLİ', 'KARLI YAĞMUR', '--'];
  var WIND_ARROWS = 'abcdefgh';
  def('wxLine', {
    label: 'Weather line: temperature, wind (arrow + km/h), condition', group: 'Environment', kind: 'str', opts: ['trnames'], imports: ['Toybox.Weather', 'Toybox.Math'],
    str: function (el, env) {
      var CT = ['AÇIK', 'PARÇALI', 'BULUTLU', 'YAĞMUR', 'KAR', 'FIRTINA', 'SİS', 'KARLI YAĞ', '--'], CE = ['CLEAR', 'CLOUDY', 'CLOUDY', 'RAIN', 'SNOW', 'STORM', 'FOG', 'WINTRY', '--'];
      var a = WIND_ARROWS.charAt(Math.round((env.sim.windDeg + 180) / 45) % 8), parts = [Math.round(env.sim.temp) + 'C', a + Math.round(env.sim.windMps * 3.6), (el.tr ? CT : CE)[env.sim.wx]];
      return parts.join(', ');
    },
    mcStr: function (el, cg) { cg.need('wx'); cg.helper('wxLine'); return 'wxLine(' + (el.tr ? 'true' : 'false') + ')'; }
  });
  def('runKmWeek', {
    label: 'Running distance this week (km or miles)', group: 'Activity', kind: 'str', opts: ['unit_dist'], imports: ['Toybox.UserProfile', 'Toybox.Activity', 'Toybox.Time', 'Toybox.Complications', 'Toybox.System'], perms: ['UserProfile', 'ComplicationSubscriber'],
    str: function (el, env) { var m = el.unit === 'mi' ? false : (el.unit === 'km' ? true : env.sim.metric); return (m ? env.sim.runWeekKm : env.sim.runWeekKm * 0.621371).toFixed(1); },
    mcStr: function (el, cg) { cg.helper('runKmWeek'); return 'runKmWeek(' + GW.prm(el, 'unit', ({ km: 1, mi: 2 }[el.unit] || 0)) + ').format("%.1f")'; }
  });
  def('runKm7', {
    label: 'Running distance, last 7 days (km or miles)', group: 'Activity', kind: 'str', opts: ['unit_dist'], imports: ['Toybox.UserProfile', 'Toybox.Activity', 'Toybox.Time', 'Toybox.System'], perms: ['UserProfile'],
    str: function (el, env) { var m = el.unit === 'mi' ? false : (el.unit === 'km' ? true : env.sim.metric); return (m ? env.sim.runWeekKm : env.sim.runWeekKm * 0.621371).toFixed(1); },
    mcStr: function (el, cg) { cg.helper('runKm7'); return 'runKm7(' + GW.prm(el, 'unit', ({ km: 1, mi: 2 }[el.unit] || 0)) + ').format("%.1f")'; }
  });
  numeric('altitude', 'Altitude', 'Environment', {
    fn: 'altNow', range: [0, 3000], opts: ['unit_alt'], imports: ['Toybox.Activity'],
    num: function (e) { return e.sim.metric ? e.sim.altitude : e.sim.altitude * 3.28084; },
    str: function (el, env) {
      var m = el.unit === 'ft' ? false : (el.unit === 'm' ? true : env.sim.metric);
      return String(Math.round(m ? env.sim.altitude : env.sim.altitude * 3.28084));
    },
    mcNum: function (el, cg) { cg.helper('altNow'); return 'altNow(' + GW.prm(el, 'unit', ({ m: 1, ft: 2 }[el.unit] || 0)) + ')'; },
    mcStr: function (el, cg) { cg.helper('ns'); cg.helper('altNow'); return 'ns(altNow(' + GW.prm(el, 'unit', ({ m: 1, ft: 2 }[el.unit] || 0)) + '))'; }
  });
  def('sunrise', {
    label: 'Sunrise', group: 'Environment', kind: 'str', opts: [], imports: ['Toybox.Weather', 'Toybox.Time', 'Toybox.Time.Gregorian'],
    str: function (el, env) { return minToStr(env, env.sim.sunrise); },
    mcStr: function (el, cg) { cg.need('wx'); cg.helper('sunStr'); return 'sunStr(1)'; }
  });
  def('sunset', {
    label: 'Sunset', group: 'Environment', kind: 'str', opts: [], imports: ['Toybox.Weather', 'Toybox.Time', 'Toybox.Time.Gregorian'],
    str: function (el, env) { return minToStr(env, env.sim.sunset); },
    mcStr: function (el, cg) { cg.need('wx'); cg.helper('sunStr'); return 'sunStr(2)'; }
  });
  def('sunNext', {
    label: 'Next sunrise / sunset', group: 'Environment', kind: 'str', opts: [], imports: ['Toybox.Weather', 'Toybox.Time', 'Toybox.Time.Gregorian'],
    str: function (el, env) {
      var now = env.h * 60 + env.m;
      return minToStr(env, now < env.sim.sunrise ? env.sim.sunrise : (now < env.sim.sunset ? env.sim.sunset : env.sim.sunrise));
    },
    mcStr: function (el, cg) { cg.need('wx'); cg.helper('sunStr'); return 'sunStr(0)'; }
  });

  // Minutes until the next sunrise / sunset (0 to 720 = 12 hours; anything further reads full): a gauge source, full while it is far off, empty when it is about to happen
  function minsUntil(env, at) { var d = at - (env.h * 60 + env.m); return d <= 0 ? d + 1440 : d; }
  [['sunriseIn', 'Time until sunrise', 'sunrise', 1], ['sunsetIn', 'Time until sunset', 'sunset', 2]].forEach(function (r) {
    numeric(r[0], r[1] + ' (minutes; for gauges: full = far off, empty = about to happen)', 'Environment', {
      fn: 'sunIn', range: [0, 720], imports: ['Toybox.Weather', 'Toybox.Time', 'Toybox.Time.Gregorian'],
      num: function (e) { return minsUntil(e, e.sim[r[2]]); },
      mcNum: function (el, cg) { cg.need('wx'); cg.helper('sunIn'); return 'sunIn(' + r[3] + ')'; }
    });
  });

  // --- New York time (follows daylight saving, so it reads EDT or EST) ---
  function nyParts(now) {
    var f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' });
    var p = {}; f.formatToParts(now).forEach(function (x) { p[x.type] = x.value; });
    return { t: p.hour + ':' + p.minute, zone: /EDT|EST/.test(p.timeZoneName) ? p.timeZoneName : 'EST' };
  }
  def('nyTime', {
    label: 'New York time (24h)', group: 'Environment', kind: 'str', opts: [], imports: ['Toybox.Time', 'Toybox.Time.Gregorian'],
    str: function (el, env) { return nyParts(env.now).t; },
    mcStr: function (el, cg) { cg.helper('nyStr'); return 'nyStr(0)'; }
  });
  def('utcTime', {
    label: 'UTC time (24h)', group: 'Environment', kind: 'str', opts: [], imports: ['Toybox.Time', 'Toybox.Time.Gregorian'],
    str: function (el, env) { var d = env.now; return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2); },
    mcStr: function (el, cg) { cg.helper('utcStr'); return 'utcStr()'; }
  });
  def('nyZoneTime', {
    label: 'New York zone and time ("EST 07:58")', group: 'Environment', kind: 'str', opts: [], imports: ['Toybox.Time', 'Toybox.Time.Gregorian'],
    str: function (el, env) { var n = nyParts(env.now); return n.zone + ' ' + n.t; },
    mcStr: function (el, cg) { cg.helper('nyStr'); return '(nyStr(1) + " " + nyStr(0))'; }
  });
  def('nyZone', {
    label: 'New York zone (EDT / EST)', group: 'Environment', kind: 'str', opts: [], imports: ['Toybox.Time', 'Toybox.Time.Gregorian'],
    str: function (el, env) { return nyParts(env.now).zone; },
    mcStr: function (el, cg) { cg.helper('nyStr'); return 'nyStr(1)'; }
  });

  def('sunNextName', {
    label: 'Name of the next sun event (sunrise / sunset)', group: 'Environment', kind: 'str', opts: ['trnames'], imports: ['Toybox.Weather', 'Toybox.Time', 'Toybox.Time.Gregorian'],
    str: function (el, env) {
      var now = env.h * 60 + env.m, set = now >= env.sim.sunrise && now < env.sim.sunset;
      return set ? (el.tr ? 'batış' : 'sunset') : (el.tr ? 'doğuş' : 'sunrise');
    },
    mcStr: function (el, cg) {
      cg.need('wx'); cg.helper('sunMark');
      return '((sunMark() != null && sunMark()[1]) ? ' + GW.mcLit(el.tr ? 'batış' : 'sunset') + ' : ' + GW.mcLit(el.tr ? 'doğuş' : 'sunrise') + ')';
    }
  });
  var WXL_TR = ['açık', 'parçalı', 'bulutlu', 'yağmur', 'kar', 'fırtına', 'sis', 'karlı yağ', '--'];
  def('tempCond', {
    label: 'Temperature and conditions ("17°C, parçalı", lower case Turkish)', group: 'Environment', kind: 'str', opts: [], imports: ['Toybox.Weather'],
    str: function (el, env) { return Math.round(env.sim.temp) + '°C, ' + WXL_TR[env.sim.wx]; },
    mcStr: function (el, cg) { cg.need('wx'); cg.helper('tempCond'); return 'tempCond()'; }
  });
  // --- Special (not in Garmin's own faces) ---
  numeric('dayPct', 'Day elapsed %', 'Special', {
    fn: 'dayPct', needs: ['clk'], range: [0, 100],
    num: function (e) { return (e.h * 3600 + e.m * 60 + e.sec) / 864; }
  });
  numeric('yearPct', 'Year elapsed %', 'Special', {
    fn: 'yearPct', needs: ['clk'], range: [0, 100], imports: ['Toybox.Time', 'Toybox.Time.Gregorian'],
    num: function (e) {
      var days = isLeap(e.y) ? 366 : 365;
      return (dayOfYear(e.y, e.mo, e.day) - 1 + (e.h * 3600 + e.m * 60 + e.sec) / 86400) / days * 100;
    }
  });
  numeric('monthPct', 'Month elapsed %', 'Special', {
    fn: 'monthPct', needs: ['clk'], range: [0, 100], imports: ['Toybox.Time', 'Toybox.Time.Gregorian'],
    num: function (e) { return (e.day - 1 + (e.h * 3600 + e.m * 60 + e.sec) / 86400) / new Date(e.y, e.mo, 0).getDate() * 100; }
  });
  numeric('dayOfYear', 'Day of year', 'Special', {
    fn: 'dayOfYearNow', range: [1, 366], imports: ['Toybox.Time', 'Toybox.Time.Gregorian'],
    num: function (e) { return dayOfYear(e.y, e.mo, e.day); }
  });
  numeric('moonIllum', 'Moon illumination %', 'Special', {
    fn: 'moonIllum', range: [0, 100], imports: ['Toybox.Time', 'Toybox.Math'],
    num: function (e) { return Math.round((1 - Math.cos(2 * Math.PI * GW.moonPhase(e.now))) * 50); }
  });
  // Segment34's moon is a letter of its own font: 0 (new) to 7 (waning crescent), cut at the same day counts into the cycle
  def('moonGlyph', {
    label: 'Moon phase (character of the Segment34 moon font)', group: 'Special', kind: 'str', opts: [], imports: ['Toybox.Time'],
    str: function (el, env) { var d = GW.moonPhase(env.now) * 29.53; return String(d < 3 ? 0 : d < 6 ? 1 : d < 10 ? 2 : d < 14 ? 3 : d < 18 ? 4 : d < 22 ? 5 : d < 26 ? 6 : d < 29 ? 7 : 0); },
    mcStr: function (el, cg) { cg.helper('moonGlyph'); return 'moonGlyph()'; }
  });
  def('battBar20', {
    label: 'Battery as a bar of 20 characters (| full, { empty)', group: 'Device', kind: 'str', opts: [],
    str: function (el, env) { var k = Math.round(env.sim.battery / 100 * 20), s = ''; for (var i = 0; i < 20; i++) s += i < k ? '|' : '{'; return s; },
    mcStr: function (el, cg) { cg.need('sys'); cg.helper('battBar'); return 'battBar(20)'; }
  });
  def('battBar35', {
    label: 'Battery as a bar of 35 characters (| full, { empty)', group: 'Device', kind: 'str', opts: [],
    str: function (el, env) { var k = Math.round(env.sim.battery / 100 * 35), s = ''; for (var i = 0; i < 35; i++) s += i < k ? '|' : '{'; return s; },
    mcStr: function (el, cg) { cg.need('sys'); cg.helper('battBar'); return 'battBar(35)'; }
  });
  numeric('recovery', 'Recovery time (hours)', 'Body', { fn: 'recoveryNow', needs: ['act'], range: [0, 96],
    num: function (e) { return e.sim.recovery; } });
  def('moonName', {
    label: 'Moon phase name', group: 'Special', kind: 'str', opts: [], imports: ['Toybox.Time'],
    str: function (el, env) { return moonName(GW.moonPhase(env.now)); },
    mcStr: function (el, cg) { cg.helper('moonName'); return 'moonName()'; }
  });
  def('custom', {
    label: 'Custom text', group: 'Special', kind: 'str', opts: ['text'],
    str: function (el) { return el.text == null ? '' : el.text; },
    mcStr: function (el) { return mcLit(el.text == null ? '' : el.text); }
  });

  // Per-source imports/permissions are merged by codegen via these lists
  GW.sourceGroups = ['Time', 'Activity', 'Body', 'Device', 'Environment', 'Special'];

  // numeric value for preview (null when source has no number)
  GW.srcNum = function (id, env) { var s = S[id]; return s && s.num ? s.num(env) : null; };
  // default arc range (min,max) honouring "goal" sources
  GW.srcRange = function (id, env) {
    var s = S[id]; if (!s) return [0, 100];
    if (s.goal) return [0, s.goal(env)];
    return s.range || [0, 100];
  };
  GW.srcStr = function (el, env) {
    var s = S[el.source]; if (!s) return '?';
    return s.str(el, env);
  };
})(window.GW);
