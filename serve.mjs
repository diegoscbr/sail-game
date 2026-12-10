// Local server: serves the app and appends every save to data/records.jsonl.
// Run: node serve.mjs   (then open http://localhost:8765)
import { createServer } from 'node:http';
import { readFile, appendFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const PORT = Number(process.env.PORT) || 8765;
const ROOT = resolve(import.meta.dirname);
const DATA = join(ROOT, 'data', 'records.jsonl');
const KINDS = new Set(['judgment', 'disagreement', 'scenario']);
const MAX_BODY = 1_000_000;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.css': 'text/css' };

const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'content-type': type });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

async function readRecords() {
  const text = await readFile(DATA, 'utf8').catch((err) => (err.code === 'ENOENT' ? '' : Promise.reject(err)));
  return text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw new Error('Body too large.');
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function parseRecord(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) throw new Error('Record must be a JSON object.');
  if (!KINDS.has(r.kind)) throw new Error(`Record kind must be one of ${[...KINDS].join(', ')}.`);
  if (typeof r.id !== 'string' || !r.id) throw new Error('Record needs a string id.');
  if (typeof r.scenarioId !== 'string' || !r.scenarioId) throw new Error('Record needs a scenarioId.');
  return { ...r, savedAt: new Date().toISOString() };
}

async function api(req, res) {
  if (req.method === 'GET') return send(res, 200, await readRecords());
  if (req.method === 'POST') {
    const rec = parseRecord(await readBody(req));
    await mkdir(join(ROOT, 'data'), { recursive: true });
    await appendFile(DATA, `${JSON.stringify(rec)}\n`);
    return send(res, 201, rec);
  }
  return send(res, 405, { error: 'Use GET or POST.' });
}

async function staticFile(req, res) {
  const rel = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
  const path = resolve(ROOT, rel);
  if (!path.startsWith(ROOT + '/') || rel.startsWith('data') || rel.startsWith('.')) return send(res, 404, 'Not found', 'text/plain');
  const body = await readFile(path).catch(() => null);
  return body ? send(res, 200, body, TYPES[extname(path)] ?? 'application/octet-stream') : send(res, 404, 'Not found', 'text/plain');
}

createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/api/records')) return await api(req, res);
    return await staticFile(req, res);
  } catch (err) {
    console.error(`${req.method} ${req.url} failed:`, err);
    send(res, 400, { error: err.message });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Position judge on http://localhost:${PORT} — saves go to ${DATA}`));
