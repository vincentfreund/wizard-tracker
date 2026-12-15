/* ---------- Storage: this browser's localStorage ---------- */
let games = [];
let groupsMeta = [];        // { id, name, members: [] }
const LS = 'wizard-tracker-v1', LSG = 'wizard-groups-v1';
let mode = 'loading';

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch (e) { return false; }
}
function saveAll() {
  if (!(write(LS, games) && write(LSG, groupsMeta))) flash('Could not save in this browser. Download a backup so you do not lose anything.');
}
function upsert(list, entry) {
  const i = list.findIndex(x => x.id === entry.id);
  if (i >= 0) list[i] = entry; else list.push(entry);
}
function persist(game) { game.updatedAt = Date.now(); upsert(games, game); render(); saveAll(); }
function persistGroup(meta) { upsert(groupsMeta, meta); render(); saveAll(); }
function removeGame(id) { games = games.filter(g => g.id !== id); render(); saveAll(); }

function initStore() {
  try { games = JSON.parse(localStorage.getItem(LS)) || []; } catch (e) { games = []; }
  try { groupsMeta = JSON.parse(localStorage.getItem(LSG)) || []; } catch (e) { groupsMeta = []; }
  mode = 'ready';
  render();
}

/* ---------- UI state ---------- */
let view = 'game';
let draft = { phase: 'bid', bids: {}, tricks: {} };
let setup = null;
let confirmKey = null;
let flashMsg = '';
let group = null;
let scopeAll = false;
let addingGroup = false;
let extraGroups = [];
const GKEY = 'wizard-group';
try { group = localStorage.getItem(GKEY); } catch (e) {}
const groupOf = g => g.group || 'General';
const nameKey = n => String(n).trim().replace(/\s+/g, ' ').toLowerCase();
const byNewest = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);
function knownNames() {
  const m = new Map();
  games.slice().sort(byNewest).forEach(g => g.players.forEach(p => { if (!m.has(nameKey(p))) m.set(nameKey(p), p.trim()); }));
  groupsMeta.forEach(gm => (gm.members || []).forEach(p => { if (!m.has(nameKey(p))) m.set(nameKey(p), p.trim()); }));
  return m;
}
const canonName = n => knownNames().get(nameKey(n)) || String(n).trim().replace(/\s+/g, ' ');
const groupId = name => 'grp-' + (nameKey(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x') + '-' + [...nameKey(name)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
const metaOf = name => groupsMeta.find(g => nameKey(g.name) === nameKey(name));
function addMembers(name, list) {
  const meta = metaOf(name) ? JSON.parse(JSON.stringify(metaOf(name))) : { id: groupId(name), name, members: [] };
  let changed = !metaOf(name);
  list.forEach(p => { if (!meta.members.some(m => nameKey(m) === nameKey(p))) { meta.members.push(canonName(p)); changed = true; } });
  if (changed) persistGroup(meta);
}
function groupList() {
  const seen = new Map();
  games.slice().sort(byNewest).forEach(g => { if (!seen.has(groupOf(g))) seen.set(groupOf(g), true); });
  groupsMeta.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach(gm => { if (!seen.has(gm.name)) seen.set(gm.name, true); });
  extraGroups.forEach(n => { if (!seen.has(n)) seen.set(n, true); });
  return [...seen.keys()];
}
function currentGroup() {
  const list = groupList();
  if (group && list.includes(group)) return group;
  if (group && !games.length) return group;
  return list[0] || group || 'General';
}
function selectGroup(name) {
  group = name; setup = null; draft = { phase: 'bid', bids: {}, tricks: {} }; confirmKey = null;
  try { localStorage.setItem(GKEY, name); } catch (e) {}
  render();
}
const inGroup = g => groupOf(g) === currentGroup();
function flash(t) { flashMsg = t; render(); setTimeout(() => { if (flashMsg === t) { flashMsg = ''; render(); } }, 4000); }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const activeGame = () => games.filter(g => g.status === 'active' && inGroup(g)).sort(byNewest)[0] || null;
const fmtDate = ts => new Date(ts).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const gemClass = i => ['', 'y', 'g', 'b'][i % 4];
function drawRule(prevId) {
  const pool = RULES.filter(r => r.id !== prevId);
  return pool[Math.floor(Math.random() * pool.length)].id;
}

/* ---------- Rendering ---------- */
function render() {
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === view)));
  const el = document.getElementById('view');
  const focusId = document.activeElement && document.activeElement.id;
  if (mode === 'loading') { el.innerHTML = `<section class="panel"><p class="empty">Shuffling the deck…</p></section>`; return; }
  document.getElementById('groupbar').innerHTML = renderGroups();
  document.getElementById('loadSample').hidden = games.length > 0;
  if (view === 'game') el.innerHTML = renderGame();
  checkRulePopup();
  checkFinale();
  if (view === 'board') el.innerHTML = renderBoard();
  if (view === 'history') el.innerHTML = renderHistory();
  if (view === 'player') el.innerHTML = renderPlayer();
  if (focusId) { const f = document.getElementById(focusId); if (f) { f.focus(); if (f.setSelectionRange && f.type === 'text') { const l = f.value.length; f.setSelectionRange(l, l); } } }
}

function renderGroups() {
  const cur = currentGroup();
  const list = groupList();
  if (!list.includes(cur)) list.unshift(cur);
  const live = new Set(games.filter(g => g.status === 'active').map(groupOf));
  const names = [...knownNames().values()].sort((a, b) => a.localeCompare(b));
  return `<datalist id="knownNames">${names.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist><div class="groups"><span class="label">Table</span>
    ${list.map(n => `<button class="gbtn" data-group="${esc(n)}" aria-pressed="${n === cur}">${esc(n)}${live.has(n) ? '<span class="live" title="Game in progress"></span>' : ''}</button>`).join('')}
    ${addingGroup
      ? `<input class="text" id="newGroup" placeholder="e.g. Family" maxlength="24" aria-label="Group name"><button class="gbtn" id="saveGroup">Create</button><button class="gbtn add" id="cancelGroup">Cancel</button>`
      : `<button class="gbtn add" id="addGroup">+ New group</button>`}
  </div>`;
}
function scopeHTML() {
  return `<div class="scope"><button data-scope="group" aria-pressed="${!scopeAll}">${esc(currentGroup())}</button><button data-scope="all" aria-pressed="${scopeAll}">All groups</button></div>`;
}
function switchesHTML(s, prefix) {
  const sw = (key, title, sub) => `
    <label class="switch" for="${prefix}-${key}">
      <input type="checkbox" id="${prefix}-${key}" data-setting="${key}" ${s[key] ? 'checked' : ''} >
      <span class="track"></span>
      <span><b>${title}</b><small>${sub}</small></span>
    </label>`;
  return `<div class="switches">
    ${sw('hook', 'Hook rule', 'Bids may never add up to the cards dealt')}
    ${sw('chaos', 'Spells', 'A random spell card every round')}
  </div>`;
}

function tableHTML(g) {
  const t = finalTotals(g);
  const max = Math.max(...t), min = Math.min(...t);
  let h = `<div class="tablewrap"><table><thead><tr><th>Round</th>${g.players.map(p => `<th><button class="plink" data-player="${esc(p)}">${esc(p)}</button></th>`).join('')}</tr></thead><tbody>`;
  if (!g.rounds.length) h += `<tr><td colspan="${g.players.length + 1}" class="empty" style="text-align:center">No rounds yet</td></tr>`;
  g.rounds.forEach((r, ri) => {
    const rule = r.rule && ruleById(r.rule);
    h += `<tr><td>${ri + 1}<span class="deal">${r.cards} card${r.cards === 1 ? '' : 's'}</span>${rule ? `<span class="rulename" title="${esc(rule.text)}">${esc(rule.title)}</span>` : ''}</td>`;
    r.scores.forEach((s, i) => {
      h += `<td><span class="bt">${r.bids[i]} / ${r.tricks[i]}</span><span class="s ${s > 0 ? 'pos' : s < 0 ? 'neg' : ''}">${signed(s)}</span>${r.hits[i] ? '<span class="hit" title="Exact bid">✓</span>' : ''}<span class="t">${r.totals[i]}</span></td>`;
    });
    h += '</tr>';
  });
  h += `</tbody><tfoot><tr><td>Total</td>${t.map(v => `<td class="${g.rounds.length && max !== min && v === max ? 'lead' : (g.rounds.length && max !== min && v === min ? 'trail' : '')}">${v}</td>`).join('')}</tr></tfoot></table></div>`;
  return h;
}

/* Score race: one line per player, direct labels at the end, hover for exact numbers */
function niceTicks(min, max) {
  const span = (max - min) || 10, raw = span / 4, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw);
  const out = [];
  for (let v = Math.floor(min / step) * step; v < max + step - 1e-9; v += step) { out.push(v); if (v >= max) break; }
  return out;
}
function raceHTML(g) {
  if (g.rounds.length < 2) return '';
  const R = g.totalRounds, W = 640, H = 270, padL = 40, padR = 70, padT = 14, padB = 26;
  const series = g.players.map((_, i) => [0, ...g.rounds.map(r => r.totals[i])]);
  const all = series.flat();
  const ticks = niceTicks(Math.min(0, ...all), Math.max(10, ...all));
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const x = k => padL + (W - padL - padR) * (k / R);
  const y = v => padT + (H - padT - padB) * (1 - (v - y0) / (y1 - y0));
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Running score of each player after each round" data-gid="${esc(g.id)}">`;
  ticks.forEach(v => { s += `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#9A8F78' : '#E6DCC3'}" stroke-width="1"/><text x="${padL - 6}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="#655E80">${v}</text>`; });
  const xs = [0, ...Array.from({ length: R }, (_, i) => i + 1)].filter(k => k === 0 || k === R || k % Math.ceil(R / 6) === 0);
  xs.forEach(k => { s += `<text x="${x(k)}" y="${H - 6}" text-anchor="middle" font-size="12" fill="#655E80">${k}</text>`; });
  series.forEach((ser, i) => {
    const pts = ser.map((v, k) => `${x(k).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    s += `<polyline points="${pts}" fill="none" stroke="${PCOL[i % 6]}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const kEnd = ser.length - 1;
    s += `<circle cx="${x(kEnd)}" cy="${y(ser[kEnd])}" r="4" fill="${PCOL[i % 6]}" stroke="#FBF5E6" stroke-width="2"/>`;
  });
  /* direct labels, nudged apart */
  const ends = series.map((ser, i) => ({ i, y: y(ser[ser.length - 1]) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 14) ends[k].y = ends[k - 1].y + 14;
  ends.forEach(e => { s += `<text x="${x(g.rounds.length) + 9}" y="${e.y + 4}" font-size="13" font-weight="700" fill="#251C3F">${esc(g.players[e.i].length > 8 ? g.players[e.i].slice(0, 7) + '…' : g.players[e.i])}</text>`; });
  s += `<line class="xh" x1="0" x2="0" y1="${padT}" y2="${H - padB}" stroke="#251C3F" stroke-opacity=".35" stroke-dasharray="3 3" style="display:none"/>`;
  s += `<rect class="hit-area" x="${padL}" y="0" width="${W - padL - padR}" height="${H}" fill="transparent"/></svg>`;
  return `<div class="racewrap">${s}<div class="tip" id="tip"></div></div>
    <div class="keys">${g.players.map((p, i) => `<span><i class="dot" style="background:${PCOL[i % 6]}"></i>${esc(p)}</span>`).join('')}</div>`;
}

function stepper(kind, i, val, max) {
  return `<div class="step"><button data-step="${kind}" data-i="${i}" data-d="-1" aria-label="Fewer" ${val <= 0 ? 'disabled' : ''}>−</button><span class="val" id="${kind}-${i}">${val}</span><button data-step="${kind}" data-i="${i}" data-d="1" aria-label="More" ${val >= max ? 'disabled' : ''}>+</button></div>`;
}
const draftBids = g => g.players.map((_, i) => draft.bids[i] ?? 0);
const draftTricks = g => g.players.map((_, i) => draft.tricks[i] ?? 0);
const sum = a => a.reduce((x, y) => x + y, 0);

function renderGame() {
  const g = activeGame();
  const lastFinished = games.filter(x => x.status === 'finished' && inGroup(x)).sort(byNewest)[0];
  let out = '';
  if (flashMsg) out += `<p class="msg">${esc(flashMsg)}</p>`;

  if (!g) {
    if (!setup) {
      const last = games.filter(inGroup).sort(byNewest)[0];
      setup = { off: {}, on: {}, extra: [], settings: Object.assign({ hook: false, chaos: false }, last ? last.settings : {}) };
    }
    const members = groupMembers(), guests = guestPool(), chosen = setupPlayers();
    const n = chosen.length, ok = n >= 3 && n <= 6;
    if (lastFinished && lastFinished.rounds.length) {
      const w = winnersOf(lastFinished);
      out += `<div class="banner"><span>Last game: <strong>${w.map(esc).join(' & ')}</strong> won with ${Math.max(...finalTotals(lastFinished))} points</span></div>`;
    }
    out += `<section class="panel"><span class="gem"></span>
      <h2>Deal a new game in ${esc(currentGroup())}</h2>
      <p class="hint" style="margin:0 0 10px">Who is playing? Tap names in or out. Wizard is for 3 to 6 players.</p>
      <div class="picks">
        ${members.map(m => `<button class="pick" data-pick="${esc(m)}" aria-pressed="${isPicked(m, true)}">${esc(m)}</button>`).join('')}
        ${guests.map(m => `<button class="pick guest" data-pick="${esc(m)}" aria-pressed="${isPicked(m, false)}">${esc(m)}<small>Guest</small></button>`).join('')}
        ${!members.length && !guests.length ? '<span class="hint">No players yet. Add the group members below.</span>' : ''}
      </div>
      <div class="row" style="margin-top:14px">
        <input class="text" id="newName" list="knownNames" placeholder="Name" maxlength="16" autocomplete="off" aria-label="Player name">
        <button class="btn ghost" id="addGuest">Add guest</button>
        <button class="btn" id="addPlayer">Add member</button>
      </div>
      <p class="hint">Members belong to ${esc(currentGroup())} and come with every new game. Guests play this game only and stay in the list so you can tap them in next time.</p>
    </section>
    <section class="panel"><span class="gem y"></span><h2>House rules</h2>${switchesHTML(setup.settings, 'setup')}
      <p class="hint">An exact bid scores 20 plus 10 per trick. A miss costs 10 per trick you were off. With ${ok ? n : 'N'} players the game runs ${ok ? roundsFor(n) : '60 ÷ N'} rounds, and round 1 deals one card each. The highest score wins.</p>
    </section>
    <div class="row"><button class="btn gold" id="startGame" ${ok ? '' : 'disabled'}>${ok ? `Start game with ${n} players` : n < 3 ? 'Pick at least 3 players' : 'Pick at most 6 players'}</button></div>`;
    return out;
  }

  const players = g.players, np = players.length;
  const done = isDone(g);
  const ri = g.rounds.length, cards = ri + 1;
  const totals = finalTotals(g);
  const rule = g.settings.chaos && g.currentRule && !done ? ruleById(g.currentRule) : null;
  const dealer = ri % np;

  if (done) {
    const w = winnersOf(g);
    out += `<div class="banner"><span>All ${g.totalRounds} rounds played. <strong>${w.map(esc).join(' & ')}</strong> wins with ${Math.max(...totals)}.</span>
      <span class="row"><button class="btn ghost" id="undo">Undo last round</button><button class="btn" id="finish">Save game &amp; deal new</button></span></div>`;
  } else {
    if (rule) {
      out += `<div class="spell"><div class="face">${esc(rule.sym)}</div><div>
        <span class="tag">Spell for round ${cards} · ${KIND_LABEL[rule.kind]}</span>
        <h3>${esc(rule.title)}</h3><p>${esc(rule.text)}</p>
        <button class="btn ghost sm" id="redraw">Draw another spell</button></div></div>`;
    }
    const bids = draftBids(g), tricks = draftTricks(g);
    const bidSum = sum(bids), trickSum = sum(tricks);
    const biddingPhase = draft.phase === 'bid';
    const others = bidSum - bids[dealer];
    const forbidden = g.settings.hook ? cards - others : -1;
    const hookHit = g.settings.hook && bidSum === cards;
    const preview = !biddingPhase && trickSum === cards ? computeRound(totals, bids, tricks, g.settings.chaos ? g.currentRule : null) : null;
    out += `<section class="panel"><span class="gem g"></span>
      <div class="roundhead"><h2>Round ${cards} of ${g.totalRounds}</h2><span class="cardsleft"><b>${cards}</b> card${cards === 1 ? '' : 's'} each · ${esc(players[dealer])} deals</span></div>
      <div class="progress" aria-hidden="true"><span style="width:${100 * ri / g.totalRounds}%"></span></div>
      <p class="hint" style="margin:0 0 12px">${biddingPhase ? `Everyone bids how many tricks they will take. Bidding starts with ${esc(players[(dealer + 1) % np])}, the dealer bids last.` : 'Play the round, then enter the tricks each player took.'}</p>
      <div class="hands">${players.map((p, i) => {
        const role = i === dealer ? 'Deals · bids last' : i === (dealer + 1) % np ? 'Bids first' : '';
        if (biddingPhase) return `<div class="hand ${i === dealer ? 'dealer' : ''}">
          <div><div class="name">${esc(p)}</div><div class="now">Now ${totals[i]}</div></div>
          <div class="role">${role}</div>
          ${stepper('bids', i, bids[i], cards)}
          <div class="cap">Tricks I will take</div>
        </div>`;
        const pv = preview ? preview.scores[i] : null;
        return `<div class="hand ${i === dealer ? 'dealer' : ''}">
          <div><div class="name">${esc(p)}</div><div class="now">Now ${totals[i]}</div></div>
          <div class="bidnote">Bid <b>${bids[i]}</b></div>
          ${stepper('tricks', i, tricks[i], cards)}
          <div class="cap">Tricks taken</div>
          <div class="pts ${pv > 0 ? 'pos' : pv < 0 ? 'neg' : ''}">${pv === null ? '' : signed(pv) + (preview.hits[i] ? ' ✓' : '')}</div>
        </div>`; }).join('')}</div>
      ${biddingPhase
        ? `<div class="sumline"><span>Bids added up:</span><b>${bidSum}</b><span>of ${cards} card${cards === 1 ? '' : 's'} dealt${bidSum > cards ? ' · the table is overbid' : bidSum < cards ? ' · the table is underbid' : ''}</span></div>
           <p class="msg ${hookHit ? '' : 'ok'}" id="roundMsg">${hookHit ? `Hook rule: the bids can't add up to ${cards}. ${esc(players[dealer])} needs a different bid.` : g.settings.hook && forbidden >= 0 && forbidden <= cards ? `Hook rule: ${esc(players[dealer])} can't bid ${forbidden}.` : ''}</p>
           <div class="row"><button class="btn gold" id="lockBids" ${hookHit ? 'disabled' : ''}>Lock in bids</button>
             <button class="btn ghost" id="undo" ${ri ? '' : 'disabled'}>Undo last round</button></div>`
        : `<div class="sumline"><span>Tricks assigned:</span><b>${trickSum}</b><span>of ${cards}</span></div>
           <p class="msg" id="roundMsg">${trickSum === cards ? '' : trickSum > cards ? `Too many tricks: only ${cards} were played.` : ''}</p>
           <div class="row"><button class="btn gold" id="saveRound" ${trickSum === cards ? '' : 'disabled'}>Save round</button>
             <button class="btn ghost" id="backToBids">Change bids</button>
             <button class="btn ghost" id="undo" ${ri ? '' : 'disabled'}>Undo last round</button></div>`}
    </section>`;
  }

  out += `<section class="panel"><span class="gem b"></span><h2>Scoreboard</h2>${tableHTML(g)}
    <div class="legend"><span>Top line of a cell: bid / tricks taken</span><span>Small number: running total</span><span><span class="hit">✓</span> exact bid</span></div>
  </section>`;
  if (g.rounds.length >= 2) out += `<section class="panel"><span class="gem y"></span><h2>Score race</h2>${raceHTML(g)}</section>`;
  out += `<section class="panel"><span class="gem"></span><h2>Rules for this game</h2>${switchesHTML(g.settings, 'game')}
    <p class="hint">Changes apply from the next round on.</p>
    <div class="row" style="margin-top:12px">${confirmKey === 'abandon'
      ? `<span class="confirm">Delete this game? <button class="btn danger sm" id="abandonYes">Delete</button><button class="btn ghost sm" id="cancelConfirm">Keep</button></span>`
      : confirmKey === 'early'
      ? `<span class="confirm">End the game now with the current scores? <button class="btn danger sm" id="earlyYes">End game</button><button class="btn ghost sm" id="cancelConfirm">Keep playing</button></span>`
      : `${!done && g.rounds.length ? '<button class="btn ghost" id="early">End game early</button>' : ''}<button class="btn danger" id="abandon">Delete this game</button>`}</div>
  </section>`;
  return out;
}

/* ---------- Statistics ---------- */
const scopedGames = () => scopeAll ? games : games.filter(inGroup);
let boardSort = 'rate';
const MIN_GAMES = 3;

function stats() {
  const gs = scopedGames();
  const fin = gs.filter(g => g.status === 'finished' && g.rounds.length);
  const P = {};
  const get = name => { const k = nameKey(name); return P[k] || (P[k] = { name: canonName(name), games: 0, wins: 0, sum: 0, best: -Infinity, rounds: 0, hits: 0, pts: 0, placeSum: 0, bidSum: 0, trickSum: 0, zeroBids: 0, zeroHits: 0 }); };
  let rounds = 0, perfect = 0;
  gs.forEach(g => g.rounds.forEach(r => {
    rounds++;
    if (r.hits.every(Boolean)) perfect++;
    g.players.forEach((name, i) => {
      const p = get(name); p.rounds++; p.pts += r.scores[i]; p.bidSum += r.bids[i]; p.trickSum += r.tricks[i];
      if (r.hits[i]) p.hits++;
      if (r.bids[i] === 0) { p.zeroBids++; if (r.hits[i]) p.zeroHits++; }
    });
  }));
  if (!scopeAll) { const meta = metaOf(currentGroup()); if (meta) meta.members.forEach(get); }
  fin.forEach(g => {
    const t = finalTotals(g), w = winnersOf(g).map(nameKey);
    g.players.forEach((name, i) => { const p = get(name); p.games++; p.sum += t[i]; p.best = Math.max(p.best, t[i]); p.placeSum += placeOf(t, i); if (w.includes(nameKey(name))) p.wins++; });
  });
  if (!scopeAll) Object.values(P).forEach(p => { p.guest = !isMember(p.name); });
  const rate = p => p.games ? p.wins / p.games : -1;
  const hitRate = p => p.rounds ? p.hits / p.rounds : -1;
  const sorters = {
    rate: (a, b) => (b.games >= MIN_GAMES) - (a.games >= MIN_GAMES) || rate(b) - rate(a) || b.wins - a.wins,
    wins: (a, b) => b.wins - a.wins || rate(b) - rate(a),
    hit: (a, b) => (b.rounds >= 20) - (a.rounds >= 20) || hitRate(b) - hitRate(a),
  };
  return { list: Object.values(P).sort(sorters[boardSort] || sorters.rate), games: fin.length, rounds, perfect };
}
const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '–';
const bias = p => p.rounds ? (p.bidSum - p.trickSum) / p.rounds : null;
const biasTxt = v => v === null ? '–' : (v > 0 ? '+' : '') + v.toFixed(2);

function renderBoard() {
  const s = stats();
  let out = `${scopeHTML()}<div class="tiles">
    <div class="tile"><div class="v">${s.games}</div><div class="l">Games finished</div></div>
    <div class="tile"><div class="v">${s.rounds}</div><div class="l">Rounds played</div></div>
    <div class="tile"><div class="v">${s.perfect}</div><div class="l">Rounds where everyone hit</div></div>
  </div>
  <section class="panel"><span class="gem"></span><h2>Standings</h2>
  <div class="scope" role="group" aria-label="Rank by">
    <button data-sort="rate" aria-pressed="${boardSort === 'rate'}">Win rate</button>
    <button data-sort="wins" aria-pressed="${boardSort === 'wins'}">Most wins</button>
    <button data-sort="hit" aria-pressed="${boardSort === 'hit'}">Exact bids</button>
  </div>`;
  if (!s.list.length) out += `<p class="empty">Finish your first game and the standings show up here.</p>`;
  else out += `<div class="tablewrap"><table class="board"><thead><tr><th>#</th><th style="text-align:left">Player</th><th>Wins</th><th>Games</th><th>Win %</th><th>Avg place</th><th>Pts / round</th><th>Best final</th><th>Exact bids</th><th>Bid bias</th><th>Zero bids hit</th><th>Rounds</th></tr></thead><tbody>
    ${s.list.map((p, i) => `<tr><td><span class="rank">${i + 1}</span></td><td><button class="plink" data-player="${esc(p.name)}">${esc(p.name)}</button>${p.guest ? ' <span class="gtag">Guest</span>' : ''}</td><td><b>${p.wins}</b></td><td>${p.games}</td><td>${pct(p.wins, p.games)}</td><td>${p.games ? (p.placeSum / p.games).toFixed(1) : '–'}</td><td>${p.rounds ? (p.pts / p.rounds).toFixed(1) : '–'}</td><td>${p.best === -Infinity ? '–' : p.best}</td><td>${pct(p.hits, p.rounds)}</td><td>${biasTxt(bias(p))}</td><td>${p.zeroBids ? pct(p.zeroHits, p.zeroBids) : '–'}</td><td>${p.rounds}</td></tr>`).join('')}
    </tbody></table></div><p class="hint"><b>Win rate</b> ranks everyone with at least ${MIN_GAMES} finished games first. <b>Avg place</b> is the average finishing position (1 is best). <b>Pts / round</b> compares fairly across games with different player counts. <b>Bid bias</b> is the average of bid minus tricks taken: above 0 means you overbid, below 0 means you underbid. <b>Exact bids</b> ranks everyone with at least 20 rounds first. Ties share the win.</p>`;
  out += '</section>';
  if (!scopeAll) {
    const meta = metaOf(currentGroup());
    const members = meta ? meta.members : [];
    out += `<section class="panel"><span class="gem g"></span><h2>Members of ${esc(currentGroup())}</h2>
      <div class="chips" style="margin-top:0">${members.map((m, i) => `<span class="chip">${esc(m)}<button data-unmember="${i}" aria-label="Remove ${esc(m)}">×</button></span>`).join('') || '<span class="hint">No members yet.</span>'}</div>
      <div class="row" style="margin-top:12px">
        <input class="text" id="newMember" list="knownNames" placeholder="Add a member" maxlength="16" autocomplete="off" aria-label="New member">
        <button class="btn" id="addMember">Add</button>
      </div>
      <p class="hint">Members show up on this leaderboard before they have played. Guests aren't members, but their games here still count. A name is the same player in every group however it's capitalised.</p>
    </section>`;
  }
  return out;
}

let playerName = null, prevView = 'board';
function playerData(name) {
  const k = nameKey(name);
  const rows = [];
  let rounds = 0, hits = 0, pts = 0, over = 0, under = 0, zeroBids = 0, zeroHits = 0, bigHits = 0, bidSum = 0, trickSum = 0, bestRound = -Infinity;
  games.slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).forEach(g => {
    const i = g.players.findIndex(p => nameKey(p) === k);
    if (i < 0 || !g.rounds.length) return;
    g.rounds.forEach(r => {
      rounds++; pts += r.scores[i]; bidSum += r.bids[i]; trickSum += r.tricks[i];
      bestRound = Math.max(bestRound, r.scores[i]);
      if (r.hits[i]) { hits++; if (r.bids[i] >= 3) bigHits++; }
      else if (r.bids[i] > r.tricks[i]) over++; else under++;
      if (r.bids[i] === 0) { zeroBids++; if (r.hits[i]) zeroHits++; }
    });
    const t = finalTotals(g);
    rows.push({ g, final: t[i], place: placeOf(t, i), of: t.length, won: t[i] === Math.max(...t), lost: t[i] === Math.min(...t) && Math.max(...t) !== Math.min(...t), done: g.status === 'finished' });
  });
  const fin = rows.filter(r => r.done);
  const wins = fin.filter(r => r.won).length;
  let streak = 0; for (let j = fin.length - 1; j >= 0 && fin[j].won; j--) streak++;
  const groups = {};
  fin.forEach(r => { const n = groupOf(r.g); groups[n] = groups[n] || { games: 0, wins: 0 }; groups[n].games++; if (r.won) groups[n].wins++; });
  return { rows, fin, wins, streak, rounds, hits, pts, over, under, zeroBids, zeroHits, bigHits, bidSum, trickSum, bestRound, groups,
    avg: fin.length ? fin.reduce((a, r) => a + r.final, 0) / fin.length : null,
    best: fin.length ? Math.max(...fin.map(r => r.final)) : null,
    worst: fin.length ? Math.min(...fin.map(r => r.final)) : null,
    losses: fin.filter(r => r.lost).length };
}

function chartHTML(fin) {
  if (!fin.length) return '';
  const last = fin.slice(-20);
  const W = 380, H = 200, padL = 36, padB = 22, padT = 14;
  const ticks = niceTicks(Math.min(0, ...last.map(r => r.final)), Math.max(10, ...last.map(r => r.final)));
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const y = v => padT + (H - padT - padB) * (1 - (v - y0) / (y1 - y0));
  const bw = (W - padL) / last.length;
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Final score in each of the last ${last.length} games">`;
  ticks.forEach(v => { svg += `<line x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#9A8F78' : '#E6DCC3'}"/><text x="${padL - 6}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="#655E80">${v}</text>`; });
  last.forEach((r, j) => {
    const x = padL + j * bw + bw * 0.18, w = bw * 0.64;
    const top = Math.min(y(r.final), y(0)), h = Math.max(1, Math.abs(y(r.final) - y(0)));
    const fill = r.won ? '#14764F' : r.lost ? '#A8324A' : '#5B3FA0';
    svg += `<rect x="${x}" y="${top}" width="${w}" height="${h}" rx="3" fill="${fill}"><title>${fmtDate(r.g.createdAt)} · ${r.final} points · ${r.won ? 'won' : r.lost ? 'last' : 'place ' + r.place}</title></rect>`;
    if (last.length <= 12) svg += `<text x="${x + w / 2}" y="${r.final >= 0 ? top - 4 : top + h + 13}" text-anchor="middle" font-size="12" fill="#251C3F">${r.final}</text>`;
  });
  return svg + '</svg>';
}

function renderPlayer() {
  const name = playerName, d = playerData(name);
  const inGroups = Object.keys(d.groups);
  let out = `<div class="row"><button class="btn ghost" id="backFromPlayer" style="background:var(--page)">← Back</button></div>
  <section class="panel"><span class="gem"></span>
    <h2 style="margin-bottom:4px">${esc(name)}</h2>
    <p class="hint" style="margin:0 0 16px">${d.fin.length} finished game${d.fin.length === 1 ? '' : 's'}${inGroups.length ? ' at ' + inGroups.map(esc).join(', ') : ''}${d.streak > 1 ? ` · on a ${d.streak}-game winning streak` : ''}</p>
    <div class="tiles">
      <div class="tile" style="box-shadow:none;background:var(--parch)"><div class="v">${d.wins}</div><div class="l">Wins</div></div>
      <div class="tile" style="box-shadow:none;background:var(--parch)"><div class="v">${pct(d.wins, d.fin.length)}</div><div class="l">Win rate</div></div>
      <div class="tile" style="box-shadow:none;background:var(--parch)"><div class="v">${pct(d.hits, d.rounds)}</div><div class="l">Exact bids</div></div>
      <div class="tile" style="box-shadow:none;background:var(--parch)"><div class="v">${d.losses}</div><div class="l">Times last</div></div>
    </div>
  </section>
  <section class="panel"><span class="gem y"></span><h2>Final score per game</h2>
    ${d.fin.length ? chartHTML(d.fin) + `<div class="legend"><span><i class="dot" style="background:#14764F"></i>won</span><span><i class="dot" style="background:#5B3FA0"></i>in between</span><span><i class="dot" style="background:#A8324A"></i>last</span></div>` : '<p class="empty">No finished games yet.</p>'}
  </section>
  <section class="panel"><span class="gem g"></span><h2>Numbers</h2>
    <div class="tablewrap"><table class="stats"><tbody>
      <tr><td>Average final score</td><td>${d.avg === null ? '–' : d.avg.toFixed(1)}</td></tr>
      <tr><td>Best final score</td><td>${d.best ?? '–'}</td></tr>
      <tr><td>Worst final score</td><td>${d.worst ?? '–'}</td></tr>
      <tr><td>Rounds played</td><td>${d.rounds}</td></tr>
      <tr><td>Average points per round</td><td>${d.rounds ? (d.pts / d.rounds).toFixed(1) : '–'}</td></tr>
      <tr><td>Best single round</td><td>${d.bestRound === -Infinity ? '–' : signed(d.bestRound)}</td></tr>
      <tr><td>Exact bids of 3 tricks or more</td><td>${d.bigHits}</td></tr>
      <tr><td>Overbid / underbid rounds</td><td>${d.over} / ${d.under}</td></tr>
      <tr><td>Bid bias (bid minus tricks taken)</td><td>${d.rounds ? biasTxt((d.bidSum - d.trickSum) / d.rounds) : '–'}</td></tr>
      <tr><td>Zero bids that came true</td><td>${d.zeroBids ? d.zeroHits + ' of ' + d.zeroBids : '–'}</td></tr>
      ${inGroups.map(n => `<tr><td>At ${esc(n)}</td><td>${d.groups[n].wins} wins in ${d.groups[n].games} games</td></tr>`).join('')}
    </tbody></table></div>
  </section>
  <section class="panel"><span class="gem b"></span><h2>Games</h2>`;
  if (!d.rows.length) out += '<p class="empty">No games yet.</p>';
  else out += `<div class="tablewrap"><table class="glist"><thead><tr><th>Date</th><th>Table</th><th>Final</th><th>Place</th><th>Winner</th></tr></thead><tbody>
    ${d.rows.slice().reverse().map(r => `<tr><td>${fmtDate(r.g.createdAt)}</td><td>${esc(groupOf(r.g))}</td><td><b>${r.final}</b></td><td>${!r.done ? 'in progress' : r.won ? '<span class="badge b-win">WON</span>' : r.lost ? '<span class="badge b-fail">LAST</span>' : r.place + ' of ' + r.of}</td><td>${winnersOf(r.g).map(w => `<button class="plink" data-player="${esc(w)}">${esc(w)}</button>`).join(' & ')}</td></tr>`).join('')}
  </tbody></table></div>`;
  return out + '</section>';
}

function renderHistory() {
  const list = scopedGames().filter(g => g.rounds.length || g.status === 'active').sort(byNewest);
  let out = `<section class="panel"><span class="gem b"></span><h2>Archive</h2>${scopeHTML()}`;
  if (!list.length) return out + `<p class="empty">No games yet. Deal one on the Game tab.</p></section>`;
  list.forEach((g, gi) => {
    const label = g.status === 'active' ? 'In progress' : `${winnersOf(g).map(esc).join(' & ')} won`;
    out += `<details class="game" ${gi === 0 ? 'open' : ''}><summary><span>${scopeAll ? `<span class="gtag">${esc(groupOf(g))}</span>` : ''}${label}</span><span class="d">${fmtDate(g.createdAt)} · ${g.rounds.length} of ${g.totalRounds} rounds · ${g.players.length} players</span></summary>
      <div class="inner">${tableHTML(g)}
      <div class="row" style="margin-top:10px">${confirmKey === 'del-' + g.id
        ? `<span class="confirm">Delete this game? <button class="btn danger sm" data-delyes="${g.id}">Delete</button><button class="btn ghost sm" id="cancelConfirm">Keep</button></span>`
        : `<button class="btn danger sm" data-del="${g.id}">Delete game</button>`}</div></div></details>`;
  });
  return out + '</section>';
}

/* ---------- Pop-ups ---------- */
let seenRule = undefined, popupKey = null;
function checkRulePopup() {
  const g = activeGame();
  const key = g && g.settings.chaos && g.currentRule && !isDone(g) ? `${g.id}:${g.rounds.length}:${g.currentRule}` : null;
  if (seenRule === undefined) { seenRule = key; return; }
  if (key && key !== seenRule) showRule(g);
  seenRule = key;
}
function showRule(g) {
  const r = ruleById(g.currentRule);
  popupKey = g.id;
  document.getElementById('popup').innerHTML = `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="popTitle">
    <div class="flip"><div class="flip-inner">
      <div class="flip-back"><svg viewBox="0 0 100 100" width="130" height="130" aria-hidden="true"><use href="#hat" width="100" height="100"/></svg></div>
      <div class="flip-front">
        <span class="tag">Round ${g.rounds.length + 1} · ${KIND_LABEL[r.kind]}</span>
        <div class="bigsym">${esc(r.sym)}</div>
        <h3 id="popTitle">${esc(r.title)}</h3>
        <p>${esc(r.text)}</p>
        <button class="btn gold" id="closeRule">Let's play</button>
      </div>
    </div></div></div>`;
  setTimeout(() => { const c = document.getElementById('closeRule'); if (c) c.focus(); }, 50);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && popupKey) { popupKey = null; document.getElementById('popup').innerHTML = ''; } });

const WIN_LINES = ['{n} saw every trick coming.', 'The cards bent to the will of {n}.', '{n} bids like they dealt the deck themselves.', 'Pure sorcery from {n}. Or very good counting.'];
const LOSE_LINES = [
  '{n} predicted the future. The future disagreed.',
  'The crystal ball asked {n} to stop bidding.',
  '{n} bid with confidence and played with chaos.',
  'Even the Wizards looked away from {n}.',
  '{n} read the cards like a newspaper horoscope.',
  '{n} now wears the Jester hat. It suits them.',
  'Somewhere, a Jester card is laughing at {n}.',
  '{n} said "I will take two" and meant it. Twice.',
];
const pick = a => a[Math.floor(Math.random() * a.length)];
let seenOver;
function checkFinale() {
  const g = activeGame();
  const over = g && isDone(g) ? g.id + ':' + g.rounds.length : null;
  if (seenOver === undefined) { seenOver = over; return; }
  if (over && over !== seenOver) showFinale(g, false);
  seenOver = over;
}
function showFinale(g, withSound) {
  const w = winnersOf(g).join(' & '), l = losersOf(g).join(' & ');
  const t = finalTotals(g);
  const tied = Math.max(...t) === Math.min(...t);
  const sparks = Array.from({ length: 16 }, (_, i) => `<span style="left:${(i * 6.4 + Math.random() * 4) % 100}%;animation-delay:${(Math.random() * 1.8).toFixed(2)}s;animation-duration:${(2.6 + Math.random() * 1.8).toFixed(2)}s">${['✦', '✧', '★', '✦'][i % 4]}</span>`).join('');
  popupKey = 'finale';
  document.getElementById('popup').innerHTML = `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="finTitle">
    <div class="sparks" aria-hidden="true">${sparks}</div>
    <div class="finale">
      <svg class="hatwrap" viewBox="0 0 100 100" aria-hidden="true"><use href="#hat" width="100" height="100"/></svg>
      <h3 id="finTitle">${tied ? 'A perfect tie' : 'Grand Wizard'}</h3>
      <div class="big">${esc(w)}</div>
      <p>${tied ? 'Nobody could separate you.' : esc(pick(WIN_LINES).replace('{n}', w))} ${Math.max(...t)} points.</p>
      ${tied ? '' : `<hr><p class="lose">${esc(l)} wears the Jester hat (${Math.min(...t)})</p><p>${esc(pick(LOSE_LINES).replace('{n}', l))}</p>`}
      <div class="row" style="justify-content:center;margin-top:6px">
        <button class="btn ghost" id="replayFin">Play fanfare</button>
        <button class="btn gold" id="closeRule">Close</button>
      </div>
    </div></div>`;
  if (withSound) playFanfare(!tied);
}
let actx = null;
function playFanfare(withFall) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const now = actx.currentTime + 0.05;
    [[523.25, 0], [659.25, .14], [783.99, .28], [1046.5, .42]].forEach(([f, at], k) => {   // rising chime
      const o = actx.createOscillator(), g = actx.createGain(), t0 = now + at, len = k === 3 ? .9 : .3;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + .03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + len + .05);
    });
    if (withFall) {   // the Jester's slide whistle
      const t0 = now + 1.5, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(880, t0); o.frequency.exponentialRampToValueAtTime(150, t0 + 1.1);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.22, t0 + .05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
      o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + 1.2);
    }
  } catch (e) {}
}

/* ---------- Chart hover ---------- */
document.addEventListener('pointermove', e => {
  const area = e.target.closest && e.target.closest('.hit-area');
  const tip = document.getElementById('tip');
  if (!area || !tip) return;
  const svg = area.ownerSVGElement, g = games.find(x => x.id === svg.dataset.gid);
  if (!g) return;
  const box = svg.getBoundingClientRect(), scale = 640 / box.width;
  const vx = (e.clientX - box.left) * scale;
  const padL = 40, padR = 70, R = g.totalRounds;
  const k = Math.max(1, Math.min(g.rounds.length, Math.round((vx - padL) / (640 - padL - padR) * R)));
  const cx = padL + (640 - padL - padR) * k / R;
  const xh = svg.querySelector('.xh'); xh.setAttribute('x1', cx); xh.setAttribute('x2', cx); xh.style.display = '';
  const r = g.rounds[k - 1];
  const order = g.players.map((p, i) => i).sort((a, b) => r.totals[b] - r.totals[a]);
  tip.innerHTML = `<b>After round ${k}</b>${order.map(i => `<div class="tr"><span><i class="dot" style="background:${PCOL[i % 6]}"></i>${esc(g.players[i])}</span><span>${r.totals[i]}</span></div>`).join('')}`;
  tip.style.display = 'block';
  const wrap = svg.parentElement.getBoundingClientRect();
  const px = cx / scale;
  tip.style.left = Math.min(px + 12, wrap.width - tip.offsetWidth - 4) + 'px';
  tip.style.top = '8px';
});
document.addEventListener('pointerout', e => {
  const area = e.target.closest && e.target.closest('.hit-area');
  if (!area) return;
  const tip = document.getElementById('tip'); if (tip) tip.style.display = 'none';
  const xh = area.ownerSVGElement.querySelector('.xh'); if (xh) xh.style.display = 'none';
});

/* ---------- Events ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.view) { view = b.dataset.view; confirmKey = null; render(); window.scrollTo(0, 0); return; }
  if (b.dataset.player) { playerName = canonName(b.dataset.player); prevView = view === 'player' ? prevView : view; view = 'player'; render(); window.scrollTo(0, 0); return; }
  if (b.id === 'backFromPlayer') { view = prevView || 'board'; render(); return; }
  const g = activeGame();

  if (b.dataset.group !== undefined) { selectGroup(b.dataset.group); return; }
  if (b.dataset.sort) { boardSort = b.dataset.sort; render(); return; }
  if (b.dataset.scope) { scopeAll = b.dataset.scope === 'all'; confirmKey = null; render(); return; }
  if (b.id === 'addGroup') { addingGroup = true; render(); document.getElementById('newGroup').focus(); return; }
  if (b.id === 'cancelGroup') { addingGroup = false; render(); return; }
  if (b.id === 'saveGroup') return createGroup();
  if (b.id === 'addPlayer') return addPlayer(false);
  if (b.id === 'addGuest') return addPlayer(true);
  if (b.dataset.pick !== undefined) {
    const n = b.dataset.pick, k = nameKey(n);
    if (isMember(n)) { if (setup.off[k]) delete setup.off[k]; else setup.off[k] = true; }
    else { if (setup.on[k]) delete setup.on[k]; else setup.on[k] = true; }
    render(); return;
  }
  if (b.id === 'addMember') return addMember();
  if (b.dataset.unmember !== undefined) {
    const meta = JSON.parse(JSON.stringify(metaOf(currentGroup())));
    meta.members.splice(+b.dataset.unmember, 1); persistGroup(meta); return;
  }
  if (b.id === 'replayFin') { playFanfare(true); return; }
  if (b.id === 'closeRule') { popupKey = null; document.getElementById('popup').innerHTML = ''; return; }
  if (b.id === 'startGame') {
    const players = setupPlayers();
    const game = { id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), createdAt: Date.now(), status: 'active', group: currentGroup(),
      players, guests: players.filter(n => !isMember(n)), totalRounds: roundsFor(players.length), settings: Object.assign({}, setup.settings), rounds: [], currentRule: setup.settings.chaos ? drawRule() : null };
    setup = null; draft = { phase: 'bid', bids: {}, tricks: {} };
    persist(game); return;
  }
  if (b.dataset.step && g) {
    const kind = b.dataset.step, i = +b.dataset.i, d = +b.dataset.d, cards = g.rounds.length + 1;
    const cur = (draft[kind][i] ?? 0) + d;
    draft[kind][i] = Math.max(0, Math.min(cards, cur));
    render(); return;
  }
  if (b.id === 'lockBids' && g) { draft.phase = 'play'; render(); window.scrollTo({ top: 0 }); return; }
  if (b.id === 'backToBids') { draft.phase = 'bid'; render(); return; }
  if (b.id === 'redraw' && g) { g.currentRule = drawRule(g.currentRule); persist(g); return; }
  if (b.id === 'saveRound' && g) {
    const cards = g.rounds.length + 1, bids = draftBids(g), tricks = draftTricks(g);
    if (sum(tricks) !== cards) return;
    const prev = finalTotals(g);
    const res = computeRound(prev, bids, tricks, g.settings.chaos ? g.currentRule : null);
    g.rounds.push({ cards, dealer: g.rounds.length % g.players.length, bids, tricks, scores: res.scores, hits: res.hits, totals: res.totals, rule: g.settings.chaos ? g.currentRule : null });
    const over = isDone(g);
    g.currentRule = g.settings.chaos && !over ? drawRule(g.currentRule) : null;
    draft = { phase: 'bid', bids: {}, tricks: {} };
    if (over) { seenOver = g.id + ':' + g.rounds.length; seenRule = null; }
    persist(g);
    if (over) showFinale(g, true);
    return;
  }
  if (b.id === 'undo' && g) {
    const r = g.rounds.pop();
    if (r) { draft = { phase: 'play', bids: Object.assign({}, r.bids), tricks: Object.assign({}, r.tricks) }; if (r.rule) g.currentRule = r.rule; }
    persist(g); return;
  }
  if (b.id === 'finish' && g) { g.status = 'finished'; g.finishedAt = Date.now(); g.currentRule = null; persist(g); return; }
  if (b.id === 'early') { confirmKey = 'early'; render(); return; }
  if (b.id === 'earlyYes' && g) { confirmKey = null; g.status = 'finished'; g.finishedAt = Date.now(); g.currentRule = null; persist(g); return; }
  if (b.id === 'abandon') { confirmKey = 'abandon'; render(); return; }
  if (b.id === 'abandonYes' && g) { confirmKey = null; removeGame(g.id); return; }
  if (b.dataset.del) { confirmKey = 'del-' + b.dataset.del; render(); return; }
  if (b.dataset.delyes) { confirmKey = null; removeGame(b.dataset.delyes); return; }
  if (b.id === 'cancelConfirm') { confirmKey = null; render(); return; }
});

document.addEventListener('change', e => {
  const k = e.target.dataset && e.target.dataset.setting;
  if (!k) return;
  const g = activeGame();
  if (e.target.id.startsWith('setup-')) { setup.settings[k] = e.target.checked; render(); return; }
  if (g) {
    g.settings[k] = e.target.checked;
    if (k === 'chaos') g.currentRule = e.target.checked && !isDone(g) ? (g.currentRule || drawRule()) : null;
    persist(g);
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'newName') addPlayer(true);
  if (e.target.id === 'newGroup') createGroup();
  if (e.target.id === 'newMember') addMember();
});

function createGroup() {
  const inp = document.getElementById('newGroup');
  const n = inp.value.trim();
  if (!n) return;
  const existing = groupList().find(x => x.toLowerCase() === n.toLowerCase());
  if (!existing) { extraGroups.push(n); addMembers(n, []); }
  addingGroup = false;
  selectGroup(existing || n);
  view = 'game'; render();
}
function addMember() {
  const inp = document.getElementById('newMember');
  const n = inp.value.trim();
  if (!n) return;
  addMembers(currentGroup(), [n]);
  const f = document.getElementById('newMember'); if (f) { f.value = ''; f.focus(); }
}
function groupMembers() { const m = metaOf(currentGroup()); return m ? m.members.slice() : []; }
const isMember = n => groupMembers().some(m => nameKey(m) === nameKey(n));
function guestPool() {
  const seen = new Map();
  setup.extra.forEach(n => seen.set(nameKey(n), n));
  games.filter(inGroup).sort(byNewest).forEach(g => g.players.forEach(p => { if (!isMember(p) && !seen.has(nameKey(p))) seen.set(nameKey(p), canonName(p)); }));
  return [...seen.values()].filter(n => !isMember(n));
}
function isPicked(n, member) { const k = nameKey(n); return member ? !setup.off[k] : !!setup.on[k]; }
function setupPlayers() { return [...groupMembers().filter(m => isPicked(m, true)), ...guestPool().filter(g => isPicked(g, false))]; }
function addPlayer(asGuest) {
  const inp = document.getElementById('newName');
  const n = inp.value.trim();
  if (!n) return;
  const name = canonName(n), k = nameKey(n);
  if (asGuest && !isMember(name)) {
    if (!setup.extra.some(x => nameKey(x) === k)) setup.extra.push(name);
    setup.on[k] = true;
  } else {
    delete setup.off[k];
    setup.extra = setup.extra.filter(x => nameKey(x) !== k);
    addMembers(currentGroup(), [name]);
  }
  inp.value = ''; render();
  const f = document.getElementById('newName'); if (f) f.focus();
}


/* ---------- Backup and sample games ---------- */
const isNums = (a, n) => Array.isArray(a) && a.length === n && a.every(v => Number.isFinite(v));
const safeId = id => typeof id === 'string' && /^[\w-]{1,80}$/.test(id);
function validGame(g) {
  if (!g || !safeId(g.id) || !Array.isArray(g.players) || g.players.length < 3 || g.players.length > 6 || !g.players.every(p => typeof p === 'string')) return false;
  if (!['active', 'finished'].includes(g.status) || !Number.isFinite(g.createdAt) || !Number.isInteger(g.totalRounds) || !g.settings || typeof g.settings !== 'object' || !Array.isArray(g.rounds)) return false;
  if (g.currentRule && !ruleById(g.currentRule)) return false;
  const n = g.players.length;
  return g.rounds.every(r => r && Number.isInteger(r.cards) && isNums(r.bids, n) && isNums(r.tricks, n) && isNums(r.scores, n) && isNums(r.totals, n) && Array.isArray(r.hits) && r.hits.length === n);
}
function readBackup(text) {
  const d = JSON.parse(text);
  if (!d || d.app !== 'wizard-tracker' || !Array.isArray(d.games) || !Array.isArray(d.groups)) throw new Error('not a backup');
  if (!d.games.every(validGame)) throw new Error('damaged game');
  if (!d.groups.every(g => g && safeId(g.id) && typeof g.name === 'string' && Array.isArray(g.members) && g.members.every(m => typeof m === 'string'))) throw new Error('damaged group');
  return d;
}
function addAll(d) {
  d.games.forEach(g => upsert(games, g));
  d.groups.forEach(g => upsert(groupsMeta, g));
  saveAll();
}
document.getElementById('exportData').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app: 'wizard-tracker', games, groups: groupsMeta }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'wizard-tracker-backup.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
document.getElementById('importData').addEventListener('click', () => document.getElementById('importFile').click());
document.getElementById('importFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  view = 'game';
  try { addAll(readBackup(await f.text())); flash('Backup restored.'); }
  catch (err) { flash('That file is not a valid backup.'); }
});
document.getElementById('loadSample').addEventListener('click', () => {
  addAll(sampleData()); view = 'board'; selectGroup('Demo table'); window.scrollTo(0, 0);
});

initStore();
