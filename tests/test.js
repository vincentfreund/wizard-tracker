const test = require('node:test'), assert = require('node:assert');
const { RULES, computeRound, roundsFor } = require('../scoring.js');
const z = [0, 0, 0];

test('an exact bid scores 20 plus 10 per trick', () => assert.deepEqual(computeRound(z, [0, 1, 2], [0, 1, 2]).scores, [20, 30, 40]));
test('a miss costs 10 per trick off', () => assert.deepEqual(computeRound(z, [2, 0, 1], [0, 3, 1]).scores, [-20, -30, 30]));
test('totals carry over', () => assert.deepEqual(computeRound([50, -10, 0], [1, 0, 0], [1, 0, 0]).totals, [80, 10, 20]));
test('the game length depends on the number of players', () => assert.deepEqual([3, 4, 5, 6].map(roundsFor), [20, 15, 12, 10]));
test('safe round: a miss scores 0', () => assert.deepEqual(computeRound(z, [1, 0, 0], [0, 1, 0], 'safe').scores, [0, 0, 20]));
test('close call: off by one costs nothing', () => assert.deepEqual(computeRound(z, [1, 2, 0], [0, 0, 3], 'closecall').scores, [0, -20, -30]));
test('underdog is skipped when everyone is level', () => { assert.deepEqual(computeRound(z, [0, 0, 1], [0, 0, 1], 'underdog').scores, [20, 20, 30]); assert.deepEqual(computeRound([0, 10, 20], [0, 0, 1], [0, 0, 1], 'underdog').scores, [40, 20, 30]); });
test('rule ids are unique', () => assert.equal(new Set(RULES.map(r => r.id)).size, RULES.length));
