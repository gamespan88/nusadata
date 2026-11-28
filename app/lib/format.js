/* NusaData — formatting helpers (window.NDF).
   Every view and chart formats numbers through here, so a value reads the same
   on a KPI card, in a tooltip and in a data table. Nothing is rounded before it
   reaches this file; the per-indicator `fmt` code in the data file decides how
   many decimals a value carries. */
(function () {
  'use strict';

  /* "1234567" -> "1,234,567" */
  function groupInt(intStr) {
    var out = '';
    while (intStr.length > 3) {
      out = ',' + intStr.slice(-3) + out;
      intStr = intStr.slice(0, -3);
    }
    return intStr + out;
  }

  /* Fixed decimals with thousands separators; a value that rounds to zero
     never carries a minus sign. */
  function fixed(v, dp) {
    var s = Math.abs(v).toFixed(dp);
    var parts = s.split('.');
    var body = groupInt(parts[0]) + (parts[1] ? '.' + parts[1] : '');
    return (v < 0 && Number(s) !== 0 ? '-' : '') + body;
  }

  /* 1234.5 -> "1234.5", 100 -> "100", 99.99 -> "99.99" (trailing zeros trimmed). */
  function trimNum(x, dp) {
    var s = Number(x).toFixed(dp);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }

  /* Full display value for an indicator, honouring its fmt code:
     int  -> 283,487,931        usd  -> $1,396,301,788,462   usd1 -> $4,925.4
     pct  -> 58.75 (2dp)        pct1 -> 5.4 (1dp)            num1/num2 -> 1/2dp */
  function fmtValue(ind, v) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    switch (ind && ind.fmt) {
      case 'int': return fixed(Math.round(v), 0);
      case 'usd': return '$' + fixed(Math.round(v), 0);
      case 'usd1': return '$' + fixed(v, 1);
      case 'pct': return fixed(v, 2);
      case 'pct1': return fixed(v, 1);
      case 'num1': return fixed(v, 1);
      case 'num2': return fixed(v, 2);
      default: return fixed(v, 2);
    }
  }

  /* Compact axis label: 283M, $1.4T, 72.8, 4.9K. The $ appears only when the
     indicator is a money series. */
  function fmtAxis(v, ind) {
    if (v === null || v === undefined || isNaN(v)) return '';
    var money = !!(ind && (ind.fmt === 'usd' || ind.fmt === 'usd1'));
    var a = Math.abs(v);
    var body;
    if (a >= 1e12) body = trimNum(v / 1e12, 2) + 'T';
    else if (a >= 1e9) body = trimNum(v / 1e9, 2) + 'B';
    else if (a >= 1e6) body = trimNum(v / 1e6, 2) + 'M';
    else if (a >= 1e3) body = trimNum(v / 1e3, 1) + 'K';
    else body = trimNum(v, 2);
    return (money ? '$' : '') + body;
  }

  /* Signed change between two published values, in the indicator's own format:
     "▲ +2,371,864", "▼ -0.35". */
  function fmtChange(ind, from, to) {
    if (from === null || from === undefined || to === null || to === undefined) return '—';
    var d = to - from;
    if (d === 0) return '— 0';
    return (d > 0 ? '▲ +' : '▼ -') + fmtValue(ind, Math.abs(d));
  }

  /* Signed percentage change: "▲ +31.2%", "▼ -12.4%". Undefined from a zero base. */
  function fmtPctChange(from, to) {
    if (from === null || from === undefined || to === null || to === undefined || from === 0) return '—';
    var p = (to - from) / Math.abs(from) * 100;
    if (p === 0) return '— 0%';
    return (p > 0 ? '▲ +' : '▼ -') + trimNum(Math.abs(p), 1) + '%';
  }

  function years(ind) {
    return ind.s.map(function (p) { return p[0]; });
  }

  /* "2000–2024" */
  function yearSpan(ind) {
    var ys = years(ind);
    return ys[0] + '–' + ys[ys.length - 1];
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  window.NDF = {
    fmtValue: fmtValue,
    fmtAxis: fmtAxis,
    fmtChange: fmtChange,
    fmtPctChange: fmtPctChange,
    trimNum: trimNum,
    years: years,
    yearSpan: yearSpan,
    esc: esc
  };
})();
