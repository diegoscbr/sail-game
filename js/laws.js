// Laws of the game: pure functions only. Units are hull lengths (L) and compass
// degrees measured clockwise from the direction the true wind blows FROM
// (0 = head to wind). World axes: x to the right, y upwind.

export const ZONE_LENGTHS = 2;        // RRS Appendix D changes the zone to two hull lengths
export const CLOSE_HAULED_DEG = 45;   // placeholder until the polar defines it (used for laylines only)

// Registry shown in the tool, so you can disagree with a specific law by id.
export const LAWS = [
  { id: 'R-tack', text: 'Port tack when heading is 0–180° from the wind, starboard when 180–360°.' },
  { id: 'R-overlap', text: 'Clear astern = whole hull behind the line abeam from the other boat\'s stern. Overlapped = neither clear astern. Only applies on the same tack, or when both are sailing more than 90° from the wind. Hulls are treated as lines (beam ignored).' },
  { id: 'R-zone', text: `A boat is in the zone when any part of her hull is within ${ZONE_LENGTHS} hull lengths of the mark.` },
  { id: 'R-leeward', text: 'On the same tack, the leeward boat is the one on the side away from the wind.' },
  { id: 'S-score', text: 'Points = finishing place. Lower team total wins. A tie goes to the team that did NOT have first place.' },
];

const rad = (d) => (d * Math.PI) / 180;
export const norm = (h) => ((h % 360) + 360) % 360;
export const angleDiff = (a, b) => { const d = Math.abs(norm(a) - norm(b)); return Math.min(d, 360 - d); };

export const dirOf = (h) => [Math.sin(rad(h)), Math.cos(rad(h))];

export function tackOf(h) {
  const n = norm(h);
  if (n < 0.5 || n > 359.5) return 'head-to-wind';
  return n < 180 ? 'port' : 'starboard';
}

export function bowStern(b) {
  const [dx, dy] = dirOf(b.hdg);
  return { bow: [b.x + dx / 2, b.y + dy / 2], stern: [b.x - dx / 2, b.y - dy / 2] };
}

// b is clear astern of a: both ends of b's hull lie behind the line abeam from a's stern.
export function clearAstern(b, a) {
  const d = dirOf(a.hdg);
  const { stern } = bowStern(a);
  const ends = Object.values(bowStern(b));
  return ends.every(([px, py]) => (px - stern[0]) * d[0] + (py - stern[1]) * d[1] < 0);
}

export function overlapApplies(a, b) {
  const sameTack = tackOf(a.hdg) === tackOf(b.hdg) && tackOf(a.hdg) !== 'head-to-wind';
  const bothDownwind = angleDiff(a.hdg, 0) > 90 && angleDiff(b.hdg, 0) > 90;
  return sameTack || bothDownwind;
}

// Returns 'overlapped' | 'a-clear-ahead' | 'b-clear-ahead' | 'not-applicable'
export function relation(a, b) {
  if (!overlapApplies(a, b)) return 'not-applicable';
  if (clearAstern(b, a)) return 'a-clear-ahead';
  if (clearAstern(a, b)) return 'b-clear-ahead';
  return 'overlapped';
}

// Is b to leeward of a? Only meaningful on the same tack.
export function isLeewardOf(b, a) {
  const h = rad(a.hdg);
  const right = [Math.cos(h), -Math.sin(h)];
  const lee = tackOf(a.hdg) === 'port' ? right : [-right[0], -right[1]];
  return (b.x - a.x) * lee[0] + (b.y - a.y) * lee[1] > 0;
}

function pointSegDist([px, py], [ax, ay], [bx, by]) {
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

export function inZone(b, mark) {
  const { bow, stern } = bowStern(b);
  return pointSegDist([mark.x, mark.y], bow, stern) <= ZONE_LENGTHS;
}

// order: boat ids in finishing order, e.g. ['A1','B1','A2','B2']; team = first letter.
export function score(order) {
  if (!Array.isArray(order) || order.length === 0) throw new Error('score: order must be a non-empty array of boat ids');
  const totals = order.reduce((t, id, i) => ({ ...t, [id[0]]: (t[id[0]] ?? 0) + i + 1 }), {});
  const teams = Object.keys(totals);
  if (teams.length !== 2) throw new Error(`score: expected exactly two teams, got ${teams.join(',')}`);
  const [t1, t2] = teams;
  const winner = totals[t1] === totals[t2]
    ? teams.find((t) => t !== order[0][0])
    : totals[t1] < totals[t2] ? t1 : t2;
  return { totals, winner };
}
