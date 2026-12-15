/* Invented games, so you can look around without typing in scores. */
function seeded(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function sampleData() {
  const rnd = seeded(11), players = ['Alex', 'Mia', 'Sam', 'Leo'], skill = [0.68, 0.58, 0.5, 0.42];
  const games = [];
  for (let k = 0; k < 6; k++) {
    const g = { id: 'sample-' + k, createdAt: Date.UTC(2026, 0, 12 + k * 9, 19), status: 'finished', group: 'Demo table', players,
      totalRounds: roundsFor(players.length), settings: { hook: false, chaos: false }, rounds: [], currentRule: null };
    while (!isDone(g)) {
      const cards = g.rounds.length + 1, tricks = players.map(() => 0);
      for (let c = 0; c < cards; c++) tricks[Math.floor(rnd() * 4)]++;
      const bids = tricks.map((t, i) => rnd() < skill[i] ? t : Math.max(0, Math.min(cards, t + (rnd() < 0.6 ? 1 : -1) * (rnd() < 0.8 ? 1 : 2))));
      g.rounds.push(Object.assign({ cards, bids, tricks, rule: null }, computeRound(finalTotals(g), bids, tricks, null)));
    }
    games.push(g);
  }
  return { games, groups: [{ id: 'sample-group', name: 'Demo table', members: players }] };
}
if (typeof module !== 'undefined') module.exports = { sampleData };
