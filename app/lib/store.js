/* NusaData — data access layer (window.NDS) over the window.ND data file.
   Views and charts never walk the raw series themselves; they ask here for the
   latest published value, the previous one, the change between them, a value in
   a given year, or the years two indicators share. A "latest" always means the
   last year the source actually publishes — never an extrapolated one. */
(function () {
  'use strict';

  var D = window.ND;
  var byIdMap = {};
  D.ind.forEach(function (ind) { byIdMap[ind.id] = ind; });

  function byId(id) { return byIdMap[id] || null; }

  function topicById(id) {
    for (var i = 0; i < D.topics.length; i++) {
      if (D.topics[i].id === id) return D.topics[i];
    }
    return null;
  }

  function topics() { return D.topics; }

  function all() { return D.ind; }

  function byTopic(topicId) {
    return D.ind.filter(function (ind) { return ind.t === topicId; });
  }

  /* {year, value} of the last published point. */
  function latest(ind) {
    var p = ind.s[ind.s.length - 1];
    return { year: p[0], value: p[1] };
  }

  /* {year, value} of the first published point. */
  function first(ind) {
    var p = ind.s[0];
    return { year: p[0], value: p[1] };
  }

  /* {year, value} of the published point before the latest, or null. */
  function prev(ind) {
    if (ind.s.length < 2) return null;
    var p = ind.s[ind.s.length - 2];
    return { year: p[0], value: p[1] };
  }

  /* Latest vs previous published: {from, to, delta, pct}. */
  function change(ind) {
    var l = latest(ind);
    var p = prev(ind);
    if (!p) return null;
    return {
      from: p,
      to: l,
      delta: l.value - p.value,
      pct: p.value !== 0 ? (l.value - p.value) / Math.abs(p.value) * 100 : null
    };
  }

  /* The published value in an exact year, or null when the source skips it. */
  function atYear(ind, year) {
    for (var i = 0; i < ind.s.length; i++) {
      if (ind.s[i][0] === year) return ind.s[i][1];
    }
    return null;
  }

  /* Published points with from <= year <= to, in source order. */
  function inRange(ind, from, to) {
    return ind.s.filter(function (p) { return p[0] >= from && p[0] <= to; });
  }

  /* Case-insensitive match over indicator names, World Bank codes, ids and
     topic names. */
  function search(query) {
    var q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    return D.ind.filter(function (ind) {
      var t = topicById(ind.t);
      return ind.name.toLowerCase().indexOf(q) >= 0 ||
        ind.code.toLowerCase().indexOf(q) >= 0 ||
        ind.id.toLowerCase().indexOf(q) >= 0 ||
        (t !== null && t.name.toLowerCase().indexOf(q) >= 0);
    });
  }

  /* Sorted years both indicators publish — the only years a fair comparison
     can use. */
  function commonYears(a, b) {
    var seen = {};
    a.s.forEach(function (p) { seen[p[0]] = true; });
    return b.s
      .map(function (p) { return p[0]; })
      .filter(function (y) { return !!seen[y]; })
      .sort(function (x, y) { return x - y; });
  }

  window.NDS = {
    byId: byId,
    topicById: topicById,
    topics: topics,
    all: all,
    byTopic: byTopic,
    latest: latest,
    first: first,
    prev: prev,
    change: change,
    atYear: atYear,
    inRange: inRange,
    search: search,
    commonYears: commonYears
  };
})();
