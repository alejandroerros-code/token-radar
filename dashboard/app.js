// Token Launch Radar — dashboard app (no framework, no network).
// Reads window.RADAR from ../data.js, written by main.ts from the same board.
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R) { document.body.innerHTML = '<p style="padding:40px">Radar data (data.js) did not load.</p>'; return; }

  var rows = R.rows.slice();
  var state = { tab: 'board', sort: 'rank', dir: 1, q: '', cat: '', chain: '', wl: false, selected: null };

  function money(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function pct(v) {
    if (v === null || v === undefined) return '—';
    var s = (v > 0 ? '+' : '') + v.toFixed(1) + '%';
    return '<span class="' + (v > 0 ? 'up' : v < 0 ? 'down' : '') + '">' + s + '</span>';
  }
  function age(a) {
    if (a === null || a === undefined) return '—';
    if (a < 30) return a + 'd';
    if (a < 365) return Math.round(a / 30) + 'mo';
    return (a / 365).toFixed(1) + 'y';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---- header stats ---- */
  var top = rows[0];
  document.getElementById('asof').textContent = R.as_of;
  document.getElementById('stats').innerHTML =
    stat(rows.length, 'protocols ranked') +
    stat(R.watchlist_size + ' / ' + R.watchlist_size, 'watchlist covered') +
    stat(R.set_aside_size, 'set aside, with reasons') +
    stat(money(top ? top.implied_value_usd : 0), 'top implied value') +
    stat('x' + R.global_multiple.toFixed(2), 'median mcap / TVL');
  function stat(b, label) { return '<div class="stat"><b>' + esc(b) + '</b><span>' + esc(label) + '</span></div>'; }

  /* ---- filter controls ---- */
  var catSel = document.getElementById('cat');
  var chainSel = document.getElementById('chain');
  var cats = {}, chains = {};
  rows.forEach(function (r) { if (r.category) cats[r.category] = 1; r.chains.forEach(function (c) { chains[c] = 1; }); });
  Object.keys(cats).sort().forEach(function (c) { catSel.add(new Option(c, c)); });
  Object.keys(chains).sort().forEach(function (c) { chainSel.add(new Option(c, c)); });

  /* ---- tabs ---- */
  var tabs = document.querySelectorAll('#tabs button');
  function showTab(name) {
    state.tab = name;
    tabs.forEach(function (b) { b.classList.toggle('active', b.dataset.tab === name); });
    ['board', 'live', 'setaside', 'model'].forEach(function (t) {
      document.getElementById('tab-' + t).hidden = t !== name;
    });
    if (name === 'live') renderLive();
    if (name === 'setaside') renderSetAside();
    if (name === 'model') renderModel();
  }
  tabs.forEach(function (b) { b.addEventListener('click', function () { showTab(b.dataset.tab); }); });

  /* ---- board table ---- */
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return rows.filter(function (r) {
      if (state.wl && !r.watchlist) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function sorted(list) {
    var k = state.sort, d = state.dir;
    return list.slice().sort(function (a, b) {
      var va = a[k], vb = b[k];
      if (Array.isArray(va)) va = va.join(', ');
      if (Array.isArray(vb)) vb = vb.join(', ');
      if (va === null || va === undefined) va = k === 'change_7d' ? -9999 : '';
      if (vb === null || vb === undefined) vb = k === 'change_7d' ? -9999 : '';
      if (typeof va === 'string') return va.localeCompare(vb) * d;
      return (va - vb) * d;
    });
  }
  function renderBoard() {
    var list = sorted(filtered());
    document.getElementById('count').textContent = list.length + ' of ' + rows.length + ' shown';
    var html = list.map(function (r) {
      var mult = r.tvl_usd > 0 ? r.implied_value_usd / r.tvl_usd : 0;
      return '<tr data-slug="' + esc(r.slug) + '" class="' + (state.selected === r.slug ? 'selected' : '') + '">' +
        '<td>' + r.rank + '</td>' +
        '<td><strong>' + esc(r.name) + '</strong>' + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '') +
        '<span class="sub">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(r.chains.slice(0, 2).join(', ') || '—') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + age(r.age_days) + '</td>' +
        '<td class="num"><strong>' + money(r.implied_value_usd) + '</strong></td>' +
        '<td class="num">' + mult.toFixed(2) + 'x</td></tr>';
    }).join('');
    document.getElementById('rows').innerHTML = html || '<tr><td colspan="9">No protocols match this filter.</td></tr>';
    document.querySelectorAll('#rows tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () { select(tr.dataset.slug, true); });
    });
  }
  document.querySelectorAll('#board th[data-sort]').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.dataset.sort;
      if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = k === 'name' || k === 'category' || k === 'chains' ? 1 : -1; }
      renderBoard();
    });
  });
  document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; renderBoard(); });
  catSel.addEventListener('change', function (e) { state.cat = e.target.value; renderBoard(); });
  chainSel.addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); });
  document.getElementById('wl').addEventListener('change', function (e) { state.wl = e.target.checked; renderBoard(); });

  /* ---- detail view ---- */
  function select(slug, scroll) {
    state.selected = slug;
    var r = rows.find(function (x) { return x.slug === slug; });
    var box = document.getElementById('detail');
    if (!r) { box.hidden = true; renderBoard(); return; }
    var mult = r.tvl_usd > 0 ? r.implied_value_usd / r.tvl_usd : 0;
    var multLabel = r.multiple_source === 'category'
      ? 'category multiple (median mcap / TVL of launched ' + esc(r.category || 'uncategorized') + ')'
      : 'global multiple (too few launched ' + esc(r.category || 'uncategorized') + ' to price the category)';
    var steps = (r.farm_steps || []).map(function (s, i) {
      return '<li><b>Step ' + (i + 1) + '.</b> ' + esc(s) + '</li>';
    }).join('');
    box.innerHTML =
      '<h2>#' + r.rank + ' &nbsp;' + esc(r.name) + ' <span class="sub">' + esc(r.slug) + (r.watchlist ? ' &middot; on the watchlist' : '') + '</span></h2>' +
      '<p class="meta">' + esc(r.category || 'Uncategorized') + ' &middot; ' + esc(r.chains.join(', ') || 'no chain listed') +
      ' &middot; tracked since ' + esc(r.listed_at || 'unknown') + ' &middot; records no token</p>' +
      '<div class="breakdown">' +
      '<div><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div><b>x' + r.category_multiple.toFixed(2) + '</b><span>' + multLabel + '</span></div>' +
      '<div><b>x' + r.growth_multiplier.toFixed(2) + '</b><span>growth multiplier (' + pct(r.change_7d) + ' over 7 days)</span></div>' +
      '<div><b>x' + r.maturity_multiplier.toFixed(2) + '</b><span>maturity multiplier (' + age(r.age_days) + ' with no token)</span></div>' +
      '<div><b>' + money(r.implied_value_usd) + '</b><span>implied value &middot; ' + mult.toFixed(2) + 'x TVL</span></div>' +
      '</div>' +
      '<h3>Farm plan &mdash; six steps</h3><ol>' + steps + '</ol>' +
      '<p class="hint">The implied value is this entry\u2019s own claim from the snapshot\u2019s figures. The plan is general DeFi actions with stated costs and times, not advice and not a promise of any airdrop.</p>';
    box.hidden = false;
    renderBoard();
    if (scroll) box.scrollIntoView({ block: 'nearest' });
  }

  /* ---- live / set-aside / model tabs ---- */
  function renderLive() {
    document.getElementById('liveRows').innerHTML = R.live.map(function (p) {
      return '<tr><td><strong>' + esc(p.name) + '</strong><span class="sub">' + esc(p.slug) + '</span></td>' +
        '<td>' + esc(p.category || '—') + '</td><td>' + esc(p.chains.slice(0, 2).join(', ') || '—') + '</td>' +
        '<td class="num">' + money(p.tvl_usd) + '</td><td class="num"><strong>' + money(p.mcap_usd) + '</strong></td>' +
        '<td class="num">' + pct(p.change_7d) + '</td></tr>';
    }).join('');
  }
  function renderSetAside() {
    document.getElementById('setAsideRows').innerHTML = R.set_aside.map(function (p) {
      return '<tr><td><strong>' + esc(p.name) + '</strong><span class="sub">' + esc(p.slug) + '</span></td>' +
        '<td>' + esc(p.category || '—') + '</td><td class="num">' + money(p.tvl_usd) + '</td>' +
        '<td>' + esc(p.reason) + '</td></tr>';
    }).join('');
  }
  function renderModel() {
    var entries = Object.entries(R.category_multiples).sort(function (a, b) { return b[1] - a[1]; });
    document.getElementById('multRows').innerHTML = entries.map(function (e) {
      return '<tr><td>' + esc(e[0]) + '</td><td class="num">x' + e[1].toFixed(2) + '</td></tr>';
    }).join('') + '<tr><td><strong>All other categories (global median)</strong></td><td class="num"><strong>x' + R.global_multiple.toFixed(2) + '</strong></td></tr>';
  }

  /* ---- deep links: #detail=<slug>, #cat=<category>, #q=<text>, #tab=<name> ---- */
  function fromHash() {
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    h.split('&').forEach(function (part) {
      var kv = part.split('=');
      var k = decodeURIComponent(kv[0] || ''), v = decodeURIComponent(kv[1] || '');
      if (k === 'tab') showTab(v);
      if (k === 'cat' && v) { state.cat = v; catSel.value = v; }
      if (k === 'q' && v) { state.q = v; document.getElementById('q').value = v; }
      if (k === 'detail' && v) state.selected = v;
    });
    renderBoard();
    if (state.selected) select(state.selected, false);
  }

  renderBoard();
  fromHash();
})();
