// Records live in data/records.jsonl, written by serve.mjs. Each save appends one
// record; a later judgment for the same scenario is a revision, and the latest wins.

export const emptyStore = () => ({ judgments: [], disagreements: [], customScenarios: [] });

const LIST = { judgment: 'judgments', disagreement: 'disagreements', scenario: 'customScenarios' };
export const addToStore = (store, rec) => ({ ...store, [LIST[rec.kind]]: [...store[LIST[rec.kind]], rec] });

export async function loadStore() {
  const res = await fetch('/api/records');
  if (!res.ok) throw new Error(`Could not load saved records (HTTP ${res.status}). Is serve.mjs running?`);
  return (await res.json()).reduce(addToStore, emptyStore());
}

export async function saveRecord(rec) {
  const res = await fetch('/api/records', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(rec) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Save failed (HTTP ${res.status}).`);
  return body;
}

export const latestJudgment = (store, scenarioId) => store.judgments.findLast((j) => j.scenarioId === scenarioId) ?? null;
