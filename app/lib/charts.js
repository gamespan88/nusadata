/* NusaData — hand-rolled SVG charts (window.NDC). No chart library, no canvas,
   no network: every chart is inline SVG built from the published series, so it
   prints in a screenshot exactly as it renders on screen.
   Rules every chart here follows:
   - a missing year is a real gap: line and area paths BREAK across it instead
     of inventing a value;
   - every svg carries role="img" and an aria-label naming the indicator and
     its latest published value;
   - axes, ticks and end labels are drawn from the data, formatted via NDF;
   - hovering (or tapping) shows a tooltip with the year and exact values.
   The caller adds the "Source: World Bank (CODE)" caption under each chart. */
(function () {
  'use strict';

  var F = window.NDF;
  /* window.NDS is read lazily at call time: this file loads before store.js. */
  var S = { latest: function (ind) { return window.NDS.latest(ind); }, atYear: function (ind, y) { return window.NDS.atYear(ind, y); } };

  var PALETTE = ['#0e5e52', '#c19a1f', '#b5502a', '#33608c', '#7a4a7e', '#6b7f2a', '#5a6b76', '#a03d63'];
  var INK = '#14232e';
  var MUT = '#5f707c';
  var GRID = '#e7e2d4';
  var AXIS = '#b9b09a';
  var MALE = '#33608c';
  var FEMALE = '#c1666b';

  function r2(n) { return Math.round(n * 100) / 100; }

  function widthOf(el, opts) {
    if (opts && opts.width) return opts.width;
    var w = el.clientWidth || 0;
    return w > 40 ? w : 720;
  }

  /* ---------- shared tooltip ---------- */
  var tip = null;
  function ensureTip() {
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'nd-tip';
      tip.hidden = true;
      document.body.appendChild(tip);
    }
    return tip;
  }
  function showTip(html, cx, cy) {
    var t = ensureTip();
    t.innerHTML = html;
    t.hidden = false;
    var w = t.offsetWidth;
    var h = t.offsetHeight;
    var x = cx + 14;
    var y = cy - h - 12;
    if (x + w > window.innerWidth - 8) x = cx - w - 14;
    if (y < 8) y = cy + 18;
    t.style.left = x + 'px';
    t.style.top = y + 'px';
  }
  function hideTip() { if (tip) tip.hidden = true; }

  function tipRow(color, label, value) {
    return '<span class="nd-tip-row"><span class="nd-tip-dot" style="background:' + color + '"></span>' +
      F.esc(label) + ': <b>' + F.esc(value) + '</b></span>';
  }

  /* ---------- scales ---------- */
  function niceStep(raw) {
    if (!(raw > 0) || !isFinite(raw)) return 1;
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var cands = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < cands.length; i++) {
      if (cands[i] * mag >= raw) return cands[i] * mag;
    }
    return 10 * mag;
  }

  /* A padded domain snapped outward to a readable step, with at most 8 ticks. */
  function niceDomain(mn, mx, includeZero) {
    if (includeZero) { mn = Math.min(mn, 0); mx = Math.max(mx, 0); }
    if (mn === mx) { mx = mn + 1; }
    var span = mx - mn;
    if (!includeZero && mn > 0) mn -= span * 0.05;
    mx += span * (includeZero ? 0.05 : 0.09);
    var step = niceStep((mx - mn) / 4);
    var d0 = Math.floor(mn / step) * step;
    var d1 = Math.ceil(mx / step) * step;
    var guard = 0;
    while ((d1 - d0) / step > 8 && guard < 6) {
      step *= 2;
      d0 = Math.floor(mn / step) * step;
      d1 = Math.ceil(mx / step) * step;
      guard++;
    }
    var ticks = [];
    for (var v = d0; v <= d1 + step * 0.001; v += step) ticks.push(Math.round(v * 1e10) / 1e10);
    return { min: d0, max: d1, ticks: ticks };
  }

  function xTickStep(span) {
    if (span <= 6) return 1;
    if (span <= 14) return 2;
    if (span <= 30) return 5;
    return 10;
  }

  function makeCtx(W, H, m, x0, x1, dom) {
    var iw = W - m.l - m.r;
    var ih = H - m.t - m.b;
    return {
      W: W, H: H, m: m, iw: iw, ih: ih, x0: x0, x1: x1, dom: dom,
      x: function (yr) { return m.l + (x1 === x0 ? iw / 2 : (yr - x0) / (x1 - x0) * iw); },
      y: function (v) { return m.t + ih - (v - dom.min) / (dom.max - dom.min) * ih; }
    };
  }

  function axesSvg(ctx, ind) {
    var out = '';
    ctx.dom.ticks.forEach(function (tv) {
      var y = r2(ctx.y(tv));
      out += '<line x1="' + ctx.m.l + '" y1="' + y + '" x2="' + (ctx.W - ctx.m.r) + '" y2="' + y +
        '" stroke="' + (tv === 0 ? AXIS : GRID) + '" stroke-width="' + (tv === 0 ? 1.2 : 1) + '"/>';
      out += '<text x="' + (ctx.m.l - 8) + '" y="' + r2(y + 4) + '" text-anchor="end" font-size="11" fill="' + MUT + '">' +
        F.esc(F.fmtAxis(tv, ind)) + '</text>';
    });
    var step = xTickStep(ctx.x1 - ctx.x0);
    var start = Math.ceil(ctx.x0 / step) * step;
    for (var yr = start; yr <= ctx.x1; yr += step) {
      out += '<text x="' + r2(ctx.x(yr)) + '" y="' + (ctx.H - 6) + '" text-anchor="middle" font-size="11" fill="' + MUT + '">' + yr + '</text>';
    }
    return out;
  }

  function svgOpen(W, H, label) {
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + F.esc(label) + '" focusable="false">';
  }

  function ariaFor(ind, extra) {
    var l = S.latest(ind);
    return ind.name + ' — latest ' + F.fmtValue(ind, l.value) + ' ' + ind.unit + ' in ' + l.year + (extra ? '. ' + extra : '');
  }

  /* A series for line(): either {ind} (points and formatting from the data
     file) or {label, points, fmtFn, color} for derived series like an index. */
  function normalizeSeries(s, i) {
    if (s.ind) {
      return {
        label: s.ind.name,
        /* A caller may pass a filtered point list (the Explorer's year range);
           it wins over the indicator's full series. */
        points: s.points || s.ind.s,
        color: s.color || PALETTE[i % PALETTE.length],
        fmtFn: function (v) { return F.fmtValue(s.ind, v); },
        ind: s.ind
      };
    }
    return {
      label: s.label,
      points: s.points,
      color: s.color || PALETTE[i % PALETTE.length],
      fmtFn: s.fmtFn || function (v) { return F.trimNum(v, 2); },
      ind: null
    };
  }

  /* Path through points, breaking (M) wherever the year gap exceeds 1. */
  function linePath(points, ctx) {
    var d = '';
    var prevYear = null;
    points.forEach(function (p) {
      var cmd = (prevYear === null || p[0] - prevYear > 1) ? 'M' : 'L';
      d += cmd + r2(ctx.x(p[0])) + ' ' + r2(ctx.y(p[1]));
      prevYear = p[0];
    });
    return d;
  }

  /* Contiguous runs of points with no year gap > 1. */
  function runsOf(points) {
    var runs = [];
    var cur = null;
    var prevYear = null;
    points.forEach(function (p) {
      if (prevYear === null || p[0] - prevYear > 1) {
        cur = [];
        runs.push(cur);
      }
      cur.push(p);
      prevYear = p[0];
    });
    return runs;
  }

  function nearestYear(years, yf) {
    var best = years[0];
    var bd = Math.abs(years[0] - yf);
    for (var i = 1; i < years.length; i++) {
      var d = Math.abs(years[i] - yf);
      if (d < bd) { bd = d; best = years[i]; }
    }
    return best;
  }

  function valueAt(points, year) {
    for (var i = 0; i < points.length; i++) {
      if (points[i][0] === year) return points[i][1];
    }
    return null;
  }

  /* Crosshair + tooltip shared by line() and area(). */
  function wireHover(el, series, ctx) {
    var svg = el.querySelector('svg');
    if (!svg) return;
    var zone = svg.querySelector('.hover-zone');
    var hline = svg.querySelector('.hover-line');
    var marks = svg.querySelector('.hover-marks');
    if (!zone) return;
    var yearSet = {};
    series.forEach(function (s) { s.points.forEach(function (p) { yearSet[p[0]] = true; }); });
    var years = Object.keys(yearSet).map(Number).sort(function (a, b) { return a - b; });
    zone.addEventListener('pointermove', function (ev) {
      var rect = svg.getBoundingClientRect();
      var mx = (ev.clientX - rect.left) / rect.width * ctx.W;
      var yf = ctx.x0 + (mx - ctx.m.l) / ctx.iw * (ctx.x1 - ctx.x0);
      var yr = nearestYear(years, yf);
      var rows = '';
      var circles = '';
      series.forEach(function (s) {
        var v = valueAt(s.points, yr);
        if (v === null) return;
        rows += tipRow(s.color, s.label, s.fmtFn(v));
        circles += '<circle cx="' + r2(ctx.x(yr)) + '" cy="' + r2(ctx.y(v)) + '" r="4" fill="' + s.color + '" stroke="#fff" stroke-width="1.6"/>';
      });
      if (!rows) { hideTip(); return; }
      hline.setAttribute('x1', r2(ctx.x(yr)));
      hline.setAttribute('x2', r2(ctx.x(yr)));
      hline.setAttribute('opacity', '1');
      marks.innerHTML = circles;
      showTip('<b>' + yr + '</b>' + rows, ev.clientX, ev.clientY);
    });
    zone.addEventListener('pointerleave', function () {
      hideTip();
      hline.setAttribute('opacity', '0');
      marks.innerHTML = '';
    });
  }

  function hoverChrome(ctx) {
    return '<line class="hover-line" x1="0" y1="' + ctx.m.t + '" x2="0" y2="' + (ctx.H - ctx.m.b) +
      '" stroke="' + MUT + '" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>' +
      '<g class="hover-marks"></g>' +
      '<rect class="hover-zone" x="' + ctx.m.l + '" y="' + ctx.m.t + '" width="' + ctx.iw + '" height="' + ctx.ih + '" fill="transparent"/>';
  }

  /* Spread end labels vertically so neighbours never collide. */
  function spreadLabels(labels, minGap) {
    labels.sort(function (a, b) { return a.y - b.y; });
    for (var i = 1; i < labels.length; i++) {
      if (labels[i].y - labels[i - 1].y < minGap) labels[i].y = labels[i - 1].y + minGap;
    }
    return labels;
  }

  /* ---------- line ---------- */
  function line(el, seriesList, opts) {
    opts = opts || {};
    var series = seriesList.map(normalizeSeries);
    if (!series.length || !series[0].points.length) { el.innerHTML = ''; return; }
    var W = widthOf(el, opts);
    var H = opts.height || Math.max(200, Math.min(330, Math.round(W * 0.42)));
    var xs = [];
    var vs = [];
    series.forEach(function (s) {
      s.points.forEach(function (p) { xs.push(p[0]); vs.push(p[1]); });
    });
    var x0 = opts.from != null ? opts.from : Math.min.apply(null, xs);
    var x1 = opts.to != null ? opts.to : Math.max.apply(null, xs);
    var dom = niceDomain(Math.min.apply(null, vs), Math.max.apply(null, vs), !!opts.includeZero);
    var endLabels = opts.endLabels !== false;
    var m = { t: 12, r: endLabels ? 66 : 14, b: 24, l: 54 };
    var ctx = makeCtx(W, H, m, x0, x1, dom);
    var axisInd = series.length === 1 ? series[0].ind : null;
    var label = opts.ariaLabel || (series[0].ind ? ariaFor(series[0].ind) : series.map(function (s) { return s.label; }).join(' vs '));
    var out = svgOpen(W, H, label);
    out += axesSvg(ctx, axisInd);
    series.forEach(function (s) {
      out += '<path d="' + linePath(s.points, ctx) + '" fill="none" stroke="' + s.color + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>';
      if (s.points.length <= 40) {
        s.points.forEach(function (p) {
          out += '<circle cx="' + r2(ctx.x(p[0])) + '" cy="' + r2(ctx.y(p[1])) + '" r="1.8" fill="' + s.color + '" opacity="0.55"/>';
        });
      }
    });
    if (endLabels) {
      var labels = series.map(function (s) {
        var lp = s.points[s.points.length - 1];
        var txt = s.fmtFn(lp[1]);
        if (s.ind && txt.length > 10) txt = F.fmtAxis(lp[1], s.ind); /* keep long end labels inside the chart */
        return { x: ctx.x(lp[0]) + 6, y: ctx.y(lp[1]) + 4, text: txt, color: s.color };
      });
      spreadLabels(labels, 13).forEach(function (lb) {
        out += '<text x="' + r2(lb.x) + '" y="' + r2(lb.y) + '" font-size="11.5" font-weight="600" fill="' + lb.color + '">' + F.esc(lb.text) + '</text>';
      });
    }
    out += hoverChrome(ctx);
    out += '</svg>';
    el.innerHTML = out;
    wireHover(el, series, ctx);
  }

  /* ---------- area ---------- */
  function area(el, ind, opts) {
    opts = opts || {};
    var W = widthOf(el, opts);
    var H = opts.height || Math.max(200, Math.min(330, Math.round(W * 0.42)));
    var pts = opts.points || ind.s;
    if (!pts.length) { el.innerHTML = ''; return; }
    var vs = pts.map(function (p) { return p[1]; });
    var dom = niceDomain(Math.min.apply(null, vs), Math.max.apply(null, vs), !!opts.includeZero);
    var m = { t: 12, r: 66, b: 24, l: 54 };
    var ctx = makeCtx(W, H, m, pts[0][0], pts[pts.length - 1][0], dom);
    var color = opts.color || PALETTE[0];
    var gid = 'grad-' + ind.id;
    var out = svgOpen(W, H, opts.ariaLabel || ariaFor(ind));
    out += '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + color + '" stop-opacity="0.28"/>' +
      '<stop offset="1" stop-color="' + color + '" stop-opacity="0.04"/></linearGradient></defs>';
    out += axesSvg(ctx, ind);
    /* Fill down to the zero line when the domain crosses it, else to the floor. */
    var baseY = dom.min >= 0 ? ctx.y(dom.min) : ctx.y(0);
    runsOf(pts).forEach(function (run) {
      var d = linePath(run, ctx);
      var first = run[0];
      var last = run[run.length - 1];
      d += 'L' + r2(ctx.x(last[0])) + ' ' + r2(baseY) + 'L' + r2(ctx.x(first[0])) + ' ' + r2(baseY) + 'Z';
      out += '<path d="' + d + '" fill="url(#' + gid + ')" stroke="none"/>';
    });
    out += '<path d="' + linePath(pts, ctx) + '" fill="none" stroke="' + color + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>';
    var lp = pts[pts.length - 1];
    var endTxt = F.fmtValue(ind, lp[1]);
    if (endTxt.length > 10) endTxt = F.fmtAxis(lp[1], ind); /* long values would overflow the right margin */
    out += '<text x="' + r2(ctx.x(lp[0]) + 6) + '" y="' + r2(ctx.y(lp[1]) + 4) + '" font-size="11.5" font-weight="600" fill="' + color + '">' +
      F.esc(endTxt) + '</text>';
    out += hoverChrome(ctx);
    out += '</svg>';
    el.innerHTML = out;
    /* Hover follows the points actually drawn (possibly a filtered range). */
    wireHover(el, [{
      label: ind.name,
      points: pts,
      color: color,
      fmtFn: function (v) { return F.fmtValue(ind, v); },
      ind: ind
    }], ctx);
  }

  /* ---------- bars ---------- */
  function bars(el, ind, opts) {
    opts = opts || {};
    var W = widthOf(el, opts);
    var H = opts.height || Math.max(190, Math.min(300, Math.round(W * 0.38)));
    var pts = opts.points || ind.s;
    if (!pts.length) { el.innerHTML = ''; return; }
    var vs = pts.map(function (p) { return p[1]; });
    var dom = niceDomain(Math.min.apply(null, vs), Math.max.apply(null, vs), true);
    var m = { t: 12, r: 14, b: 24, l: 54 };
    var x0 = pts[0][0];
    var x1 = pts[pts.length - 1][0];
    var ctx = makeCtx(W, H, m, x0, x1, dom);
    var slot = ctx.iw / (x1 - x0 + 1);
    var barW = Math.max(2, Math.min(26, slot * 0.68));
    var zeroY = ctx.y(0);
    var out = svgOpen(W, H, opts.ariaLabel || ariaFor(ind));
    out += axesSvg(ctx, ind);
    pts.forEach(function (p) {
      var cx = ctx.x(p[0]);
      var vy = ctx.y(p[1]);
      var y = Math.min(vy, zeroY);
      var hgt = Math.max(1, Math.abs(vy - zeroY));
      out += '<rect class="bar" data-year="' + p[0] + '" x="' + r2(cx - barW / 2) + '" y="' + r2(y) + '" width="' + r2(barW) +
        '" height="' + r2(hgt) + '" rx="1.5" fill="' + (p[1] < 0 ? '#b5502a' : PALETTE[0]) + '"/>';
    });
    out += hoverChrome(ctx);
    out += '</svg>';
    el.innerHTML = out;
    var svg = el.querySelector('svg');
    var zone = svg.querySelector('.hover-zone');
    var hline = svg.querySelector('.hover-line');
    var rects = svg.querySelectorAll('.bar');
    zone.addEventListener('pointermove', function (ev) {
      var rect = svg.getBoundingClientRect();
      var mx = (ev.clientX - rect.left) / rect.width * W;
      var yf = x0 + (mx - m.l) / ctx.iw * (x1 - x0);
      var yr = nearestYear(pts.map(function (p) { return p[0]; }), yf);
      var v = valueAt(pts, yr);
      if (v === null) { hideTip(); return; }
      hline.setAttribute('x1', r2(ctx.x(yr)));
      hline.setAttribute('x2', r2(ctx.x(yr)));
      hline.setAttribute('opacity', '1');
      rects.forEach(function (rb) {
        rb.setAttribute('opacity', Number(rb.getAttribute('data-year')) === yr ? '1' : '0.4');
      });
      showTip('<b>' + yr + '</b>' + tipRow(v < 0 ? '#b5502a' : PALETTE[0], ind.name, F.fmtValue(ind, v)), ev.clientX, ev.clientY);
    });
    zone.addEventListener('pointerleave', function () {
      hideTip();
      hline.setAttribute('opacity', '0');
      rects.forEach(function (rb) { rb.setAttribute('opacity', '1'); });
    });
  }

  /* ---------- stacked area ---------- */
  function stackedArea(el, inds, opts) {
    opts = opts || {};
    var colors = opts.colors || PALETTE;
    var W = widthOf(el, opts);
    var H = opts.height || Math.max(210, Math.min(330, Math.round(W * 0.42)));
    var yearSet = {};
    inds.forEach(function (ind) { ind.s.forEach(function (p) { yearSet[p[0]] = true; }); });
    var years = Object.keys(yearSet).map(Number).sort(function (a, b) { return a - b; });
    /* Rows keep only years every layer publishes — a stack over an invented
       value would be a fabrication. */
    var rows = [];
    years.forEach(function (y) {
      var vals = inds.map(function (ind) { return S.atYear(ind, y); });
      if (vals.indexOf(null) < 0) rows.push({ year: y, vals: vals });
    });
    if (!rows.length) { el.innerHTML = ''; return; }
    var maxTotal = 0;
    rows.forEach(function (r) {
      var t = r.vals.reduce(function (a, b) { return a + b; }, 0);
      if (t > maxTotal) maxTotal = t;
    });
    var dom = niceDomain(0, maxTotal, true);
    var m = { t: 12, r: 66, b: 24, l: 54 };
    var ctx = makeCtx(W, H, m, rows[0].year, rows[rows.length - 1].year, dom);
    var label = opts.ariaLabel || inds.map(function (i) { return i.name; }).join(', ');
    var out = svgOpen(W, H, label);
    out += axesSvg(ctx, inds[0]);
    function cum(r, k) {
      var s = 0;
      for (var i = 0; i <= k; i++) s += r.vals[i];
      return s;
    }
    /* Contiguous year runs (gap > 1 breaks a run). */
    var runList = [];
    var cur = null;
    var prevY = null;
    rows.forEach(function (r) {
      if (prevY === null || r.year - prevY > 1) { cur = []; runList.push(cur); }
      cur.push(r);
      prevY = r.year;
    });
    inds.forEach(function (ind, k) {
      runList.forEach(function (run) {
        var d = '';
        run.forEach(function (r, i) {
          d += (i === 0 ? 'M' : 'L') + r2(ctx.x(r.year)) + ' ' + r2(ctx.y(cum(r, k)));
        });
        for (var i = run.length - 1; i >= 0; i--) {
          var r = run[i];
          d += 'L' + r2(ctx.x(r.year)) + ' ' + r2(ctx.y(k === 0 ? 0 : cum(r, k - 1)));
        }
        d += 'Z';
        out += '<path d="' + d + '" fill="' + colors[k % colors.length] + '" fill-opacity="0.85" stroke="#fff" stroke-width="0.6"/>';
      });
    });
    /* End labels at each layer's band middle in the last year. */
    var last = rows[rows.length - 1];
    var labels = inds.map(function (ind, k) {
      var top = cum(last, k);
      var bot = k === 0 ? 0 : cum(last, k - 1);
      return { x: ctx.x(last.year) + 6, y: ctx.y((top + bot) / 2) + 4, text: F.fmtValue(ind, last.vals[k]), color: colors[k % colors.length] };
    });
    spreadLabels(labels, 13).forEach(function (lb) {
      out += '<text x="' + r2(lb.x) + '" y="' + r2(lb.y) + '" font-size="11.5" font-weight="600" fill="' + lb.color + '">' + F.esc(lb.text) + '</text>';
    });
    out += hoverChrome(ctx);
    out += '</svg>';
    var legend = '<div class="legend">' + inds.map(function (ind, k) {
      var l = S.latest(ind);
      return '<span class="legend-item"><span class="swatch" style="background:' + colors[k % colors.length] + '"></span>' +
        F.esc(ind.name) + ' — <b>' + F.esc(F.fmtValue(ind, l.value)) + '</b> (' + l.year + ')</span>';
    }).join('') + '</div>';
    el.innerHTML = legend + out;
    /* Hover: rebuild as generic series so the tooltip lists each layer + total. */
    var svg = el.querySelector('svg');
    var zone = svg.querySelector('.hover-zone');
    var hline = svg.querySelector('.hover-line');
    var marks = svg.querySelector('.hover-marks');
    zone.addEventListener('pointermove', function (ev) {
      var rect = svg.getBoundingClientRect();
      var mx = (ev.clientX - rect.left) / rect.width * W;
      var yf = ctx.x0 + (mx - m.l) / ctx.iw * (ctx.x1 - ctx.x0);
      var yr = nearestYear(rows.map(function (r) { return r.year; }), yf);
      var row = null;
      rows.forEach(function (r) { if (r.year === yr) row = r; });
      if (!row) { hideTip(); return; }
      var html = '<b>' + yr + '</b>';
      var total = 0;
      inds.forEach(function (ind, k) {
        total += row.vals[k];
        html += tipRow(colors[k % colors.length], ind.name, F.fmtValue(ind, row.vals[k]));
      });
      html += '<span class="nd-tip-row nd-tip-total">Total: <b>' + F.esc(F.trimNum(total, 2)) + '</b></span>';
      hline.setAttribute('x1', r2(ctx.x(yr)));
      hline.setAttribute('x2', r2(ctx.x(yr)));
      hline.setAttribute('opacity', '1');
      marks.innerHTML = '<circle cx="' + r2(ctx.x(yr)) + '" cy="' + r2(ctx.y(total)) + '" r="4" fill="' + INK + '" stroke="#fff" stroke-width="1.6"/>';
      showTip(html, ev.clientX, ev.clientY);
    });
    zone.addEventListener('pointerleave', function () {
      hideTip();
      hline.setAttribute('opacity', '0');
      marks.innerHTML = '';
    });
  }

  /* ---------- population pyramid ---------- */
  function pyramid(el, pyr, year, opts) {
    opts = opts || {};
    var W = widthOf(el, opts);
    var H = opts.height || 448;
    var males = year === 2000 ? pyr.m2000 : pyr.m2024;
    var females = year === 2000 ? pyr.f2000 : pyr.f2024;
    var total = 0;
    males.forEach(function (v) { total += v; });
    females.forEach(function (v) { total += v; });
    var maxV = 0;
    males.forEach(function (v) { if (v > maxV) maxV = v; });
    females.forEach(function (v) { if (v > maxV) maxV = v; });
    var tickStep = niceStep(maxV / 3);
    var axisMax = Math.ceil(maxV / tickStep) * tickStep;
    var centerCol = 48;
    var sideL = 44;
    var sideR = 44;
    var halfW = (W - sideL - sideR - centerCol) / 2;
    var cxL = sideL + halfW;          /* right edge of the male plot = centre - centerCol/2 */
    var cxR = W - sideR - halfW;      /* left edge of the female plot */
    var top = 26;
    var bottom = 26;
    var plotH = H - top - bottom;
    var bandH = plotH / pyr.bands.length;
    var barH = Math.max(6, bandH * 0.66);
    function xw(v) { return v / axisMax * halfW; }
    var label = 'Population pyramid, Indonesia ' + year + ': total ' + F.fmtValue({ fmt: 'int' }, total) + ' people across 17 five-year age bands, males left, females right';
    var out = svgOpen(W, H, opts.ariaLabel || label);
    out += '<text x="' + sideL + '" y="16" font-size="12" font-weight="700" fill="' + MALE + '">◀ MALE</text>';
    out += '<text x="' + (W - sideR) + '" y="16" text-anchor="end" font-size="12" font-weight="700" fill="' + FEMALE + '">FEMALE ▶</text>';
    /* Vertical gridlines first, so the bars draw over them. */
    for (var gv = tickStep; gv <= axisMax + 1; gv += tickStep) {
      out += '<line x1="' + r2(cxL - xw(gv)) + '" y1="' + top + '" x2="' + r2(cxL - xw(gv)) + '" y2="' + (H - bottom) + '" stroke="' + GRID + '" stroke-width="1"/>';
      out += '<line x1="' + r2(cxR + xw(gv)) + '" y1="' + top + '" x2="' + r2(cxR + xw(gv)) + '" y2="' + (H - bottom) + '" stroke="' + GRID + '" stroke-width="1"/>';
    }
    pyr.bands.forEach(function (band, i) {
      var yMid = top + bandH * i + bandH / 2;
      var yBar = yMid - barH / 2;
      var mv = males[i];
      var fv = females[i];
      var mw = xw(mv);
      var fw = xw(fv);
      out += '<rect class="pyr-bar" data-band="' + F.esc(band) + '" data-sex="Male" data-value="' + mv + '" data-total="' + total +
        '" x="' + r2(cxL - mw) + '" y="' + r2(yBar) + '" width="' + r2(mw) + '" height="' + r2(barH) + '" rx="1.5" fill="' + MALE + '"/>';
      out += '<rect class="pyr-bar" data-band="' + F.esc(band) + '" data-sex="Female" data-value="' + fv + '" data-total="' + total +
        '" x="' + r2(cxR) + '" y="' + r2(yBar) + '" width="' + r2(fw) + '" height="' + r2(barH) + '" rx="1.5" fill="' + FEMALE + '"/>';
      out += '<text x="' + r2(cxL - mw - 5) + '" y="' + r2(yMid + 3.5) + '" text-anchor="end" font-size="10" fill="' + MUT + '">' + F.fmtAxis(mv) + '</text>';
      out += '<text x="' + r2(cxR + fw + 5) + '" y="' + r2(yMid + 3.5) + '" font-size="10" fill="' + MUT + '">' + F.fmtAxis(fv) + '</text>';
      out += '<text x="' + (W / 2) + '" y="' + r2(yMid + 3.5) + '" text-anchor="middle" font-size="10.5" font-weight="600" fill="' + INK + '">' + F.esc(band) + '</text>';
    });
    /* Centre spine + bottom axis ticks in millions. */
    out += '<line x1="' + cxL + '" y1="' + top + '" x2="' + cxL + '" y2="' + (H - bottom) + '" stroke="' + AXIS + '" stroke-width="1"/>';
    out += '<line x1="' + cxR + '" y1="' + top + '" x2="' + cxR + '" y2="' + (H - bottom) + '" stroke="' + AXIS + '" stroke-width="1"/>';
    for (var tv = 0; tv <= axisMax + 1; tv += tickStep) {
      var lx = cxL - xw(tv);
      var rx = cxR + xw(tv);
      out += '<text x="' + r2(lx) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="' + MUT + '">' + F.fmtAxis(tv) + '</text>';
      if (tv > 0) out += '<text x="' + r2(rx) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="' + MUT + '">' + F.fmtAxis(tv) + '</text>';
    }
    out += '</svg>';
    el.innerHTML = out;
    var svg = el.querySelector('svg');
    svg.querySelectorAll('.pyr-bar').forEach(function (bar) {
      bar.addEventListener('pointermove', function (ev) {
        var v = Number(bar.getAttribute('data-value'));
        var tot = Number(bar.getAttribute('data-total'));
        var share = tot > 0 ? F.trimNum(v / tot * 100, 1) : '0';
        showTip('<b>Ages ' + bar.getAttribute('data-band') + ' · ' + bar.getAttribute('data-sex') + '</b>' +
          '<span class="nd-tip-row">' + F.fmtValue({ fmt: 'int' }, v) + ' people (' + share + '% of total)</span>',
          ev.clientX, ev.clientY);
      });
      bar.addEventListener('pointerleave', hideTip);
    });
  }

  /* ---------- donut ---------- */
  function donut(el, parts, opts) {
    opts = opts || {};
    var colors = opts.colors || PALETTE;
    var size = Math.min(widthOf(el, opts), opts.maxSize || 264);
    var total = parts.reduce(function (a, p) { return a + p.value; }, 0);
    var cx = size / 2;
    var cy = size / 2;
    var R = size / 2 - 4;
    var r = R * 0.64;
    var fmtPart = opts.fmtPart || function (v) { return F.trimNum(v, 2); };
    var label = opts.ariaLabel || parts.map(function (p) { return p.label + ' ' + fmtPart(p.value); }).join(', ');
    var out = svgOpen(size, size, label);
    var angle = -Math.PI / 2;
    parts.forEach(function (p, i) {
      var frac = total > 0 ? p.value / total : 0;
      var sweep = frac * Math.PI * 2;
      var a0 = angle;
      var a1 = angle + sweep;
      var color = colors[i % colors.length];
      if (frac >= 0.9999) {
        out += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r2((R + r) / 2) + '" fill="none" stroke="' + color + '" stroke-width="' + r2(R - r) + '"/>';
      } else if (sweep > 0.003) {
        var large = sweep > Math.PI ? 1 : 0;
        var x0 = cx + R * Math.cos(a0);
        var y0 = cy + R * Math.sin(a0);
        var x1 = cx + R * Math.cos(a1);
        var y1 = cy + R * Math.sin(a1);
        var x2 = cx + r * Math.cos(a1);
        var y2 = cy + r * Math.sin(a1);
        var x3 = cx + r * Math.cos(a0);
        var y3 = cy + r * Math.sin(a0);
        out += '<path class="donut-seg" data-i="' + i + '" d="M' + r2(x0) + ' ' + r2(y0) +
          'A' + r2(R) + ' ' + r2(R) + ' 0 ' + large + ' 1 ' + r2(x1) + ' ' + r2(y1) +
          'L' + r2(x2) + ' ' + r2(y2) +
          'A' + r2(r) + ' ' + r2(r) + ' 0 ' + large + ' 0 ' + r2(x3) + ' ' + r2(y3) + 'Z" fill="' + color + '" stroke="#fff" stroke-width="1.6"/>';
      }
      angle = a1;
    });
    var centerValue = opts.centerValue != null ? opts.centerValue : fmtPart(total);
    out += '<text x="' + cx + '" y="' + r2(cy + 2) + '" text-anchor="middle" font-size="21" font-weight="700" fill="' + INK + '">' + F.esc(centerValue) + '</text>';
    if (opts.centerLabel) {
      out += '<text x="' + cx + '" y="' + r2(cy + 19) + '" text-anchor="middle" font-size="10.5" fill="' + MUT + '">' + F.esc(opts.centerLabel) + '</text>';
    }
    out += '</svg>';
    var legend = '<ul class="donut-legend">' + parts.map(function (p, i) {
      var pct = total > 0 ? F.trimNum(p.value / total * 100, 1) : '0';
      return '<li><span class="swatch" style="background:' + colors[i % colors.length] + '"></span>' +
        '<span class="donut-legend-label">' + F.esc(p.label) + '</span>' +
        '<b>' + F.esc(fmtPart(p.value)) + '</b><span class="donut-legend-pct">' + pct + '%</span></li>';
    }).join('') + '</ul>';
    el.innerHTML = '<div class="donut-flex"><div class="donut-svg">' + out + '</div>' + legend + '</div>';
    var svg = el.querySelector('svg');
    svg.querySelectorAll('.donut-seg').forEach(function (seg) {
      seg.addEventListener('pointermove', function (ev) {
        var p = parts[Number(seg.getAttribute('data-i'))];
        var pct = total > 0 ? F.trimNum(p.value / total * 100, 1) : '0';
        showTip('<b>' + F.esc(p.label) + '</b><span class="nd-tip-row">' + F.esc(fmtPart(p.value)) + ' (' + pct + '% of total)</span>', ev.clientX, ev.clientY);
      });
      seg.addEventListener('pointerleave', hideTip);
    });
  }

  /* ---------- sparkline ---------- */
  function spark(el, ind, opts) {
    opts = opts || {};
    var W = 132;
    var H = 30;
    var pts = ind.s;
    if (!pts.length) { el.innerHTML = ''; return; }
    var vs = pts.map(function (p) { return p[1]; });
    var mn = Math.min.apply(null, vs);
    var mx = Math.max.apply(null, vs);
    if (mn === mx) { mx = mn + 1; }
    var pad = (mx - mn) * 0.08;
    mn -= pad;
    mx += pad;
    var x0 = pts[0][0];
    var x1 = pts[pts.length - 1][0];
    var sx = function (yr) { return 2 + (x1 === x0 ? 0 : (yr - x0) / (x1 - x0) * (W - 6)); };
    var sy = function (v) { return 3 + (mx - v) / (mx - mn) * (H - 6); };
    var ctxLike = { x: sx, y: sy };
    var color = opts.color || PALETTE[0];
    var lp = pts[pts.length - 1];
    var out = svgOpen(W, H, ariaFor(ind));
    out += '<path d="' + linePath(pts, ctxLike) + '" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>';
    out += '<circle cx="' + r2(sx(lp[0])) + '" cy="' + r2(sy(lp[1])) + '" r="2.4" fill="' + color + '"/>';
    out += '</svg>';
    el.innerHTML = out;
  }

  window.NDC = {
    line: line,
    area: area,
    bars: bars,
    stackedArea: stackedArea,
    pyramid: pyramid,
    donut: donut,
    spark: spark,
    palette: PALETTE
  };
})();
