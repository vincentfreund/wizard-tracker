/* A round: every player bids how many tricks they will take, then takes some.
   Exact bid: 20 + 10 per trick. Miss: -10 per trick off. A spell can bend this. */
const RULES = [
  { id: 'double',     kind: 'auto',  sym: '×2',  title: 'Double stakes', text: 'Every score this round counts double.' },
  { id: 'mercy',      kind: 'auto',  sym: '½',   title: 'Mercy', text: 'A miss costs −5 per trick off instead of −10.' },
  { id: 'sharp',      kind: 'auto',  sym: '+10', title: 'Sharp shooter', text: 'An exact bid earns an extra +10.' },
  { id: 'zerohero',   kind: 'auto',  sym: '0',   title: 'Zero hero', text: 'Bid 0 and take 0 tricks for an extra +30.' },
  { id: 'heavy',      kind: 'auto',  sym: '−20', title: 'Heavy hand', text: 'A miss costs −20 per trick off instead of −10.' },
  { id: 'underdog',   kind: 'auto',  sym: '▲',   title: "Underdog's luck", text: 'Whoever is in last place going in gets +20. Skipped if everyone is level.' },
  { id: 'crowntax',   kind: 'auto',  sym: '−10', title: 'Crown tax', text: 'Whoever leads going in pays −10. Skipped if everyone is level.' },
  { id: 'allornothing', kind: 'auto', sym: '!',  title: 'All or nothing', text: 'Any miss costs a flat −30, however close.' },
  { id: 'safe',       kind: 'auto',  sym: '☂',   title: 'Safe round', text: 'Nobody loses points: a miss scores 0.' },
  { id: 'triple',     kind: 'auto',  sym: '×3',  title: 'Triple trouble', text: 'Misses cost triple.' },
  { id: 'highroller', kind: 'auto',  sym: '3+',  title: 'High roller', text: 'Hit an exact bid of 3 or more tricks for an extra +15.' },
  { id: 'closecall',  kind: 'auto',  sym: '±1',  title: 'Close call', text: 'Missing by exactly one trick costs nothing.' },
  { id: 'gentle',     kind: 'auto',  sym: '↘',   title: 'Gentle overtakes', text: 'Taking more tricks than you bid costs −5 per extra trick. Taking fewer still costs −10.' },
  { id: 'blind',      kind: 'mixed', sym: '?',   title: 'Blind bid', text: 'Bid before you look at your cards. Exact bids earn an extra +15.' },
  { id: 'silent',     kind: 'play',  sym: '∅',   title: 'Silent bids', text: 'No talking. Everyone shows their bid on their fingers at the same time (a fist is 0).' },
  { id: 'reverse',    kind: 'play',  sym: '↺',   title: 'Reverse', text: 'Bidding and play go the other way round the table.' },
  { id: 'whisper',    kind: 'play',  sym: '…',   title: 'Whisper round', text: 'No table talk once play starts. A word costs you a trick, in spirit.' },
  { id: 'trumpless',  kind: 'play',  sym: '✕',   title: 'No trump', text: 'Ignore the trump suit this round. Wizards and Jesters still work.' },
  { id: 'passleft',   kind: 'play',  sym: '←',   title: 'Pass left', text: 'Before bidding, everyone passes one card face down to the player on their left.' },
  { id: 'crystal',    kind: 'play',  sym: '◉',   title: 'Crystal ball', text: 'After the bids, everyone shows one card of their choice to the table.' },
  { id: 'dealerpick', kind: 'play',  sym: '♦',   title: "Dealer's choice", text: 'The dealer picks the trump suit after looking at their own cards.' },
];
const KIND_LABEL = { auto: 'Scored automatically', play: 'Play rule', mixed: 'Played and scored' };
const ruleById = id => RULES.find(r => r.id === id);

function computeRound(prev, bids, tricks, ruleId) {
  const lo = Math.min(...prev), hi = Math.max(...prev), spread = hi !== lo;
  const hits = [], scores = [];
  bids.forEach((b, i) => {
    const t = tricks[i], diff = Math.abs(b - t), hit = diff === 0;
    let s = hit ? 20 + 10 * t : -10 * diff;
    switch (ruleId) {
      case 'double': s *= 2; break;
      case 'mercy': if (!hit) s = -5 * diff; break;
      case 'sharp': if (hit) s += 10; break;
      case 'zerohero': if (hit && b === 0) s += 30; break;
      case 'heavy': if (!hit) s = -20 * diff; break;
      case 'underdog': if (spread && prev[i] === lo) s += 20; break;
      case 'crowntax': if (spread && prev[i] === hi) s -= 10; break;
      case 'allornothing': if (!hit) s = -30; break;
      case 'safe': if (!hit) s = 0; break;
      case 'triple': if (!hit) s *= 3; break;
      case 'highroller': if (hit && t >= 3) s += 15; break;
      case 'closecall': if (diff === 1) s = 0; break;
      case 'gentle': if (!hit && t > b) s = -5 * diff; break;
      case 'blind': if (hit) s += 15; break;
    }
    hits.push(hit); scores.push(s);
  });
  return { scores, hits, totals: prev.map((p, i) => p + scores[i]) };
}
const roundsFor = n => Math.floor(60 / n);

/* ---------- Game helpers ---------- */
const PCOL = ['#5B3FA0', '#D0572B', '#14906A', '#B8891F', '#2F6FC0', '#B03060'];   /* validated, fixed order */
const finalTotals = g => g.rounds.length ? g.rounds[g.rounds.length - 1].totals : g.players.map(() => 0);
const isDone = g => g.rounds.length >= g.totalRounds;
function winnersOf(g) { const t = finalTotals(g); const m = Math.max(...t); return g.players.filter((_, i) => t[i] === m); }
function losersOf(g) { const t = finalTotals(g); const m = Math.min(...t); return g.players.filter((_, i) => t[i] === m); }
const placeOf = (t, i) => 1 + t.filter(v => v > t[i]).length;
const signed = n => n > 0 ? '+' + n : String(n);

if (typeof module !== 'undefined') module.exports = { RULES, computeRound, roundsFor, finalTotals, winnersOf, losersOf, placeOf };
