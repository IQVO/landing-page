#!/usr/bin/env node
// Collects the partner onboarding pages' data (ADR 0008): proves every call the journeys in model/onboarding/ name
// against the producers' own OpenAPI documents and writes data/onboarding.json. The model carries prose, an
// operationId and an example body; method, path, parameters, fields and responses are read here, never typed.
//
//   node scripts/collect-onboarding.mjs                       # validate everything, write data/onboarding.json
//   node scripts/collect-onboarding.mjs --check <file>        # validate ONE journey file (exit 1 on error), writes nothing
//   node scripts/collect-onboarding.mjs --record <transcript> # map a hand run's calls to operationIds -> model/onboarding/verified.json
//   WS_ROOT=/path/to/warehouse-systems node scripts/collect-onboarding.mjs
//
// It refuses to write when a journey:
//   * names a context with no clone, no apis/openapi.yaml or no gateway route in warehouse-infra,
//   * names an operationId the context's spec does not have,
//   * carries an example body that misses a required field, has a field the schema does not know (bodies are
//     decoded strictly), breaks an enum, or holds a GTIN/SSCC with a wrong GS1 check digit,
//   * passes a query parameter the operation does not declare, or omits a required one,
//   * uses an actor or a phase model/onboarding/portal.json does not define.
// Needs python3 with PyYAML (scripts/yaml_to_json.py): Node has no YAML parser.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const REPO = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const ROOT = process.env.WS_ROOT || path.resolve(REPO, '..');
const MODEL = path.join(REPO, 'model', 'onboarding');
const INFRA = 'warehouse-infra';
const GATEWAY = 'http://localhost:8000';
const LANES = ['vendor', 'seller'];

function git(repo, ...args) {
  try {
    return execFileSync('git', ['-C', path.join(ROOT, repo), ...args], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return null; }
}
const show = (repo, p) => git(repo, 'show', `origin/develop:${p}`);
function yaml(text, what) {
  try {
    return JSON.parse(execFileSync('python3', [path.join(REPO, 'scripts', 'yaml_to_json.py')], { input: text, encoding: 'utf8', maxBuffer: 64 << 20 }));
  } catch (e) { throw new Error(`cannot parse ${what}: ${String(e.stderr || e.message).trim()}`); }
}
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const firstSentence = (s) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); const m = t.match(/^(.*?[.!?])(\s|$)/); return m ? m[1] : t; };
const gs1ok = (d) => { const b = d.slice(0, -1).split('').reverse(); const s = b.reduce((a, c, i) => a + Number(c) * (i % 2 === 0 ? 3 : 1), 0); return (10 - (s % 10)) % 10 === Number(d.slice(-1)); };

// ---------------------------------------------------------------- sources: one spec + one gateway prefix per context
const specs = new Map();
function source(ctx) {
  if (specs.has(ctx)) return specs.get(ctx);
  const text = show(ctx, 'apis/openapi.yaml');
  if (text == null) throw new Error(`${ctx}: no clone under ${ROOT} or no apis/openapi.yaml on origin/develop`);
  const doc = yaml(text, `${ctx} apis/openapi.yaml`);
  const values = show(INFRA, `helm-values/${ctx}.yaml`);
  if (values == null) throw new Error(`${ctx}: no helm-values/${ctx}.yaml in ${INFRA} origin/develop (no gateway route)`);
  const prefix = yaml(values, `${INFRA} helm-values/${ctx}.yaml`)?.gatewayApi?.hosts?.[0]?.path;
  if (!prefix) throw new Error(`${ctx}: ${INFRA} helm-values/${ctx}.yaml declares no gatewayApi.hosts[0].path`);
  const deref = (s, seen = 0) => {
    let cur = s;
    while (cur && cur.$ref && seen++ < 20) cur = cur.$ref.split('/').slice(1).reduce((o, k) => o?.[k], doc);
    return cur || {};
  };
  const ops = new Map();
  for (const [p, item] of Object.entries(doc.paths || {})) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      const o = item[method];
      if (!o || !o.operationId) continue;
      ops.set(o.operationId, { method: method.toUpperCase(), path: p, op: o, shared: item.parameters || [] });
    }
  }
  const src = { ctx, doc, prefix, deref, ops, sha: (git(ctx, 'rev-parse', '--short', 'origin/develop') || '').trim(), title: doc.info?.title || ctx };
  specs.set(ctx, src);
  return src;
}

const typeOf = (src, s0) => {
  const s = src.deref(s0);
  if (s.type === 'array') { const it = src.deref(s.items); return `array of ${it.type === 'object' || it.properties ? 'objects' : (it.type || 'values')}`; }
  if (s.type === 'object' || s.properties) return 'object';
  return s.type || 'value';
};

function describe(src, opId) {
  const hit = src.ops.get(opId);
  if (!hit) return null;
  const { method, op, shared } = hit;
  const params = [...shared, ...(op.parameters || [])].map((p) => src.deref(p)).map((p) => ({ name: p.name, in: p.in, required: !!p.required, text: clip(firstSentence(p.description), 150) }));
  const media = op.requestBody?.content?.['application/json'];
  const schema = media ? src.deref(media.schema) : null;
  const required = new Set(schema?.required || []);
  const fields = Object.entries(schema?.properties || {}).map(([name, raw]) => {
    const s = src.deref(raw);
    return { name, required: required.has(name), type: typeOf(src, raw), enum: s.enum || null, pattern: s.pattern || null, text: clip(firstSentence(s.description), 150) };
  });
  const responses = Object.entries(op.responses || {}).map(([status, r]) => ({ status: Number(status), text: clip(firstSentence(src.deref(r).description), 170) })).sort((a, b) => a.status - b.status);
  return {
    context: src.ctx, operationId: opId, method, path: hit.path, url: `${src.prefix}${hit.path}`, summary: clip(op.summary, 140),
    params, hasBody: !!media, bodyRequired: !!op.requestBody?.required, fields, responses,
    idempotencyKey: params.some((p) => p.in === 'header' && p.name === 'Idempotency-Key'),
    async: responses.some((r) => r.status === 202),
    success: responses.filter((r) => r.status >= 200 && r.status < 300).map((r) => r.status),
    docs: `/network/api-reference/rest/${src.ctx}/${kebab(opId)}`,
  };
}

// walks an example against the schema: required present, nothing unknown, enums respected, GS1 check digits
function checkExample(src, schema0, value, where, E) {
  const s = src.deref(schema0);
  if (value === null || value === undefined) return;
  if (s.type === 'array') { if (!Array.isArray(value)) return E(`${where}: expected an array`); value.forEach((v, i) => checkExample(src, s.items, v, `${where}[${i}]`, E)); return; }
  if (s.type === 'object' || s.properties) {
    if (typeof value !== 'object' || Array.isArray(value)) return E(`${where}: expected an object`);
    for (const r of s.required || []) if (!(r in value)) E(`${where}: required field "${r}" is missing`);
    const open = s.additionalProperties && typeof s.additionalProperties === 'object';
    for (const [k, v] of Object.entries(value)) {
      const sub = s.properties?.[k] || (open ? s.additionalProperties : null);
      if (!sub) { if (s.properties) E(`${where}: field "${k}" is not in the schema (bodies are decoded strictly)`); continue; }
      checkExample(src, sub, v, `${where}.${k}`, E);
      if (typeof v === 'string' && /^(gtin|childGtin)$/i.test(k) && !gs1ok(v)) E(`${where}.${k}: "${v}" has a wrong GS1 check digit`);
      if (typeof v === 'string' && /sscc$/i.test(k) && !gs1ok(v)) E(`${where}.${k}: "${v}" has a wrong GS1 check digit`);
    }
    return;
  }
  if (s.enum && !s.enum.includes(value)) E(`${where}: "${value}" is not one of ${s.enum.join(', ')}`);
  if (s.pattern && typeof value === 'string' && !new RegExp(s.pattern).test(value)) E(`${where}: "${value}" does not match ${s.pattern}`);
  if (s.type === 'integer' && !Number.isInteger(value)) E(`${where}: expected an integer`);
  if (s.type === 'boolean' && typeof value !== 'boolean') E(`${where}: expected a boolean`);
  if (s.type === 'string' && typeof value !== 'string') E(`${where}: expected a string`);
}

// ---------------------------------------------------------------- validate one journey, return its resolved form
function resolveLane(model, portal, verified, label) {
  const errs = [];
  const E = (m) => errs.push(`${label}: ${m}`);
  for (const k of ['lane', 'title', 'short', 'who', 'outcome']) if (!model[k]) E(`"${k}" is missing`);
  if (!Array.isArray(model.prerequisites) || !model.prerequisites.length) E('prerequisites are missing');
  const seen = new Set();
  const steps = [];
  for (const st of model.steps || []) {
    const w = `step ${st.id}`;
    if (!st.id || seen.has(st.id)) E(`${w}: id missing or repeated`);
    seen.add(st.id);
    if (!st.title || !st.why) E(`${w}: title and why are required`);
    if (!portal.actors[st.actor]) E(`${w}: actor "${st.actor}" is not defined in portal.json`);
    if (!portal.phases[st.phase]) E(`${w}: phase "${st.phase}" is not defined in portal.json`);
    if (!Array.isArray(st.calls) || !st.calls.length) E(`${w}: at least one call is required`);
    const calls = [];
    for (const c of st.calls || []) {
      if (!portal.contexts[c.context]) { E(`${w}: context "${c.context}" is not defined in portal.json`); continue; }
      let src;
      try { src = source(c.context); } catch (e) { E(`${w}: ${e.message}`); continue; }
      const d = describe(src, c.operationId);
      if (!d) { E(`${w}: operationId "${c.operationId}" is not in ${c.context} apis/openapi.yaml`); continue; }
      const cw = `${w} ${c.operationId}`;
      const media = src.ops.get(c.operationId).op.requestBody?.content?.['application/json'];
      if (c.example !== undefined) {
        if (!media) E(`${cw}: an example body is given but the operation takes none`);
        else checkExample(src, media.schema, c.example, `${cw} example`, E);
      }
      const q = c.query || {};
      const declared = new Map(d.params.filter((p) => p.in === 'query').map((p) => [p.name, p]));
      for (const k of Object.keys(q)) if (!declared.has(k)) E(`${cw}: query parameter "${k}" is not declared by the operation`);
      if (c.query) for (const p of declared.values()) if (p.required && !(p.name in q)) E(`${cw}: required query parameter "${p.name}" is missing`);
      const v = verified.byOp.get(`${c.context}/${c.operationId}`);
      calls.push({ ...d, example: c.example ?? null, query: c.query || null, note: c.note || null, verified: v ? v.status : null });
    }
    steps.push({ id: st.id, title: st.title, phase: st.phase, actor: st.actor, why: st.why, tips: st.tips || [], keep: st.keep || null, calls });
  }
  return { errs, lane: { lane: model.lane, title: model.title, short: model.short, who: model.who, outcome: model.outcome, prerequisites: model.prerequisites || [], steps } };
}

function loadVerified() {
  const f = path.join(MODEL, 'verified.json');
  const v = fs.existsSync(f) ? readJson(f) : { at: null, scope: null, operations: [] };
  return { ...v, byOp: new Map(v.operations.map((o) => [`${o.context}/${o.operationId}`, o])) };
}

// ---------------------------------------------------------------- --record: a hand-run transcript -> verified.json
function record(file, portal) {
  const t = readJson(file);
  const routes = [];
  for (const ctx of Object.keys(portal.contexts)) {
    const src = source(ctx);
    for (const [opId, o] of src.ops) routes.push({ ctx, opId, method: o.method, rx: new RegExp(`^${(src.prefix + o.path).replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '[^/]+')}$`), ok: Object.keys(o.op.responses || {}).map(Number) });
  }
  const best = new Map();
  let unmatched = 0;
  for (const c of t.calls) {
    const p = c.path.split('?')[0];
    const r = routes.find((x) => x.method === c.method && x.rx.test(p));
    if (!r) { unmatched++; console.error(`unmatched: ${c.method} ${p}`); continue; }
    if (c.status < 200 || c.status >= 300) continue;
    if (!r.ok.includes(c.status)) { console.error(`ERROR ${r.ctx}/${r.opId} answered ${c.status}, which its spec does not declare`); process.exit(1); }
    best.set(`${r.ctx}/${r.opId}`, { context: r.ctx, operationId: r.opId, status: c.status });
  }
  if (unmatched) { console.error(`${unmatched} call(s) match no operation; verified.json not written`); process.exit(1); }
  const out = {
    at: t.at,
    scope: `Builds of origin/develop of the ${Object.keys(portal.contexts).length} services, run on one machine with their own Postgres and Kafka; called directly, not through the gateway. Both accounts were opened by the approval event, not by the manager’s direct calls.`,
    revisions: Object.fromEntries(Object.keys(portal.contexts).map((c) => [c, source(c).sha])),
    operations: [...best.values()].sort((a, b) => (a.context + a.operationId).localeCompare(b.context + b.operationId)),
  };
  fs.writeFileSync(path.join(MODEL, 'verified.json'), `${JSON.stringify(out, null, 2)}\n`);
  console.log(`wrote model/onboarding/verified.json: ${out.operations.length} operations answered 2xx in the run of ${out.at}`);
}

// ---------------------------------------------------------------- main
const argv = process.argv.slice(2);
const portal = readJson(path.join(MODEL, 'portal.json'));
try {
  if (argv[0] === '--record') { record(argv[1], portal); process.exit(0); }
  const verified = loadVerified();
  for (const o of verified.operations) {
    const d = describe(source(o.context), o.operationId);
    if (!d) throw new Error(`verified.json: ${o.context}/${o.operationId} is not in the spec any more; run the journey again and --record it`);
    if (!d.success.includes(o.status)) throw new Error(`verified.json: ${o.context}/${o.operationId} recorded ${o.status}, which the spec no longer declares`);
  }
  if (argv[0] === '--check') {
    const { errs } = resolveLane(readJson(argv[1]), portal, verified, path.basename(argv[1]));
    for (const e of errs) console.error(`ERROR ${e}`);
    console.log(errs.length ? `${errs.length} error(s)` : 'ok');
    process.exit(errs.length ? 1 : 0);
  }
  const all = [];
  const lanes = {};
  for (const id of LANES) {
    const { errs, lane } = resolveLane(readJson(path.join(MODEL, `${id}.json`)), portal, verified, `${id}.json`);
    all.push(...errs);
    if (lane.lane !== id) all.push(`${id}.json: "lane" must be "${id}"`);
    lanes[id] = lane;
  }
  if (!portal.availability) all.push('portal.json: "availability" is missing');
  for (const g of portal.gaps) for (const k of ['id', 'usual', 'here', 'means']) if (!g[k]) all.push(`portal.json: gap ${g.id || '?'} misses "${k}"`);
  if (all.length) { for (const e of all) console.error(`ERROR ${e}`); console.error(`${all.length} error(s); data/onboarding.json not written`); process.exit(1); }

  // the reference: every operation the journeys use, once, plus what the specs say about the shared conventions
  const used = new Map();
  for (const id of LANES) for (const st of lanes[id].steps) for (const c of st.calls) {
    const k = `${c.context}/${c.operationId}`;
    if (!used.has(k)) used.set(k, { context: c.context, operationId: c.operationId, method: c.method, url: c.url, summary: c.summary, docs: c.docs, idempotencyKey: c.idempotencyKey, async: c.async, verified: c.verified, steps: [] });
    used.get(k).steps.push(st.id);
  }
  const contexts = Object.fromEntries(Object.keys(portal.contexts).map((ctx) => {
    const src = source(ctx);
    const every = [...src.ops.keys()].map((o) => describe(src, o));
    const writes = every.filter((o) => o.method !== 'GET');
    return [ctx, {
      title: src.title, purpose: portal.contexts[ctx], prefix: src.prefix, revision: src.sha, operations: every.length,
      used: [...used.values()].filter((u) => u.context === ctx).length,
      writes: writes.length, writesWithKey: writes.filter((o) => o.idempotencyKey).length,
      asyncWrites: writes.filter((o) => o.async).length,
      rateLimited: every.filter((o) => o.responses.some((r) => r.status === 429)).length,
      authenticated: !!(src.doc.security?.length || Object.keys(src.doc.components?.securitySchemes || {}).length),
    }];
  }));
  const reg = (l) => l.steps.filter((s) => s.phase === 'register');
  const out = {
    generatedAt: new Date().toISOString(),
    gateway: GATEWAY,
    availability: portal.availability,
    verified: { at: verified.at, scope: verified.scope, operations: verified.operations.length },
    counts: {
      operations: used.size,
      verified: [...used.values()].filter((u) => u.verified).length,
      contexts: Object.keys(contexts).length,
      steps: Object.fromEntries(LANES.map((id) => [id, lanes[id].steps.length])),
      registrationSteps: Object.fromEntries(LANES.map((id) => [id, reg(lanes[id]).length])),
      registrationByPartner: Object.fromEntries(LANES.map((id) => [id, reg(lanes[id]).filter((s) => s.actor === id).length])),
      gaps: portal.gaps.length,
    },
    actors: portal.actors, phases: portal.phases, glossary: portal.glossary, gaps: portal.gaps, conventions: portal.conventions,
    contexts, lanes,
    reference: [...used.values()].sort((a, b) => a.context.localeCompare(b.context) || a.url.localeCompare(b.url) || a.method.localeCompare(b.method)),
  };
  fs.writeFileSync(path.join(REPO, 'data', 'onboarding.json'), `${JSON.stringify(out, null, 1)}\n`);
  console.log(`wrote data/onboarding.json: ${LANES.map((id) => `${id} ${out.counts.steps[id]} steps`).join(', ')}; ${out.counts.operations} operations over ${out.counts.contexts} contexts, ${out.counts.verified} seen answering 2xx`);
} catch (e) {
  console.error(`ERROR ${e.message}`);
  process.exit(1);
}
