// Draws one snapshot on a canvas: water, laylines, zone, mark, boats, overlays.
import { ZONE_LENGTHS, CLOSE_HAULED_DEG, bowStern, dirOf } from './laws.js';

const C = {
  water: '#1E4A7A', glint: '#3C7AB8', glintDark: '#2A5F96', mark: '#D97757', ink: '#1C1020',
  cream: '#F0E6D8', line: 'rgba(240,230,216,0.45)', faint: 'rgba(240,230,216,0.22)', A: '#7FA8D6', B: '#E08A6E',
};
const MARK = { x: 0, y: 0 };

// Fit the boats and mark into the canvas. Returns world↔screen transforms.
export function fitView(canvas, boats) {
  const xs = [...boats.map((b) => b.x), MARK.x - ZONE_LENGTHS, MARK.x + ZONE_LENGTHS];
  const ys = [...boats.map((b) => b.y), MARK.y - ZONE_LENGTHS, MARK.y + ZONE_LENGTHS];
  const pad = 1.6;
  const [x0, x1, y0, y1] = [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...ys) - pad, Math.max(...ys) + pad];
  const scale = Math.min(canvas.width / (x1 - x0), canvas.height / (y1 - y0));
  const ox = (canvas.width - (x1 - x0) * scale) / 2;
  const oy = (canvas.height - (y1 - y0) * scale) / 2;
  return {
    scale,
    toScreen: (x, y) => [ox + (x - x0) * scale, canvas.height - oy - (y - y0) * scale],
    toWorld: (sx, sy) => [x0 + (sx - ox) / scale, y0 + (canvas.height - oy - sy) / scale],
  };
}

function water(ctx, w, h, px) {
  ctx.fillStyle = C.water; ctx.fillRect(0, 0, w, h);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const n = Math.floor((w * h) / (px * px * 90));
  for (let i = 0; i < n; i++) {
    const x = Math.floor((rnd() * w) / px) * px, y = Math.floor((rnd() * h) / px) * px, len = (2 + Math.floor(rnd() * 2)) * px;
    ctx.fillStyle = C.glint; ctx.fillRect(x, y, len, px);
    ctx.fillStyle = C.glintDark; ctx.fillRect(x + px, y + px, len, px);
  }
}

function dashedLine(ctx, [ax, ay], [bx, by], color, dash = [6, 6]) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.setLineDash(dash);
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.restore();
}

function course(ctx, view, opts) {
  const [mx, my] = view.toScreen(MARK.x, MARK.y);
  if (opts.laylines) {
    [180 - CLOSE_HAULED_DEG, 180 + CLOSE_HAULED_DEG].forEach((h) => {
      const [dx, dy] = dirOf(h);
      dashedLine(ctx, [mx, my], view.toScreen(MARK.x + dx * 30, MARK.y + dy * 30), C.faint, [3, 7]);
    });
  }
  if (opts.zone) {
    ctx.save(); ctx.strokeStyle = C.line; ctx.setLineDash([8, 6]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mx, my, ZONE_LENGTHS * view.scale, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  const r = Math.max(5, view.scale * 0.16);
  ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(mx, my, r + 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.mark; ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.fill();
}

function abeamLine(ctx, view, b) {
  const { stern } = bowStern(b);
  const [dx, dy] = dirOf(b.hdg);
  const a = view.toScreen(stern[0] - dy * 4, stern[1] + dx * 4);
  const c = view.toScreen(stern[0] + dy * 4, stern[1] - dx * 4);
  dashedLine(ctx, a, c, b.id[0] === 'A' ? 'rgba(127,168,214,0.6)' : 'rgba(224,138,110,0.6)', [2, 5]);
}

function boatSprite(ctx, view, sprites, b, selected) {
  const m = sprites.pick(b.hdg);
  const img = sprites.canvases[b.id[0]]?.[m.i];
  if (!img) throw new Error(`No sprite for team ${b.id[0]} (boat ids must start with A or B).`);
  const k = view.scale / sprites.hullLen;
  const [sx, sy] = view.toScreen(b.x, b.y);
  ctx.save();
  ctx.translate(sx, sy);
  if (selected) { ctx.strokeStyle = C.cream; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, view.scale * 0.75, 0, Math.PI * 2); ctx.stroke(); }
  ctx.rotate(((b.hdg - m.hdg) * Math.PI) / 180);
  ctx.scale(k, k);
  ctx.drawImage(img, -m.cx, -m.cy);
  ctx.restore();
}

function speedArrow(ctx, view, b) {
  const { bow } = bowStern(b);
  const [dx, dy] = dirOf(b.hdg);
  const len = 0.2 + 1.2 * b.spd;
  dashedLine(ctx, view.toScreen(...bow), view.toScreen(bow[0] + dx * len, bow[1] + dy * len), C.cream, [2, 3]);
}

function label(ctx, view, b) {
  const [sx, sy] = view.toScreen(b.x, b.y);
  const text = b.spd < 1 ? `${b.id} ${Math.round(b.spd * 100)}%` : b.id;
  ctx.font = 'bold 13px ui-monospace, Menlo, monospace';
  const w = ctx.measureText(text).width;
  const y = sy - view.scale * 0.85;
  ctx.fillStyle = C.ink; ctx.fillRect(sx - w / 2 - 4, y - 11, w + 8, 16);
  ctx.fillStyle = b.id[0] === 'A' ? C.A : C.B; ctx.fillText(text, sx - w / 2, y + 1);
}

function windAndScale(ctx, view, w) {
  ctx.fillStyle = C.cream; ctx.font = '12px ui-monospace, Menlo, monospace';
  ctx.fillText('WIND', w - 56, 20);
  dashedLine(ctx, [w - 40, 26], [w - 40, 62], C.cream, []);
  ctx.beginPath(); ctx.moveTo(w - 46, 54); ctx.lineTo(w - 40, 64); ctx.lineTo(w - 34, 54); ctx.fillStyle = C.cream; ctx.fill();
  ctx.fillRect(12, 18, view.scale, 3);
  ctx.fillText('1 hull length', 12, 36);
}

export function draw(canvas, view, sprites, boats, opts, selectedId) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  water(ctx, canvas.width, canvas.height, Math.max(2, Math.round(view.scale / sprites.hullLen)));
  course(ctx, view, opts);
  if (opts.abeam) boats.forEach((b) => abeamLine(ctx, view, b));
  boats.forEach((b) => boatSprite(ctx, view, sprites, b, b.id === selectedId));
  if (opts.speed) boats.forEach((b) => speedArrow(ctx, view, b));
  if (opts.labels) boats.forEach((b) => label(ctx, view, b));
  windAndScale(ctx, view, canvas.width);
}
