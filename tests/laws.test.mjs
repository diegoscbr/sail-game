// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tackOf, relation, isLeewardOf, inZone, score } from '../js/laws.js';

test('tack from heading', () => {
  assert.equal(tackOf(45), 'port');
  assert.equal(tackOf(315), 'starboard');
  assert.equal(tackOf(0), 'head-to-wind');
  assert.equal(tackOf(-45), 'starboard');
});

test('clear ahead / overlapped on the same tack', () => {
  const a = { x: 0, y: 0, hdg: 315 };
  const behind = (d, lat = 0) => ({ x: a.x + 0.7071 * d + -0.7071 * lat, y: a.y - 0.7071 * d - 0.7071 * lat, hdg: 315 });
  assert.equal(relation(a, behind(1.2)), 'a-clear-ahead');   // 0.2 L gap
  assert.equal(relation(a, behind(0.6, 0.7)), 'overlapped');
  assert.equal(relation(behind(1.2), a), 'b-clear-ahead');
});

test('opposite tacks upwind: overlap does not apply', () => {
  assert.equal(relation({ x: 0, y: 0, hdg: 315 }, { x: 0.3, y: 0, hdg: 45 }), 'not-applicable');
});

test('both > 90° from the wind: overlap applies across tacks', () => {
  assert.equal(relation({ x: 0, y: 0, hdg: 170 }, { x: 0.5, y: 0, hdg: 190 }), 'overlapped');
});

test('leeward side', () => {
  const a = { x: 0, y: 0, hdg: 315 };                 // starboard: leeward is to the left
  assert.equal(isLeewardOf({ x: -0.5, y: -0.5, hdg: 315 }, a), true);
  assert.equal(isLeewardOf({ x: 0.5, y: 0.5, hdg: 315 }, a), false);
  const p = { x: 0, y: 0, hdg: 45 };                  // port: leeward is to the right
  assert.equal(isLeewardOf({ x: 0.5, y: -0.5, hdg: 45 }, p), true);
});

test('zone uses nearest point of the hull', () => {
  const mark = { x: 0, y: 0 };
  assert.equal(inZone({ x: 0, y: -2.4, hdg: 0 }, mark), true);  // bow at 1.9 L
  assert.equal(inZone({ x: 0, y: -2.6, hdg: 0 }, mark), false); // bow at 2.1 L
});

test('2v2 scoring, every finishing order', () => {
  const perms = (xs) => xs.length <= 1 ? [xs] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
  for (const order of perms(['A1', 'A2', 'B1', 'B2'])) {
    const places = order.map((id) => id[0]);
    const firstTeam = places[0];
    const partnerPlace = places.indexOf(firstTeam, 1) + 1;         // 2, 3 or 4
    const expected = partnerPlace <= 3 ? firstTeam : (firstTeam === 'A' ? 'B' : 'A'); // 1-4 vs 2-3 tie → no-first wins
    assert.equal(score(order).winner, expected, order.join(','));
  }
});

test('3v3: 1-2-6 beats 3-4-5; 1-4-6 (11) loses to 2-3-5 (10)', () => {
  assert.equal(score(['A', 'A', 'B', 'B', 'B', 'A']).winner, 'A');
  assert.equal(score(['A', 'B', 'B', 'A', 'B', 'A']).winner, 'B');
});
