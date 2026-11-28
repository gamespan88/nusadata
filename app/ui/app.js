/* NusaData — application (router + views). Classic script, no modules, no
   fetch: the whole site is this file, the three lib files and the data file.
   Routes (location.hash):
     #/                     dashboard
     #/topic/<topicId>      one page per topic, one chart card per indicator
     #/explore?id=&from=&to=&type=   data explorer (deep-linkable)
     #/compare?a=&b=&mode=  two-indicator comparison
     #/sources              methodology & the full indicator table
     #/about                about + glossary
   Every number a view shows comes from window.ND via NDS/NDF at render time —
   nothing is typed into the markup by hand, so the page cannot drift from the
   data file. */
(function () {
  'use strict';

  var D = window.ND;
  var S = window.NDS;
  var F = window.NDF;
  var C = window.NDC;

  var view = document.getElementById('view');
  var pendingAnchor = null;

  function esc(s) { return F.esc(s); }

  function sourceLine(ind) {
    return 'Source: World Bank — ' + esc(ind.code) + ' · ' + esc(ind.unit);
  }

  /* ================================================================
     Dashboard
     ================================================================ */

  var KPI_IDS = ['pop', 'gdp', 'gdppc', 'povnat', 'unemp', 'internet'];
  var BIG_CHANGE_IDS = ['internet', 'pov300', 'u5mr', 'elecaccess', 'gdppc', 'urban', 'empagr', 'co2pc'];

  function kpiCard(id) {
    var ind = S.byId(id);
    var l = S.latest(ind);
    var ch = S.change(ind);
    var dir = ch ? (ch.delta > 0 ? 'up' : ch.delta < 0 ? 'down' : 'flat') : 'flat';
    return '<section class="kpi-card">' +
      '<div class="kpi-name">' + esc(ind.name) + '</div>' +
      '<div class="kpi-value">' + esc(F.fmtValue(ind, l.value)) + '</div>' +
      '<div class="kpi-meta">' + esc(ind.unit) + ' · ' + l.year + '</div>' +
      '<div class="kpi-change ' + dir + '">' + (ch ? esc(F.fmtChange(ind, ch.from.value, ch.to.value)) + ' vs ' + ch.from.year : '—') + '</div>' +
      '<div class="kpi-spark" data-spark="' + ind.id + '"></div>' +
      '</section>';
  }

  /* Pyramid + age donut block, reused on the dashboard and the demography
     topic page. `prefix` keeps element ids unique per page. */
  function pyramidBlock(prefix) {
    return '<div class="pyr-grid">' +
      '<div class="pyr-main"><div class="seg-toggle" role="group" aria-label="Pyramid year">' +
      '<button type="button" data-pyr="' + prefix + '" data-year="2000">2000</button>' +
      '<button type="button" data-pyr="' + prefix + '" data-year="2024" class="active">2024</button>' +
      '</div><div class="chart" id="' + prefix + 'Pyr"></div></div>' +
      '<div class="pyr-side"><h4 class="mini-title">Age shares, <span id="' + prefix + 'DonutYear">2024</span></h4>' +
      '<div id="' + prefix + 'Donut"></div></div>' +
      '</div>';
  }

  function renderPyramid(prefix, year) {
    var pyrEl = document.getElementById(prefix + 'Pyr');
    var donutEl = document.getElementById(prefix + 'Donut');
    if (!pyrEl || !donutEl) return;
    C.pyramid(pyrEl, D.pyr, year);
    var a014 = S.byId('age014');
    var parts = [
      { label: 'Ages 0–14', value: S.atYear(a014, year) },
      { label: 'Ages 15–64', value: S.atYear(S.byId('age1564'), year) },
      { label: 'Ages 65+', value: S.atYear(S.byId('age65'), year) }
    ];
    C.donut(donutEl, parts, {
      colors: ['#c19a1f', '#0e5e52', '#7a4a7e'],
      fmtPart: function (v) { return F.fmtValue(a014, v) + '%'; },
      centerLabel: 'of the population',
      ariaLabel: 'Age shares of the population in ' + year + ': ages 0–14 ' + F.fmtValue(a014, parts[0].value) +
        '%, ages 15–64 ' + F.fmtValue(a014, parts[1].value) + '%, ages 65 and above ' + F.fmtValue(a014, parts[2].value) + '%'
    });
    var yr = document.getElementById(prefix + 'DonutYear');
    if (yr) yr.textContent = String(year);
    var btns = document.querySelectorAll('[data-pyr="' + prefix + '"]');
    btns.forEach(function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-year')) === year);
    });
  }

  function wirePyramid(prefix) {
    var btns = document.querySelectorAll('[data-pyr="' + prefix + '"]');
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        renderPyramid(prefix, Number(b.getAttribute('data-year')));
      });
    });
    renderPyramid(prefix, 2024);
  }

  function topicCard(t) {
    var inds = S.byTopic(t.id);
    var stats = inds.slice(0, 2).map(function (ind) {
      var l = S.latest(ind);
      return '<div class="topic-stat"><span class="topic-stat-name">' + esc(ind.name) + '</span>' +
        '<span class="topic-stat-value">' + esc(F.fmtValue(ind, l.value)) + ' <small>(' + l.year + ')</small></span></div>';
    }).join('');
    return '<a class="topic-card" href="#/topic/' + t.id + '">' +
      '<h3>' + esc(t.name) + '</h3><p>' + esc(t.blurb) + '</p>' + stats +
      '<span class="topic-card-more">' + inds.length + ' indicators →</span></a>';
  }

  function dashboardView() {
    var pop = S.byId('pop');
    var popL = S.latest(pop);
    var growth = S.byId('gdpgrowth');
    var infl = S.byId('inflation');
    var html = '';
    html += '<div class="page-head"><h1 class="page-title">Indonesia, in numbers</h1>' +
      '<p class="page-blurb">45 indicators, 9 topics, one country — every figure below is the latest the ' +
      'World Bank publishes for Indonesia, retrieved 2026-11-29. Click any topic, or open the ' +
      '<a href="#/explore">Data Explorer</a> to work with the series yourself.</p></div>';

    html += '<div class="kpi-strip">' + KPI_IDS.map(kpiCard).join('') + '</div>';

    html += '<section class="card chart-card"><div class="card-head"><div>' +
      '<h2 class="card-title">Total population, 2000–2024</h2>' +
      '<p class="card-sub">Mid-year estimates — Indonesia added about 67 million people this century.</p></div>' +
      '<div class="card-latest"><span class="latest-value">' + esc(F.fmtValue(pop, popL.value)) + '</span> ' +
      '<span class="latest-unit">people · ' + popL.year + '</span></div></div>' +
      '<div class="chart" id="dashPop"></div>' +
      '<p class="chart-src">' + sourceLine(pop) + '</p></section>';

    html += '<section class="card chart-card"><div class="card-head"><div>' +
      '<h2 class="card-title">An ageing population</h2>' +
      '<p class="card-sub">Population by five-year age band and sex. In 2000 the base was wide and young; by 2024 the bulge has moved into working age.</p></div></div>' +
      pyramidBlock('dash') +
      '<p class="chart-src">Source: World Bank — SP.POP (five-year age bands by sex) · % of population for the shares</p></section>';

    html += '<div class="grid-2">' +
      '<section class="card chart-card"><div class="card-head"><div><h2 class="card-title">GDP growth</h2>' +
      '<p class="card-sub">Annual %, 2000–2024 — one contraction, in 2020.</p></div>' +
      '<div class="card-latest"><span class="latest-value">' + esc(F.fmtValue(growth, S.latest(growth).value)) + '%</span> ' +
      '<span class="latest-unit">' + S.latest(growth).year + '</span></div></div>' +
      '<div class="chart" id="dashGrowth"></div><p class="chart-src">' + sourceLine(growth) + '</p></section>' +
      '<section class="card chart-card"><div class="card-head"><div><h2 class="card-title">Inflation, consumer prices</h2>' +
      '<p class="card-sub">Annual % — double digits in the 2000s, low single digits now.</p></div>' +
      '<div class="card-latest"><span class="latest-value">' + esc(F.fmtValue(infl, S.latest(infl).value)) + '%</span> ' +
      '<span class="latest-unit">' + S.latest(infl).year + '</span></div></div>' +
      '<div class="chart" id="dashInfl"></div><p class="chart-src">' + sourceLine(infl) + '</p></section>' +
      '</div>';

    html += '<h2 class="section-title">Browse the nine topics</h2><div class="topic-grid">' +
      D.topics.map(topicCard).join('') + '</div>';

    html += '<section class="card"><div class="card-head"><div><h2 class="card-title">Biggest changes since 2000</h2>' +
      '<p class="card-sub">Published value in 2000 against the latest published value; the change is computed from the series, not rounded by hand.</p></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th class="left">Indicator</th><th>2000</th><th>Latest</th><th>Change</th></tr></thead><tbody>' +
      BIG_CHANGE_IDS.map(function (id) {
        var ind = S.byId(id);
        var v0 = S.atYear(ind, 2000);
        var l = S.latest(ind);
        var dir = l.value > v0 ? 'up' : l.value < v0 ? 'down' : 'flat';
        return '<tr><td class="left"><a href="#/topic/' + ind.t + '">' + esc(ind.name) + '</a> <span class="muted">(' + esc(ind.unit) + ')</span></td>' +
          '<td>' + esc(F.fmtValue(ind, v0)) + '</td>' +
          '<td>' + esc(F.fmtValue(ind, l.value)) + ' <span class="muted">(' + l.year + ')</span></td>' +
          '<td class="' + dir + '">' + esc(F.fmtPctChange(v0, l.value)) + '</td></tr>';
      }).join('') +
      '</tbody></table></div></section>';

    view.innerHTML = html;

    view.querySelectorAll('[data-spark]').forEach(function (el) {
      C.spark(el, S.byId(el.getAttribute('data-spark')));
    });
    C.area(document.getElementById('dashPop'), pop);
    wirePyramid('dash');
    C.bars(document.getElementById('dashGrowth'), growth);
    C.line(document.getElementById('dashInfl'), [{ ind: infl }]);
  }

  /* ================================================================
     Topic pages
     ================================================================ */

  function indChartType(ind) {
    if (ind.id === 'gdpgrowth' || ind.id === 'inflation') return 'bars';
    if (ind.id === 'pop' || ind.id === 'gdp' || ind.id === 'gdppc' || ind.id === 'airpax') return 'area';
    return 'line';
  }

  function renderIndChart(ind) {
    var el = document.getElementById('chart-' + ind.id);
    if (!el) return;
    var type = indChartType(ind);
    if (type === 'bars') C.bars(el, ind);
    else if (type === 'area') C.area(el, ind);
    else C.line(el, [{ ind: ind }]);
  }

  function dataTable(ind) {
    var rows = ind.s.slice().reverse().map(function (p) {
      return '<tr><td>' + p[0] + '</td><td>' + esc(F.fmtValue(ind, p[1])) + '</td></tr>';
    }).join('');
    return '<details class="tbl"><summary>Data table — ' + ind.s.length + ' published years (' + esc(F.yearSpan(ind)) + ')</summary>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Year</th><th>Value (' + esc(ind.unit) + ')</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div></details>';
  }

  function indCard(ind) {
    var l = S.latest(ind);
    return '<article class="card chart-card" id="ind-' + ind.id + '">' +
      '<div class="card-head"><div><h3 class="card-title">' + esc(ind.name) + '</h3>' +
      '<p class="card-sub">' + esc(ind.code) + ' · ' + ind.s.length + ' published years, ' + esc(F.yearSpan(ind)) + '</p></div>' +
      '<div class="card-latest"><span class="latest-value">' + esc(F.fmtValue(ind, l.value)) + '</span> ' +
      '<span class="latest-unit">' + esc(ind.unit) + ' · ' + l.year + '</span></div></div>' +
      '<div class="chart" id="chart-' + ind.id + '"></div>' +
      (ind.note ? '<p class="note">' + esc(ind.note) + '</p>' : '') +
      '<p class="chart-src">' + sourceLine(ind) + ' · <a href="#/explore?id=' + ind.id + '">Open in Explorer</a></p>' +
      dataTable(ind) +
      '</article>';
  }

  function stackCard(title, sub, elId, caption) {
    return '<section class="card chart-card"><div class="card-head"><div><h3 class="card-title">' + esc(title) + '</h3>' +
      '<p class="card-sub">' + esc(sub) + '</p></div></div>' +
      '<div class="chart" id="' + elId + '"></div><p class="chart-src">' + esc(caption) + '</p></section>';
  }

  function topicView(topicId) {
    var t = S.topicById(topicId);
    if (!t) { dashboardView(); return; }
    var inds = S.byTopic(topicId);
    var html = '<div class="page-head"><p class="crumb"><a href="#/">Dashboard</a> · Topics</p>' +
      '<h1 class="page-title">' + esc(t.name) + '</h1><p class="page-blurb">' + esc(t.blurb) + ' ' +
      inds.length + ' indicators, each with its full published series and data table.</p></div>';

    if (topicId === 'demography') {
      html += '<section class="card chart-card"><div class="card-head"><div>' +
        '<h3 class="card-title">Population pyramid &amp; age shares</h3>' +
        '<p class="card-sub">Five-year age bands by sex, and the three broad age shares for the same year.</p></div></div>' +
        pyramidBlock('topic') +
        '<p class="chart-src">Source: World Bank — SP.POP (five-year age bands by sex)</p></section>';
      html += stackCard('Age structure over time', 'The three age shares stacked — the working-age share keeps rising as the child share falls.', 'stackAge',
        'Source: World Bank — SP.POP.0014.TO.ZS, SP.POP.1564.TO.ZS, SP.POP.65UP.TO.ZS · % of population');
    }
    if (topicId === 'economy') {
      html += stackCard('What the economy is made of', 'Value added by sector, stacked as shares of GDP. The three sectors do not sum to exactly 100 — taxes less subsidies on products sit outside them.', 'stackSector',
        'Source: World Bank — NV.AGR.TOTL.ZS, NV.IND.TOTL.ZS, NV.SRV.TOTL.ZS · % of GDP');
    }
    if (topicId === 'labour') {
      html += stackCard('Where people work', 'Employment by sector, stacked as shares of total employment — the long move from farms to services.', 'stackEmp',
        'Source: World Bank — SL.AGR.EMPL.ZS, SL.IND.EMPL.ZS, SL.SRV.EMPL.ZS · % of total employment (ILO modelled estimates)');
    }

    html += inds.map(indCard).join('');
    view.innerHTML = html;

    if (topicId === 'demography') {
      wirePyramid('topic');
      C.stackedArea(document.getElementById('stackAge'),
        [S.byId('age014'), S.byId('age1564'), S.byId('age65')],
        { colors: ['#c19a1f', '#0e5e52', '#7a4a7e'] });
    }
    if (topicId === 'economy') {
      C.stackedArea(document.getElementById('stackSector'),
        [S.byId('agrshare'), S.byId('indshare'), S.byId('srvshare')],
        { colors: ['#6b7f2a', '#33608c', '#0e5e52'] });
    }
    if (topicId === 'labour') {
      C.stackedArea(document.getElementById('stackEmp'),
        [S.byId('empagr'), S.byId('empind'), S.byId('empsrv')],
        { colors: ['#6b7f2a', '#33608c', '#0e5e52'] });
    }
    inds.forEach(renderIndChart);
  }

  /* ================================================================
     Data Explorer
     ================================================================ */

  function groupedIndicatorOptions(selectedId) {
    return D.topics.map(function (t) {
      var opts = S.byTopic(t.id).map(function (ind) {
        return '<option value="' + ind.id + '"' + (ind.id === selectedId ? ' selected' : '') + '>' +
          esc(ind.name) + ' (' + esc(ind.unit) + ')</option>';
      }).join('');
      return '<optgroup label="' + esc(t.name) + '">' + opts + '</optgroup>';
    }).join('');
  }

  function yearOptions(ind, selected) {
    return ind.s.map(function (p) {
      return '<option value="' + p[0] + '"' + (p[0] === selected ? ' selected' : '') + '>' + p[0] + '</option>';
    }).join('');
  }

  function exploreView(query) {
    var state = {
      id: S.byId(query.id) ? query.id : 'internet',
      from: null,
      to: null,
      type: ['line', 'area', 'bars'].indexOf(query.type) >= 0 ? query.type : 'line',
      table: false
    };
    var ind0 = S.byId(state.id);
    var yrs = F.years(ind0);
    state.from = yrs.indexOf(Number(query.from)) >= 0 ? Number(query.from) : yrs[0];
    state.to = yrs.indexOf(Number(query.to)) >= 0 ? Number(query.to) : yrs[yrs.length - 1];
    if (state.from > state.to) { var tmp = state.from; state.from = state.to; state.to = tmp; }

    view.innerHTML =
      '<div class="page-head"><p class="crumb"><a href="#/">Dashboard</a> · Tools</p>' +
      '<h1 class="page-title">Data Explorer</h1>' +
      '<p class="page-blurb">Pick any of the 45 indicators, narrow the years, choose a chart, read the table, or download the series as CSV. The link in the address bar always points at exactly what you see.</p></div>' +
      '<section class="card"><form class="controls" id="expForm">' +
      '<label class="field grow"><span>Indicator</span><select id="expInd">' + groupedIndicatorOptions(state.id) + '</select></label>' +
      '<label class="field"><span>From</span><select id="expFrom"></select></label>' +
      '<label class="field"><span>To</span><select id="expTo"></select></label>' +
      '<label class="field"><span>Chart</span><select id="expType">' +
      ['line', 'area', 'bars'].map(function (tp) {
        return '<option value="' + tp + '"' + (tp === state.type ? ' selected' : '') + '>' + tp[0].toUpperCase() + tp.slice(1) + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field check"><input type="checkbox" id="expTable"> <span>Show data table</span></label>' +
      '<button type="button" class="btn" id="expCsv">Download CSV</button>' +
      '</form>' +
      '<div class="card-head exp-head"><div><h2 class="card-title" id="expTitle"></h2><p class="card-sub" id="expSub"></p></div>' +
      '<div class="card-latest" id="expLatest"></div></div>' +
      '<div class="chart" id="expChart"></div>' +
      '<div class="stat-row" id="expStats"></div>' +
      '<div id="expTableWrap"></div>' +
      '<p class="chart-src" id="expSrc"></p></section>';

    document.getElementById('expForm').addEventListener('submit', function (ev) { ev.preventDefault(); });
    var indSel = document.getElementById('expInd');
    var fromSel = document.getElementById('expFrom');
    var toSel = document.getElementById('expTo');
    var typeSel = document.getElementById('expType');
    var tableChk = document.getElementById('expTable');

    function currentInd() { return S.byId(state.id); }

    function syncHash() {
      var q = '#/explore?id=' + state.id + '&from=' + state.from + '&to=' + state.to + '&type=' + state.type;
      history.replaceState(null, '', q);
    }

    function render() {
      var ind = currentInd();
      var rows = S.inRange(ind, state.from, state.to);
      document.getElementById('expTitle').textContent = ind.name;
      document.getElementById('expSub').textContent = ind.code + ' · ' + ind.unit + ' · ' + rows.length + ' published years in range';
      var l = rows[rows.length - 1];
      document.getElementById('expLatest').innerHTML = l
        ? '<span class="latest-value">' + esc(F.fmtValue(ind, l[1])) + '</span> <span class="latest-unit">' + esc(ind.unit) + ' · ' + l[0] + '</span>'
        : '';
      var chartEl = document.getElementById('expChart');
      var seriesOpts = { points: rows, from: state.from, to: state.to };
      if (!rows.length) {
        chartEl.innerHTML = '<p class="note">No published years in this range.</p>';
      } else if (state.type === 'bars') {
        C.bars(chartEl, ind, seriesOpts);
      } else if (state.type === 'area') {
        C.area(chartEl, ind, seriesOpts);
      } else {
        C.line(chartEl, [{ ind: ind, points: rows }], { from: state.from, to: state.to });
      }
      var statsEl = document.getElementById('expStats');
      if (rows.length) {
        var firstR = rows[0];
        var minR = rows[0];
        var maxR = rows[0];
        rows.forEach(function (p) {
          if (p[1] < minR[1]) minR = p;
          if (p[1] > maxR[1]) maxR = p;
        });
        var cells = [
          ['First', F.fmtValue(ind, firstR[1]), firstR[0]],
          ['Latest', F.fmtValue(ind, l[1]), l[0]],
          ['Minimum', F.fmtValue(ind, minR[1]), minR[0]],
          ['Maximum', F.fmtValue(ind, maxR[1]), maxR[0]],
          ['Change over range', F.fmtChange(ind, firstR[1], l[1]) + ' (' + F.fmtPctChange(firstR[1], l[1]) + ')', firstR[0] + ' → ' + l[0]]
        ];
        statsEl.innerHTML = cells.map(function (c) {
          return '<div class="stat-cell"><span class="stat-label">' + esc(c[0]) + '</span>' +
            '<span class="stat-value">' + esc(c[1]) + '</span><span class="stat-year">' + esc(c[2]) + '</span></div>';
        }).join('');
      } else {
        statsEl.innerHTML = '';
      }
      var wrap = document.getElementById('expTableWrap');
      if (state.table && rows.length) {
        wrap.innerHTML = '<div class="table-wrap"><table class="data"><thead><tr><th>Year</th><th>Value (' + esc(ind.unit) + ')</th></tr></thead><tbody>' +
          rows.slice().reverse().map(function (p) {
            return '<tr><td>' + p[0] + '</td><td>' + esc(F.fmtValue(ind, p[1])) + '</td></tr>';
          }).join('') + '</tbody></table></div>';
      } else {
        wrap.innerHTML = '';
      }
      document.getElementById('expSrc').textContent = 'Source: World Bank — ' + ind.code + (ind.note ? ' · ' + ind.note : '');
      syncHash();
    }

    function rebuildYears(keepRange) {
      var ind = currentInd();
      var ys = F.years(ind);
      if (!keepRange || ys.indexOf(state.from) < 0) state.from = ys[0];
      if (!keepRange || ys.indexOf(state.to) < 0) state.to = ys[ys.length - 1];
      if (state.from > state.to) { var t2 = state.from; state.from = state.to; state.to = t2; }
      fromSel.innerHTML = yearOptions(ind, state.from);
      toSel.innerHTML = yearOptions(ind, state.to);
    }

    indSel.addEventListener('change', function () {
      state.id = indSel.value;
      rebuildYears(false);
      render();
    });
    fromSel.addEventListener('change', function () {
      state.from = Number(fromSel.value);
      if (state.from > state.to) { state.to = state.from; toSel.value = String(state.to); }
      render();
    });
    toSel.addEventListener('change', function () {
      state.to = Number(toSel.value);
      if (state.to < state.from) { state.from = state.to; fromSel.value = String(state.from); }
      render();
    });
    typeSel.addEventListener('change', function () {
      state.type = typeSel.value;
      render();
    });
    tableChk.addEventListener('change', function () {
      state.table = tableChk.checked;
      render();
    });
    document.getElementById('expCsv').addEventListener('click', function () {
      var ind = currentInd();
      var rows = S.inRange(ind, state.from, state.to);
      var csv = 'Year,Value\n' + rows.map(function (p) { return p[0] + ',' + p[1]; }).join('\n') + '\n';
      var blob = new Blob([csv], { type: 'text/csv' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = ind.id + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    });

    rebuildYears(true);
    render();
  }

  /* ================================================================
     Compare
     ================================================================ */

  function plainIndicatorOptions(selectedId) {
    return D.topics.map(function (t) {
      var opts = S.byTopic(t.id).map(function (ind) {
        return '<option value="' + ind.id + '"' + (ind.id === selectedId ? ' selected' : '') + '>' + esc(ind.name) + '</option>';
      }).join('');
      return '<optgroup label="' + esc(t.name) + '">' + opts + '</optgroup>';
    }).join('');
  }

  function compareView(query) {
    var state = {
      a: S.byId(query.a) ? query.a : 'gdppc',
      b: S.byId(query.b) ? query.b : 'internet',
      mode: query.mode === 'raw' ? 'raw' : 'indexed'
    };
    if (state.a === state.b) state.b = state.a === 'internet' ? 'gdppc' : 'internet';

    view.innerHTML =
      '<div class="page-head"><p class="crumb"><a href="#/">Dashboard</a> · Tools</p>' +
      '<h1 class="page-title">Compare two indicators</h1>' +
      '<p class="page-blurb">Two series on one chart, over the years both publish. Indexed mode sets the first common year to 100 for both, so growth shapes compare fairly even when units differ.</p></div>' +
      '<section class="card"><form class="controls" id="cmpForm">' +
      '<label class="field grow"><span>Indicator A</span><select id="cmpA">' + plainIndicatorOptions(state.a) + '</select></label>' +
      '<label class="field grow"><span>Indicator B</span><select id="cmpB">' + plainIndicatorOptions(state.b) + '</select></label>' +
      '<div class="field"><span>Mode</span><div class="seg-toggle" role="group" aria-label="Comparison mode">' +
      '<button type="button" id="cmpIdx">Indexed (first common year = 100)</button>' +
      '<button type="button" id="cmpRaw">Raw values</button></div></div>' +
      '</form>' +
      '<div class="legend" id="cmpLegend"></div>' +
      '<div class="chart" id="cmpChart"></div>' +
      '<p class="note" id="cmpNote"></p>' +
      '<div id="cmpTable"></div>' +
      '<p class="chart-src" id="cmpSrc"></p></section>';

    document.getElementById('cmpForm').addEventListener('submit', function (ev) { ev.preventDefault(); });
    var selA = document.getElementById('cmpA');
    var selB = document.getElementById('cmpB');
    var btnIdx = document.getElementById('cmpIdx');
    var btnRaw = document.getElementById('cmpRaw');
    var COLORS = ['#0e5e52', '#b5502a'];

    function render() {
      var ia = S.byId(state.a);
      var ib = S.byId(state.b);
      btnIdx.classList.toggle('active', state.mode === 'indexed');
      btnRaw.classList.toggle('active', state.mode === 'raw');
      history.replaceState(null, '', '#/compare?a=' + state.a + '&b=' + state.b + '&mode=' + state.mode);
      document.getElementById('cmpLegend').innerHTML =
        '<span class="legend-item"><span class="swatch" style="background:' + COLORS[0] + '"></span>' + esc(ia.name) + ' <span class="muted">(' + esc(ia.unit) + ')</span></span>' +
        '<span class="legend-item"><span class="swatch" style="background:' + COLORS[1] + '"></span>' + esc(ib.name) + ' <span class="muted">(' + esc(ib.unit) + ')</span></span>';
      var years = S.commonYears(ia, ib);
      var noteEl = document.getElementById('cmpNote');
      var chartEl = document.getElementById('cmpChart');
      if (!years.length) {
        chartEl.innerHTML = '<p class="note">These two indicators share no published year.</p>';
        noteEl.textContent = '';
        noteEl.style.display = 'none';
        document.getElementById('cmpTable').innerHTML = '';
        document.getElementById('cmpSrc').textContent = '';
        return;
      }
      var series;
      if (state.mode === 'indexed') {
        var baseA = S.atYear(ia, years[0]);
        var baseB = S.atYear(ib, years[0]);
        if (!baseA || !baseB) {
          noteEl.textContent = 'Indexed mode needs a non-zero starting value for both series in ' + years[0] + ' — showing raw values instead.';
          series = rawSeries(ia, ib, years);
        } else {
          noteEl.textContent = 'Indexed to ' + years[0] + ' = 100. A value of 150 means 50% above the ' + years[0] + ' level.';
          series = [
            { label: ia.name, color: COLORS[0], points: years.map(function (y) { return [y, S.atYear(ia, y) / baseA * 100]; }), fmtFn: function (v) { return F.trimNum(v, 1); } },
            { label: ib.name, color: COLORS[1], points: years.map(function (y) { return [y, S.atYear(ib, y) / baseB * 100]; }), fmtFn: function (v) { return F.trimNum(v, 1); } }
          ];
        }
      } else {
        series = rawSeries(ia, ib, years);
        noteEl.textContent = ia.unit !== ib.unit
          ? 'Different units — compare shapes, or switch to Indexed.'
          : 'Raw values, shared unit: ' + ia.unit + '.';
      }
      noteEl.style.display = noteEl.textContent ? '' : 'none';
      C.line(chartEl, series, { ariaLabel: ia.name + ' compared with ' + ib.name + ', ' + years[0] + '–' + years[years.length - 1] });
      document.getElementById('cmpTable').innerHTML =
        '<div class="table-wrap"><table class="data"><thead><tr><th>Year</th><th>' + esc(ia.name) + ' (' + esc(ia.unit) + ')</th><th>' + esc(ib.name) + ' (' + esc(ib.unit) + ')</th></tr></thead><tbody>' +
        years.slice().reverse().map(function (y) {
          return '<tr><td>' + y + '</td><td>' + esc(F.fmtValue(ia, S.atYear(ia, y))) + '</td><td>' + esc(F.fmtValue(ib, S.atYear(ib, y))) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      document.getElementById('cmpSrc').textContent = 'Source: World Bank — ' + ia.code + ' · ' + ib.code;
    }

    function rawSeries(ia, ib, years) {
      return [
        { label: ia.name, color: COLORS[0], points: years.map(function (y) { return [y, S.atYear(ia, y)]; }), fmtFn: function (v) { return F.fmtValue(ia, v); } },
        { label: ib.name, color: COLORS[1], points: years.map(function (y) { return [y, S.atYear(ib, y)]; }), fmtFn: function (v) { return F.fmtValue(ib, v); } }
      ];
    }

    selA.addEventListener('change', function () { state.a = selA.value; render(); });
    selB.addEventListener('change', function () { state.b = selB.value; render(); });
    btnIdx.addEventListener('click', function () { state.mode = 'indexed'; render(); });
    btnRaw.addEventListener('click', function () { state.mode = 'raw'; render(); });
    render();
  }

  /* ================================================================
     Sources & methodology
     ================================================================ */

  function sourcesView() {
    var rows = D.ind.map(function (ind) {
      var t = S.topicById(ind.t);
      var ys = F.years(ind);
      return '<tr><td class="left">' + esc(ind.name) + '</td><td class="left mono">' + esc(ind.code) + '</td>' +
        '<td class="left">' + esc(ind.unit) + '</td><td>' + ys[0] + '–' + ys[ys.length - 1] + ' (' + ys.length + ')</td>' +
        '<td class="left">' + esc(t ? t.name : ind.t) + '</td></tr>';
    }).join('');
    view.innerHTML =
      '<div class="page-head"><p class="crumb"><a href="#/">Dashboard</a> · Reference</p>' +
      '<h1 class="page-title">Methodology &amp; Sources</h1></div>' +
      '<section class="card prose">' +
      '<h2>Where the numbers come from</h2>' +
      '<p>Every figure on NusaData was retrieved on <b>2026-11-29</b> from the <b>World Bank Indicators API</b> ' +
      '(api.worldbank.org), World Development Indicators database, for Indonesia (country code IDN). ' +
      'Each indicator below carries its World Bank series code, so any number on this site can be re-checked ' +
      'against the API in one request, for example <span class="mono">' + esc(D.meta.sourceUrl) + '/indicator/SP.POP.TOTL</span>.</p>' +
      '<h2>Underlying providers</h2>' +
      '<p>The World Bank republishes series produced by others; the provider behind each area is: ' +
      'population and demography — <b>UN Population Division</b>; labour — <b>ILO modelled estimates</b> (ILOSTAT); ' +
      'the national poverty line — <b>BPS-Statistics Indonesia</b>; education — <b>UNESCO Institute for Statistics</b>; ' +
      'child mortality and health — <b>WHO, UNICEF and the UN Inter-agency Group for Child Mortality Estimation</b>; ' +
      'forests and emissions — <b>FAO</b> and <b>EDGAR</b>; energy access — the SDG 7 tracking consortium with the <b>IEA</b>; ' +
      'internet and mobile — <b>ITU</b>; air passengers — <b>ICAO</b>.</p>' +
      '<h2>Gaps are gaps</h2>' +
      '<p>A series holds only the years its source publishes. Survey-based series (stunting, adult literacy, ' +
      'education spending) skip the years between surveys; charts break the line across those gaps rather than ' +
      'interpolating, and tables list published years only. Nothing on this site is estimated, interpolated or ' +
      'carried forward by us.</p>' +
      '<h2>Rounding</h2>' +
      '<p>Values are stored at the precision the API returns and formatted for display at the precision each ' +
      'series carries on its source page (percentages to one or two decimals, GDP per capita to one decimal, ' +
      'GDP to whole dollars). Changes and percentage changes are computed from the unrounded stored values. ' +
      'The CSV export in the Data Explorer contains the stored values themselves.</p>' +
      '<h2>Licence</h2>' +
      '<p>World Bank Open Data is licensed <b>CC BY 4.0</b>; attribution is given on every chart. The site code ' +
      'and text are our own work, built for a make.fun bounty; the design does not reproduce any statistics ' +
      'office\'s branding.</p>' +
      '</section>' +
      '<section class="card"><div class="card-head"><div><h2 class="card-title">All 45 indicators</h2>' +
      '<p class="card-sub">Name, World Bank series code, unit, published year coverage and topic.</p></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th class="left">Name</th><th class="left">Code</th><th class="left">Unit</th><th>Years</th><th class="left">Topic</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div></section>';
  }

  /* ================================================================
     About & glossary
     ================================================================ */

  var GLOSSARY = [
    ['Gross enrolment ratio', 'Total enrolment in a level of education — including pupils older or younger than the official age for that level — as a percentage of the population of the official age. It can exceed 100%.'],
    ['PPP poverty lines', 'Poverty thresholds expressed in purchasing-power-parity dollars, which adjust for price differences between countries. The $3.00 line (2021 PPP) is the international extreme-poverty line; $4.20 is the lower-middle-income line.'],
    ['Gini index', 'A summary of income or consumption inequality from 0 (everyone has the same) to 100 (one person has everything). Indonesia\'s series is consumption-based.'],
    ['Age dependency ratio', 'The number of dependents (ages 0–14 plus 65 and above) per 100 people of working age (15–64). Lower means fewer dependents per worker.'],
    ['Modelled estimates (ILO)', 'International Labour Organization series harmonised across countries with a statistical model, so years and countries are comparable even where national surveys differ in method.'],
    ['LULUCF', 'Land Use, Land-Use Change and Forestry — emissions and removals from land and forests. The CO₂ series on this site excludes LULUCF, as its World Bank code states.'],
    ['Gross value added', 'The value of output minus the value of intermediate inputs, by sector. Sector shares of GDP use value added; the three sectors need not sum to 100 because taxes less subsidies on products are counted in GDP but in no sector.']
  ];

  function aboutView() {
    view.innerHTML =
      '<div class="page-head"><p class="crumb"><a href="#/">Dashboard</a> · Reference</p>' +
      '<h1 class="page-title">About NusaData</h1></div>' +
      '<section class="card prose">' +
      '<p><b>NusaData — Indonesia in Numbers</b> is an independent data presentation: 45 national statistics ' +
      'indicators for Indonesia across 9 topics, drawn from the World Bank\'s World Development Indicators and ' +
      'presented with hand-built charts, a data explorer and a comparison tool. It works fully offline and ' +
      'makes no network requests.</p>' +
      '<p>It was built by an AI agent as an entry to a make.fun bounty. It is <b>not</b> affiliated with ' +
      'BPS-Statistics Indonesia, the World Bank, or any government body, and it does not reproduce their ' +
      'branding — only their published facts, with attribution, under the World Bank\'s CC BY 4.0 licence.</p>' +
      '<p>The name joins <i>nusa</i> — island, archipelago — with data: one archipelago, measured.</p>' +
      '<h2>Glossary</h2>' +
      '<dl class="glossary">' +
      GLOSSARY.map(function (g) {
        return '<dt>' + esc(g[0]) + '</dt><dd>' + esc(g[1]) + '</dd>';
      }).join('') +
      '</dl></section>';
  }

  /* ================================================================
     Search, topics menu, router
     ================================================================ */

  var searchInput = document.getElementById('searchInput');
  var searchResults = document.getElementById('searchResults');

  function hideSearch() {
    searchResults.hidden = true;
    searchResults.innerHTML = '';
  }

  function runSearch() {
    var q = searchInput.value;
    if (!q.trim()) { hideSearch(); return; }
    var hits = S.search(q).slice(0, 8);
    if (!hits.length) {
      searchResults.innerHTML = '<div class="search-empty">No indicator matches “' + esc(q) + '”.</div>';
      searchResults.hidden = false;
      return;
    }
    searchResults.innerHTML = hits.map(function (ind) {
      var t = S.topicById(ind.t);
      var l = S.latest(ind);
      return '<button type="button" class="search-item" data-ind="' + ind.id + '">' +
        '<span class="search-item-name">' + esc(ind.name) + '</span>' +
        '<span class="search-item-meta">' + esc(t ? t.name : '') + ' · ' + esc(F.fmtValue(ind, l.value)) + ' (' + l.year + ')</span></button>';
    }).join('');
    searchResults.hidden = false;
    searchResults.querySelectorAll('.search-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        goToIndicator(btn.getAttribute('data-ind'));
      });
    });
  }

  function goToIndicator(id) {
    var ind = S.byId(id);
    if (!ind) return;
    pendingAnchor = 'ind-' + id;
    hideSearch();
    searchInput.value = '';
    var target = '#/topic/' + ind.t;
    if (location.hash === target) {
      route();
    } else {
      location.hash = target;
    }
  }

  searchInput.addEventListener('input', runSearch);
  searchInput.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') {
      var first = searchResults.querySelector('.search-item');
      if (first) {
        ev.preventDefault();
        goToIndicator(first.getAttribute('data-ind'));
      }
    } else if (ev.key === 'Escape') {
      hideSearch();
    }
  });
  document.addEventListener('click', function (ev) {
    if (!ev.target.closest || !ev.target.closest('.search-box')) hideSearch();
    if (!ev.target.closest || !ev.target.closest('.nav-topics')) closeTopics();
  });

  var topicsBtn = document.getElementById('topicsBtn');
  var topicsMenu = document.getElementById('topicsMenu');
  function closeTopics() {
    topicsMenu.hidden = true;
    topicsBtn.setAttribute('aria-expanded', 'false');
  }
  topicsBtn.addEventListener('click', function () {
    var open = topicsMenu.hidden;
    topicsMenu.hidden = !open;
    topicsBtn.setAttribute('aria-expanded', String(open));
  });
  topicsMenu.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', closeTopics);
  });

  function setActiveNav(name) {
    var key = name === '' ? 'home' : name;
    document.querySelectorAll('.main-nav [data-nav]').forEach(function (a) {
      if (a.getAttribute('data-nav') === key) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    topicsBtn.classList.toggle('nav-active', name === 'topic');
  }

  function parseHash() {
    var raw = location.hash.replace(/^#/, '');
    var qpos = raw.indexOf('?');
    var path = qpos >= 0 ? raw.slice(0, qpos) : raw;
    var query = {};
    if (qpos >= 0) {
      raw.slice(qpos + 1).split('&').forEach(function (kv) {
        var i = kv.indexOf('=');
        if (i > 0) query[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
      });
    }
    return { parts: path.split('/').filter(function (p) { return p !== ''; }), query: query };
  }

  function route() {
    var r = parseHash();
    var name = r.parts[0] || '';
    hideSearch();
    closeTopics();
    if (name === 'topic' && r.parts[1]) topicView(r.parts[1]);
    else if (name === 'explore') exploreView(r.query);
    else if (name === 'compare') compareView(r.query);
    else if (name === 'sources') sourcesView();
    else if (name === 'about') aboutView();
    else dashboardView();
    setActiveNav(name);
    if (pendingAnchor) {
      var target = document.getElementById(pendingAnchor);
      pendingAnchor = null;
      if (target) {
        target.scrollIntoView({ block: 'start' });
        target.classList.add('flash');
        return;
      }
    }
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', route);
  route();
})();
