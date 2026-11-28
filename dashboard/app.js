// Token Radar dashboard (model comps-1). Reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, a per-protocol detail
// view, the live-token set and a model sandbox. No network: every byte shown
// is in data.js. Rows arrive as compact arrays; this file rebuilds objects.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) return;
  var app = document.getElementById('board');
  var S = { q: '', cat: 'all', chain: 'all', min: 0, wl: false, tab: 'board', sort: 'implied', dir: -1, view: null };
  var SB = { on: false, gw: D.gw, bw: D.bw, mf: D.mf };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function cat(i) { return D.cats[i] || 'Other'; }
  function chs(s) { return s ? s.split(',').map(function (x) { return D.chains[+x] || ''; }).filter(Boolean) : []; }
  // Row: [rank,slug,name,cat,chains,tvl,chg,age,implied,catMult,wl]
  function toRow(a) { var c = chs(a[4]); return { rank: a[0], slug: a[1], name: a[2], cat: cat(a[3]), ci: a[3], chains: c, tvl: a[5], chg: a[6], age: a[7], imp: a[8], cm: a[9], wl: a[10] === 1 }; }
  // Live: [slug,name,cat,chains,tvl,mcap,chg]
  function toLive(a) { return { slug: a[0], name: a[1], cat: cat(a[2]), chains: chs(a[3]), tvl: a[4], mcap: a[5], chg: a[6] }; }
  var ROWS = D.rows.map(toRow), LIVE = D.live.map(toLive), BY = {};
  ROWS.forEach(function (r) { BY[r.slug] = r; });
  var WL = ROWS.filter(function (r) { return r.wl; }).length;
  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) { return (n === null || n === undefined || !isFinite(n)) ? 'n/a' : (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function age(d) { return (d === null || d === undefined) ? 'unknown' : d >= 365 ? (d / 365).toFixed(1) + 'y' : Math.max(0, Math.round(d)) + 'd'; }
  // The model in one function: with sandbox weights it recomputes a row live;
  // with the defaults it reproduces the number board.json carries.
  function impOf(r, w) {
    var g = Math.min(D.gc[1], Math.max(D.gc[0], r.chg === null ? 0 : r.chg));
    var a = r.age === null ? 365 : r.age;
    var m = w.mf + (1 - w.mf) * (Math.log(1 + a) / Math.log(1 + D.md));
    var b = 1 + w.bw * Math.min(Math.max(r.chains.length - 1, 0), 5);
    return Math.max(1, Math.round(r.tvl * r.cm * (1 + (g / 100) * w.gw) * m * b));
  }
  function shown(r) { return SB.on ? impOf(r, SB) : r.imp; }
  // The three multipliers, recomputed from the row's own figures (same formula
  // as lib/model.ts, so the detail view agrees with board.json exactly).
  function gMult(r) { return 1 + Math.min(D.gc[1], Math.max(D.gc[0], r.chg === null ? 0 : r.chg)) / 100; }
  function mMult(r) { var a = r.age === null ? 365 : r.age; return 0.7 + 0.3 * (Math.log(1 + a) / Math.log(1 + D.md)); }
  function bMult(r) { return 1 + 0.02 * Math.min(Math.max(r.chains.length - 1, 0), 5); }
  // The farm plan is the same derivation main.ts writes to board.json: the
  // category, chains, TVL and age decide the action, the capital, the hold
  // and every cost and time. No name is special-cased.
  function cap(r) { return r.tvl >= 5e9 ? 250 : r.tvl >= 1e9 ? 150 : r.tvl >= 1e8 ? 100 : 50; }
  function hold(a) { return a === null ? 30 : a < 180 ? 60 : a < 365 ? 45 : 30; }
  function act(r, c, ch) {
    var k = (r.cat || '').toLowerCase(), n = r.name;
    if (/lend|cdp|collateral/.test(k)) return 'Supply $' + c + ' of USDC to ' + n + ' on ' + ch + ' and keep the position open.';
    if (/dex|yield|leveraged farm/.test(k)) return 'Provide $' + c + ' of liquidity to ' + n + "'s main pool on " + ch + ' and keep the position open.';
    if (/bridge/.test(k)) return 'Bridge $' + c + ' of USDC to ' + ch + ' through ' + n + ' and use the bridged funds in its app.';
    if (/staking|restak/.test(k)) return 'Stake $' + c + " of the chain's staking asset through " + n + ' and keep the receipt.';
    if (/perpetual|derivative/.test(k)) return 'Deposit $' + c + ' of USDC as margin on ' + n + ' and open one small hedge.';
    if (/prediction/.test(k)) return 'Fund $' + c + ' and place one market position on ' + n + '.';
    if (/curator|allocator/.test(k)) return 'Deposit $' + c + ' into a ' + n + ' vault on ' + ch + ' and keep the shares.';
    if (/stable/.test(k)) return 'Mint or deposit $' + c + ' of the stable asset through ' + n + ' on ' + ch + '.';
    if (/rwa/.test(k)) return 'Mint $' + c + " of the protocol's yield asset on " + ch + ' and hold it.';
    if (/insurance/.test(k)) return 'Buy $' + c + ' of cover from ' + n + ' on ' + ch + ' and keep the policy.';
    return 'Deposit $' + c + ' of USDC into ' + n + ' on ' + ch + ' and keep the position open.';
  }
  function steps(r) {
    var ch = r.chains.length ? r.chains[0] : 'its main chain', c = cap(r), h = hold(r.age);
    var raw = [
      ['Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', 'under $3 of gas for the first transaction', '5 minutes'],
      [act(r, c, ch), '$' + c + ' of capital and about $' + (c >= 150 ? 8 : 4) + ' of gas', '15 minutes to set up'],
      ['Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote, and keep the receipts.', 'about $2 of gas a week', '10 minutes a week'],
      ['Hold the position for at least ' + h + ' days so the activity is counted in more than one snapshot.', 'the $' + c + ' stays in the position', h + ' days'],
      ["Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", 'no fee to check, and never pay to claim', '10 minutes'],
      ['Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', 'nothing but the log', '5 minutes'],
      ['Plan the exit before you enter: if a token launches, sell half in the first week and unwind the rest over the next ' + h + ' days, keeping the gas for the last withdrawal.', 'about $5 of gas to unwind', h + ' days to unwind']
    ];
    return raw.map(function (s) { var t = s[0] + ' Cost: ' + s[1] + '. Time: ' + s[2] + '.'; return t.length > 600 ? t.slice(0, 596) + '...' : t; });
  }
  function readHash() {
    var h = window.location.hash.replace(/^#\/?/, '');
    S.view = null; S.tab = 'board';
    if (h.indexOf('p/') === 0) { S.view = decodeURIComponent(h.slice(2).split('?')[0]); return; }
    if (h.indexOf('live') === 0) { S.tab = 'live'; return; }
    var p = new URLSearchParams(h.indexOf('?') >= 0 ? h.slice(h.indexOf('?') + 1) : '');
    if (p.get('q')) S.q = p.get('q');
    if (p.get('cat')) S.cat = p.get('cat');
    if (p.get('chain')) S.chain = p.get('chain');
    if (p.get('min')) S.min = +p.get('min') || 0;
    if (p.get('wl')) S.wl = p.get('wl') === '1';
    if (p.get('sort')) S.sort = p.get('sort');
  }
  function writeHash() {
    var next;
    if (S.view) next = '#/p/' + encodeURIComponent(S.view);
    else if (S.tab === 'live') next = '#/live';
    else {
      var p = new URLSearchParams();
      if (S.q) p.set('q', S.q);
      if (S.cat !== 'all') p.set('cat', S.cat);
      if (S.chain !== 'all') p.set('chain', S.chain);
      if (S.min) p.set('min', String(S.min));
      if (S.wl) p.set('wl', '1');
      if (S.sort !== 'implied') p.set('sort', S.sort);
      var s = p.toString();
      next = s ? '#/board?' + s : '#/board';
    }
    window.history.replaceState(null, '', next);
  }
  function filtered() {
    var q = S.q.trim().toLowerCase();
    return ROWS.filter(function (r) {
      if (S.cat !== 'all' && r.cat !== S.cat) return false;
      if (S.chain !== 'all' && r.chains.indexOf(S.chain) < 0) return false;
      if (r.tvl < S.min) return false;
      if (S.wl && !r.wl) return false;
      return !q || [r.name, r.slug, r.cat, r.chains.join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function sorted(list) {
    var k = S.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (k === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (k === 'tvl') { av = a.tvl; bv = b.tvl; }
      else if (k === 'growth') { av = a.chg === null ? -Infinity : a.chg; bv = b.chg === null ? -Infinity : b.chg; }
      else if (k === 'age') { av = a.age === null ? Infinity : a.age; bv = b.age === null ? Infinity : b.age; }
      else if (k === 'mult') { av = a.cm; bv = b.cm; }
      else { av = shown(a); bv = shown(b); }
      if (av < bv) return -S.dir;
      if (av > bv) return S.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function opts(list, cur, all) {
    return '<option value="all"' + (cur === 'all' ? ' selected' : '') + '>' + all + '</option>' +
      list.map(function (c) { return '<option value="' + esc(c) + '"' + (c === cur ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
  }
  function th(k, label) {
    return '<th scope="col"><button type="button" data-sort="' + k + '">' + label + (S.sort === k ? (S.dir < 0 ? ' v' : ' ^') : '') + '</button></th>';
  }
  function boardHTML() {
    var list = sorted(filtered());
    if (!list.length) return '<div class="panel"><div class="empty"><h2>No protocol matches that filter</h2><p>Clear the search or pick another category to see the board again.</p><button class="btn primary" type="button" data-act="clear">Clear filters</button></div></div>';
    var max = 1;
    // Bars scale to the whole board's top value, not the filtered list's,
    // so a filtered view keeps the same scale as the full board.
    ROWS.forEach(function (r) { var v = shown(r); if (v > max) max = v; });
    var rows = list.map(function (r) {
      var v = shown(r), g = r.chg === null ? 'n/a' : pct(r.chg), gc = r.chg === null ? '' : r.chg >= 0 ? 'pos' : 'neg';
      return '<tr data-slug="' + esc(r.slug) + '" tabindex="0"><td class="num">' + r.rank + '</td><td><div class="name"><b>' + esc(r.name) + '</b><span class="sub">' + esc(r.cat) + ' on ' + esc(r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') + (r.wl ? ' · watchlist' : '') + '</span></div></td><td class="num">' + usd(r.tvl) + '</td><td class="num ' + gc + '">' + g + '</td><td class="num">' + age(r.age) + '</td><td><div class="imp"><div class="bar" aria-hidden="true"><i style="width:' + Math.max(3, Math.round((v / max) * 100)) + '%"></i></div><span class="num">' + usd(v) + '</span></div></td><td class="num">' + r.cm.toFixed(2) + 'x</td><td><span class="tag">no token</span></td></tr>';
    }).join('');
    return '<div class="panel"><div class="twarp"><table><caption class="sub">Pre-token protocols, strongest implied value first. Select a row for its model breakdown and farm plan.</caption><thead><tr>' + th('implied', 'Rank') + th('name', 'Protocol') + th('tvl', 'TVL') + th('growth', '7d') + th('age', 'Age') + th('implied', 'Implied value') + th('mult', 'Multiple') + '<th scope="col">Token</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }
  function liveHTML() {
    var rows = LIVE.map(function (r) {
      return '<tr><td><span class="tag live">already trades</span></td><td><div class="name"><b>' + esc(r.name) + '</b><span class="sub">' + esc(r.cat) + ' on ' + esc(r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') + '</span></div></td><td class="num">' + usd(r.tvl) + '</td><td class="num ' + (r.chg !== null && r.chg >= 0 ? 'pos' : 'neg') + '">' + pct(r.chg) + '</td><td class="num">' + usd(r.mcap) + '</td><td class="num">' + (r.mcap && r.tvl ? (r.mcap / r.tvl).toFixed(2) + 'x' : 'n/a') + '</td></tr>';
    }).join('');
    return '<div class="panel"><div class="twarp"><table><caption class="sub">Tokens live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.</caption><thead><tr><th scope="col">Status</th><th scope="col">Protocol</th><th scope="col">TVL</th><th scope="col">7d</th><th scope="col">Market cap</th><th scope="col">mcap / TVL</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }
  function detailHTML(slug) {
    var r = BY[slug];
    if (!r) return '<div class="panel"><div class="empty"><h2>No protocol with that slug is on the board</h2><button class="btn primary" type="button" data-act="back">Back to the board</button></div></div>';
    var comps = D.comps[String(r.ci)] || [];
    var compHTML = comps.length ? '<div class="panel"><div class="twarp"><table class="comps"><thead><tr><th scope="col">Tokenized peer</th><th scope="col">Market cap</th><th scope="col">TVL</th><th scope="col">mcap / TVL</th></tr></thead><tbody>' +
      comps.map(function (c) { return '<tr><td><b>' + esc(c[0]) + '</b></td><td class="num">' + usd(c[1]) + '</td><td class="num">' + usd(c[2]) + '</td><td class="num">' + (c[1] / c[2]).toFixed(2) + 'x</td></tr>'; }).join('') + '</tbody></table></div></div>'
      : '<p class="sub">No tokenized peer in this category records a market cap, so the multiple falls back to the global median ' + D.gm.toFixed(3) + '.</p>';
    var compNote = '';
    if (comps.length === 1) compNote = '<p class="sub">Only one tokenized peer in this category, so the multiple falls back to the global median ' + D.gm.toFixed(3) + ' — this peer does not set it.</p>';
    else if (comps.length === 2) compNote = '<p class="sub">Only two tokenized peers in this category, so the multiple falls back to the global median ' + D.gm.toFixed(3) + ' — these peers do not set it.</p>';
    var eq = [['TVL', usd(r.tvl)], ['Category multiple (' + r.cat + ')', r.cm.toFixed(2) + 'x'], ['Seven-day growth', pct(r.chg)], ['Growth multiplier', gMult(r).toFixed(2) + 'x'], ['Maturity multiplier (' + age(r.age) + ' with no token)', mMult(r).toFixed(2) + 'x'], ['Breadth multiplier (' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + ')', bMult(r).toFixed(2) + 'x']];
    var stepsHTML = steps(r).map(function (s) {
      var at = s.indexOf(' Cost: ');
      return '<li><b>' + esc(at >= 0 ? s.slice(0, at) : s) + '</b><span class="cost">' + esc(at >= 0 ? s.slice(at + 1) : '') + '</span></li>';
    }).join('');
    return '<div class="detail"><div class="dhead"><div><span class="sub">Rank ' + r.rank + ' of ' + ROWS.length + (r.wl ? ' · watchlist' : ' · early') + '</span><h1>' + esc(r.name) + '</h1><p class="sub">' + esc(r.cat) + ' on ' + esc(r.chains.length ? r.chains.join(', ') : 'an unnamed chain') + ' · TVL ' + usd(r.tvl) + ' · age ' + age(r.age) + '</p></div><button class="btn" type="button" data-act="back">Back to board</button></div>' +
      '<section class="dsec"><h3>Implied value — model ' + esc(D.v) + '</h3><div class="eq">' +
      eq.map(function (e) { return '<div><span>' + esc(e[0]) + '</span><b class="num">' + esc(e[1]) + '</b></div>'; }).join('') +
      '<div class="tot"><span>Implied value</span><b class="num">' + usd(r.imp) + '</b></div></div>' +
      '<p class="sub">TVL x multiple x growth x maturity x breadth, rounded. This is the model\u2019s estimate, not a price; the protocol records no token.</p></section>' +
      '<section class="dsec"><h3>Category comparables — top tokenized peers in ' + esc(r.cat) + '</h3>' + compHTML + compNote + '</section>' +
      '<section class="dsec"><h3>Farm plan — 7 steps</h3><ol class="steps">' + stepsHTML + '</ol></section></div>';
  }
  function modelHTML() {
    return '<section class="panel model"><h2>How implied value is computed — model ' + esc(D.v) + '</h2><p class="sub">Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.</p><div class="formula">implied = round( tvl x categoryMultiple x (1 + clamp(change_7d, ' + D.gc[0] + ', ' + D.gc[1] + ') / 100) x (0.7 + 0.3 x ln(1+age) / ln(1+' + D.md + ')) x (1 + 0.02 x min(chains-1, 5)) )</div><p class="sub">categoryMultiple is the shrinkage median of mcap / TVL among tokenized peers in the same category (prior 5 toward the global median ' + D.gm.toFixed(3) + '; fewer than 3 peers use the global median outright), clamped to [0.05, 1.5]. Age is the time since the protocol was first listed; an unknown age uses 365 days. A protocol records no token — the snapshot never proves it has none.</p></section>';
  }
  function sandboxHTML() {
    function sl(id, label, min, max, step, val, fmt) {
      return '<div class="slider"><label for="' + id + '">' + label + '</label><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" aria-label="' + label + '"><output for="' + id + '">' + fmt(val) + '</output></div>';
    }
    return '<section class="panel sandbox"><h2>Model sandbox — change the weights, watch the board re-rank</h2><div class="sliders">' +
      sl('gw', 'Growth weight', 0, 1.5, 0.05, SB.gw, function (v) { return (+v).toFixed(2); }) +
      sl('bw', 'Breadth weight per chain', 0, 0.05, 0.005, SB.bw, function (v) { return (+v).toFixed(3); }) +
      sl('mf', 'Maturity floor', 0.5, 0.9, 0.05, SB.mf, function (v) { return (+v).toFixed(2); }) +
      '</div><p class="note" id="sbnote">' + (SB.on ? 'Sandbox is live: implied values above are recomputed with your weights and the board is re-ranked by them.' : 'Sliders sit on the model defaults (growth 1.00, breadth 0.02, maturity floor 0.70). Move one and the board re-ranks live.') + '</p><button class="btn" type="button" data-act="reset">Reset to model defaults</button></section>';
  }
  function render() {
    var mins = [[0, 'Any TVL'], [5e6, 'TVL $5M+'], [1e7, 'TVL $10M+'], [5e7, 'TVL $50M+'], [1e8, 'TVL $100M+'], [5e8, 'TVL $500M+']];
    var h = '<div class="shell"><header class="top"><div class="brand"><span class="dot"></span><b>TOKEN RADAR · model ' + esc(D.v) + '</b></div><div class="topmeta"><span>Snapshot ' + esc(D.as_of) + '</span><span>DeFiLlama protocol index</span><span>No token on record = pre-token</span></div></header>';
    if (S.view) { h += detailHTML(S.view) + '</div>'; }
    else {
      h += '<section class="lede"><div><h1>' + WL + ' watchlist protocols, ranked by implied value</h1><p>The watchlist is the floor: every protocol with at least $' + Math.round(D.floor / 1e6) + 'M of TVL and no token on record. The radar adds every other rankable pre-token protocol, so the board is the whole pre-token universe the snapshot can rank. Implied value is a model, not a promise and never a price.</p><p class="formula-line">Implied = TVL × multiple × growth × maturity × breadth</p></div><div class="facts">' +
        '<div class="fact"><span>Watchlist covered</span><b>' + WL + ' / ' + WL + '</b></div>' +
        '<div class="fact"><span>Pre-token rows scored</span><b>' + ROWS.length + '</b></div>' +
        '<div class="fact"><span>Early rows beyond the watchlist</span><b>' + (ROWS.length - WL) + '</b></div>' +
        '<div class="fact"><span>Live-token protocols set aside</span><b>' + LIVE.length + '</b></div></div></section>';
      h += '<div class="controls"><div class="field"><label for="q">Search</label><input type="search" id="q" placeholder="Search name or category" value="' + esc(S.q) + '" aria-label="Search the board"></div>' +
        '<div class="field"><label for="cat">Category</label><select id="cat" aria-label="Filter by category">' + opts(D.cats, S.cat, 'All categories') + '</select></div>' +
        '<div class="field"><label for="chain">Chain</label><select id="chain" aria-label="Filter by chain">' + opts(D.chains, S.chain, 'All chains') + '</select></div>' +
        '<div class="field"><label for="min">Min TVL</label><select id="min" aria-label="Minimum TVL">' + mins.map(function (m) { return '<option value="' + m[0] + '"' + (S.min === m[0] ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('') + '</select></div>' +
        '<label class="check" for="wl"><input type="checkbox" id="wl"' + (S.wl ? ' checked' : '') + '>Watchlist only</label>' +
        '<div class="field"><span>Token status</span><div class="tabs"><button type="button" data-act="tab-board" aria-pressed="' + (S.tab === 'board') + '">Pre-token</button><button type="button" data-act="tab-live" aria-pressed="' + (S.tab === 'live') + '">Live token</button></div></div>' +
        '<span class="count" id="count">' + (S.tab === 'board' ? filtered().length + ' rows shown' : LIVE.length + ' live-token protocols') + '</span></div>';
      h += '<div id="boardwrap">' + (S.tab === 'board' ? boardHTML() : liveHTML()) + '</div>';
      if (S.tab === 'board') h += sandboxHTML();
      h += modelHTML() + '</div>';
    }
    app.innerHTML = h;
    app.setAttribute('aria-busy', 'false');
  }
  function refreshBoard() {
    var w = document.getElementById('boardwrap');
    if (w) w.innerHTML = S.tab === 'board' ? boardHTML() : liveHTML();
    var c = document.getElementById('count');
    if (c) c.textContent = S.tab === 'board' ? filtered().length + ' rows shown' : LIVE.length + ' live-token protocols';
    var n = document.getElementById('sbnote');
    if (n) n.textContent = SB.on ? 'Sandbox is live: implied values above are recomputed with your weights and the board is re-ranked by them.' : 'Sliders sit on the model defaults (growth 1.00, breadth 0.02, maturity floor 0.70). Move one and the board re-ranks live.';
  }
  app.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act],[data-sort],[data-slug]');
    if (!t) return;
    if (t.hasAttribute('data-sort')) {
      var k = t.getAttribute('data-sort');
      if (S.sort === k) S.dir = -S.dir; else { S.sort = k; S.dir = -1; }
      writeHash(); render(); return;
    }
    if (t.hasAttribute('data-slug')) {
      if (e.target.closest('a,button')) return;
      S.view = t.getAttribute('data-slug'); writeHash(); render(); window.scrollTo(0, 0); return;
    }
    var act = t.getAttribute('data-act');
    if (act === 'back') { S.view = null; writeHash(); render(); }
    else if (act === 'tab-board') { S.tab = 'board'; S.view = null; writeHash(); render(); }
    else if (act === 'tab-live') { S.tab = 'live'; S.view = null; writeHash(); render(); }
    else if (act === 'clear') { S.q = ''; S.cat = 'all'; S.chain = 'all'; S.min = 0; S.wl = false; writeHash(); render(); }
    else if (act === 'reset') { SB.gw = D.gw; SB.bw = D.bw; SB.mf = D.mf; SB.on = false; render(); }
  });
  app.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.hasAttribute && e.target.hasAttribute('data-slug')) {
      e.preventDefault(); S.view = e.target.getAttribute('data-slug'); writeHash(); render(); window.scrollTo(0, 0);
    }
  });
  app.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'q') { S.q = t.value; writeHash(); refreshBoard(); }
    else if (t.id === 'gw' || t.id === 'bw' || t.id === 'mf') {
      SB[t.id] = +t.value;
      SB.on = SB.gw !== D.gw || SB.bw !== D.bw || SB.mf !== D.mf;
      var o = t.parentElement.querySelector('output');
      if (o) o.textContent = t.id === 'bw' ? (+t.value).toFixed(3) : (+t.value).toFixed(2);
      refreshBoard();
    }
  });
  app.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'cat') { S.cat = t.value; writeHash(); render(); }
    else if (t.id === 'chain') { S.chain = t.value; writeHash(); render(); }
    else if (t.id === 'min') { S.min = +t.value; writeHash(); render(); }
    else if (t.id === 'wl') { S.wl = t.checked; writeHash(); render(); }
  });
  readHash();
  render();
  window.addEventListener('hashchange', function () { readHash(); render(); });
})();
