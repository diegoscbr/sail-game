// Loads the boat concept SVG (an animation of <g class="f"> pixel frames) and turns
// it into heading-indexed sprites. Headings are measured from the hull pixels, so
// editing the art needs no hand-kept table.
import { tackOf, angleDiff } from './laws.js';

const WATER = new Set(['#3C7AB8', '#2A5F96']);
const HULL = new Set(['#33478A', '#26386E', '#8C9AB8', '#6E7B9E', '#8C93A8', '#1C1C4A']);
export const TEAM_COLORS = {
  A: {},                                                               // the concept's blue
  B: { '#33478A': '#A8443A', '#26386E': '#7A2E2A', '#1C1C4A': '#4A1C22' }, // placeholder red
};
// ponytail: mid-tack and mid-gybe frames of this particular SVG, where the sails are
// between sides. Re-check if the art's frame order changes.
const SKIP = new Set([11, 12, 13, 61, 62, 63, 64, 65]);
const FRAME = 72;

function parseFrames(svgText) {
  const groups = [...svgText.matchAll(/<g class="f"[^>]*>([\s\S]*?)<\/g>/g)].map((m) => m[1]);
  if (groups.length === 0) throw new Error('Boat SVG has no animation frames (<g class="f">).');
  const rectRe = /<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#[0-9A-Fa-f]{6})"\/>/g;
  return groups.map((g) => [...g.matchAll(rectRe)]
    .map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4], c: m[5].toUpperCase() }))
    .filter((r) => !WATER.has(r.c)));
}

// Principal axis of the hull pixels → axis angle (compass, mod 180), centre and length.
function hullAxis(rects) {
  const pts = rects.filter((r) => HULL.has(r.c))
    .flatMap((r) => Array.from({ length: r.w * r.h }, (_, k) => [r.x + (k % r.w) + 0.5, r.y + Math.floor(k / r.w) + 0.5]));
  const n = pts.length;
  const cx = pts.reduce((s, p) => s + p[0], 0) / n;
  const cy = pts.reduce((s, p) => s + p[1], 0) / n;
  const [sxx, syy, sxy] = pts.reduce(([a, b, c], [x, y]) => [a + (x - cx) ** 2, b + (y - cy) ** 2, c + (x - cx) * (y - cy)], [0, 0, 0]);
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const len = 2 * Math.max(...pts.map(([x, y]) => Math.abs((x - cx) * Math.cos(ang) + (y - cy) * Math.sin(ang))));
  return { axis: ((ang * 180) / Math.PI + 90 + 180) % 180, cx, cy, len };
}

// The axis gives the heading only up to 180°. The animation turns smoothly, so pick
// the candidate nearest the previous frame's heading (frame 0 points upwind).
function unwrapHeadings(axes) {
  return axes.reduce((out, a) => {
    const prev = out.length ? out[out.length - 1] : 0;
    const pick = angleDiff(a, prev) <= angleDiff(a + 180, prev) ? a : (a + 180) % 360;
    return [...out, pick];
  }, []);
}

function drawFrame(rects, palette) {
  const cv = document.createElement('canvas');
  cv.width = FRAME; cv.height = FRAME;
  const ctx = cv.getContext('2d');
  rects.forEach((r) => { ctx.fillStyle = palette[r.c] ?? r.c; ctx.fillRect(r.x, r.y, r.w, r.h); });
  return cv;
}

export async function loadSprites(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load boat art from ${url} (HTTP ${res.status}).`);
  const frames = parseFrames(await res.text());
  const axes = frames.map(hullAxis);
  const hdgs = unwrapHeadings(axes.map((a) => a.axis));
  const meta = frames.map((_, i) => ({ i, hdg: hdgs[i], cx: axes[i].cx, cy: axes[i].cy }));
  const lens = axes.map((a) => a.len).sort((a, b) => a - b);
  const hullLen = lens[Math.floor(lens.length / 2)];
  const canvases = Object.fromEntries(Object.entries(TEAM_COLORS).map(([t, pal]) => [t, frames.map((r) => drawFrame(r, pal))]));
  const usable = meta.filter((m) => !SKIP.has(m.i));

  const pick = (hdg) => {
    const tack = tackOf(hdg);
    const pool = tack === 'head-to-wind' ? usable : usable.filter((m) => tackOf(m.hdg) === tack);
    return pool.reduce((best, m) => (angleDiff(m.hdg, hdg) < angleDiff(best.hdg, hdg) ? m : best));
  };
  return { meta, hullLen, canvases, pick };
}
