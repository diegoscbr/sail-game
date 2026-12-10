// First 20 position snapshots for 2v2 at one windward mark, left to port.
// Geometry only, no answers: the judgments are yours to make.
// Units: hull lengths. Mark at (0,0). x to the right, y upwind. Wind from 0°.
// spd = fraction of normal boat speed (0..1).
import { dirOf, tackOf } from './laws.js';

const STBD = 315;
const PORT = 45;

// A point on a starboard approach whose track passes `off` L to the right of the mark,
// t L before drawing level with it.
const lay = (t, off = 0.4) => ({ x: off + t * Math.SQRT1_2, y: -t * Math.SQRT1_2, hdg: STBD });

// Position relative to boat `ref`: `back` L astern along ref's heading,
// `lee` L to leeward (negative = to windward). Same heading unless given.
function rel(ref, back, lee, extra = {}) {
  const [dx, dy] = dirOf(ref.hdg);
  const right = [dy, -dx];
  const l = tackOf(ref.hdg) === 'port' ? right : [-right[0], -right[1]];
  return { x: ref.x - dx * back + l[0] * lee, y: ref.y - dy * back + l[1] * lee, hdg: ref.hdg, ...extra };
}

const boat = (id, p, spd = 1) => ({ id, x: +p.x.toFixed(2), y: +p.y.toFixed(2), hdg: p.hdg, spd: p.spd ?? spd });

// Trailing pair further down the beat, so each snapshot has a full 2v2 order.
const trailers = (first = 'A2', second = 'B2') => [
  boat(first, lay(7.5, 0.9)),
  boat(second, lay(9.0, 0.2)),
];

const A1_LAY = lay(2.0); // bow just inside the zone

export const SCENARIOS = [
  {
    id: 'S01', title: 'Starboard layline: B1 clear astern of A1, just outside the zone',
    boats: [boat('A1', lay(3.2)), boat('B1', rel(lay(3.2), 1.5, 0)), ...trailers()],
  },
  {
    id: 'S02', title: 'Starboard layline: B1 overlapped inside (to leeward) at the zone',
    boats: [boat('A1', A1_LAY), boat('B1', rel(A1_LAY, 0.6, 0.7)), ...trailers()],
  },
  {
    id: 'S03', title: 'Starboard layline: B1 overlapped outside (to windward) at the zone',
    boats: [boat('A1', A1_LAY), boat('B1', rel(A1_LAY, 0.6, -0.7)), ...trailers()],
  },
  {
    id: 'S04', title: 'B1 on port converging with A1 on the starboard layline, below the zone',
    boats: [boat('A1', lay(4)), boat('B1', { x: 0.5, y: -4.0, hdg: PORT }), ...trailers()],
  },
  {
    id: 'S05', title: 'A1 overstood and slow, B1 close astern slightly to leeward',
    boats: [boat('A1', { x: 3.2, y: -1.6, hdg: STBD, spd: 0.3 }), boat('B1', rel({ x: 3.2, y: -1.6, hdg: STBD }, 1.2, 0.3)), ...trailers()],
  },
  {
    id: 'S06', title: 'At the mark: A1 starting to bear away, B1 overlapped inside',
    boats: [boat('A1', { x: 0.9, y: 0.3, hdg: 270, spd: 0.6 }), boat('B1', { x: 0.5, y: -0.4, hdg: 300, spd: 0.7 }), ...trailers()],
  },
  {
    id: 'S07', title: 'A1 sailing past the mark, B1 overlapped to windward',
    boats: [boat('A1', { x: -0.4, y: 1.0, hdg: 300, spd: 0.5 }), boat('B1', rel({ x: -0.4, y: 1.0, hdg: 300 }, 0.4, -0.7, { spd: 0.5 })), ...trailers()],
  },
  {
    id: 'S08', title: 'A1 sailing past the mark, B1 overlapped to leeward',
    boats: [boat('A1', { x: -0.4, y: 1.0, hdg: 300, spd: 0.5 }), boat('B1', rel({ x: -0.4, y: 1.0, hdg: 300 }, 0.4, 0.7, { spd: 0.5 })), ...trailers()],
  },
  {
    id: 'S09', title: 'A1 tacking inside the zone, B1 arriving on the starboard layline',
    boats: [boat('A1', { x: 0.7, y: -1.3, hdg: 0, spd: 0.4 }), boat('B1', lay(2.2)), ...trailers()],
  },
  {
    id: 'S10', title: 'A1 on port meets B1 on starboard, both inside the zone',
    boats: [boat('A1', { x: -1.2, y: -1.3, hdg: PORT }), boat('B1', lay(1.6)), ...trailers()],
  },
  {
    id: 'S11', title: 'After rounding: A1 slow directly upwind of B1 on the run',
    boats: [boat('B1', { x: -1.0, y: -4.0, hdg: 182, spd: 0.8 }), boat('A1', { x: -1.0, y: -1.5, hdg: 185, spd: 0.6 }), ...trailers('B2', 'A2')],
  },
  {
    id: 'S12', title: 'Run: B1 overlapped to leeward of A1, trying to roll past',
    boats: [boat('A1', { x: -1.5, y: -3.0, hdg: 175 }), boat('B1', { x: -0.8, y: -3.3, hdg: 175 }), ...trailers()],
  },
  {
    id: 'S13', title: 'A1 holding B1 at the layline while A2 comes in below',
    boats: [
      boat('A1', { x: 1.9, y: -0.9, hdg: STBD, spd: 0.2 }),
      boat('B1', rel({ x: 1.9, y: -0.9, hdg: STBD }, 0.7, -0.7, { spd: 0.3 })),
      boat('A2', lay(2.8, 0.2)),
      boat('B2', lay(8.0, 0.4)),
    ],
  },
  {
    id: 'S14', title: 'B1 leads into the mark, A1 close astern to windward, A2 further back to leeward',
    boats: [
      boat('B1', lay(2.0)),
      boat('A1', rel(lay(2.0), 1.4, -0.5)),
      boat('A2', rel(lay(2.0), 3.0, 0.8)),
      boat('B2', lay(8.0, 0.4)),
    ],
  },
  {
    id: 'S15', title: 'B1 and B2 lead; A1 and A2 close behind on the layline',
    boats: [
      boat('B1', lay(1.8)),
      boat('B2', lay(3.4)),
      boat('A1', lay(4.8)),
      boat('A2', rel(lay(4.8), 1.0, -0.6)),
    ],
  },
  {
    id: 'S16', title: 'Dial-up 3 L below the mark: A1 to leeward luffing B1 head to wind',
    boats: [
      boat('A1', { x: 1.0, y: -3.2, hdg: 350, spd: 0.2 }),
      boat('B1', { x: 1.6, y: -3.0, hdg: 345, spd: 0.2 }),
      ...trailers(),
    ],
  },

  // Threshold scenarios: one variable is swept and you answer yes/no. The tool
  // bisects to find where your answer flips.
  {
    id: 'T01', title: 'Threshold: how far astern B1 can be and still matter at the zone',
    boats: [boat('A1', A1_LAY), boat('B1', rel(A1_LAY, 0.6, 0.7)), ...trailers()],
    threshold: { boat: 'B1', field: 'pos', axis: [Math.SQRT1_2, -Math.SQRT1_2], min: 0, max: 1.6, unit: 'L astern', question: 'Does A1 still control B1 into the mark?' },
  },
  {
    id: 'T02', title: 'Threshold: how far downwind A1\'s wind shadow reaches on the run',
    boats: [boat('A1', { x: -1.0, y: -1.5, hdg: 182 }), boat('B1', { x: -1.0, y: -2.7, hdg: 182 }), ...trailers()],
    threshold: { boat: 'B1', field: 'pos', axis: [0, -1], min: 0, max: 8, unit: 'L downwind', question: 'Is B1 noticeably slowed by A1\'s wind shadow?' },
  },
  {
    id: 'T03', title: 'Threshold: how far above the layline A1 can hold B1',
    boats: [boat('A1', lay(2.5, 0.8), 0.4), boat('B1', rel(lay(2.5, 0.8), 0.8, -0.5, { spd: 0.4 })), ...trailers()],
    threshold: { boat: 'A1', field: 'pos', axis: [Math.SQRT1_2, Math.SQRT1_2], min: 0, max: 3, unit: 'L above layline', question: 'Is the trap still worth it for team A from here?', moveAlso: ['B1'] },
  },
  {
    id: 'T04', title: 'Threshold: how slow A1 must be to stop B1 getting through to leeward',
    boats: [boat('A1', { x: 1.9, y: -0.9, hdg: STBD }), boat('B1', rel({ x: 1.9, y: -0.9, hdg: STBD }, 0.9, 0.2)), ...trailers()],
    threshold: { boat: 'A1', field: 'spd', min: 0, max: 1, unit: '× normal speed', question: 'Does A1 stop B1 getting through to leeward?' },
  },
];
