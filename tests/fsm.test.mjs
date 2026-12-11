// fsm/index.html (FSMCore + lib/logicmin.js): next-state and output equations across
// Moore/Mealy, binary/gray/onehot/custom encodings and D/T/JK flip-flops, simulation,
// sparse minimization vs exact minimizer and primality, edge grouping, and excitation tables.
import { loadPage, rng, suite, FULL } from './harness.mjs';

const api = loadPage('fsm/index.html', {
  libs: ['lib/logicmin.js'],
  pick: s => s.attrs.includes('id="fsm-core"'),
  exports: ['FSMCore', 'LogicMin'],
});
const F = api.FSMCore;
const LM = api.LogicMin;

// Independent SOP string evaluator: "A·B' + C", '0', '1'
function evalExpr(expr, env) {
  if (expr === '0') return 0;
  if (expr === '1') return 1;
  return expr.split(' + ').some(term => term.split('\u00B7').every(lit => {
    const neg = lit.endsWith("'");
    const v = neg ? lit.slice(0, -1) : lit;
    if (!(v in env)) throw new Error(`unknown var ${v} in ${expr}`);
    return neg ? !env[v] : !!env[v];
  })) ? 1 : 0;
}

function ffNext(ff, q, inp) {
  if (ff === 'D') return inp.D;
  if (ff === 'T') return q ? 1 - inp.T : inp.T;
  if (inp.J && inp.K) return 1 - q;
  if (inp.J) return 1;
  if (inp.K) return 0;
  return q;
}

function refCodes(n, enc) {
  return Array.from({ length: n }, (_, i) => enc === 'onehot' ? (1 << i) : enc === 'gray' ? (i ^ (i >> 1)) : i);
}

const S = suite('fsm');
const rand = rng(0xF54001);

function randMachine() {
  const type = rand() < 0.5 ? 'moore' : 'mealy';
  const ni = 1 + rand.int(2);
  const no = 1 + rand.int(2);
  const n = 2 + rand.int(7);
  const nc = 1 << ni;
  const states = Array.from({ length: n }, (_, i) => 'S' + i);
  const dcP = rand() < 0.3 ? 0.2 : 0;
  const ov = () => (rand() < dcP ? null : rand.int(2));
  const next = [], out = [];
  for (let s = 0; s < n; s++) {
    next.push(Array.from({ length: nc }, () => (rand() < dcP ? -1 : rand.int(n))));
    out.push(type === 'moore'
      ? Array.from({ length: no }, ov)
      : Array.from({ length: nc }, () => Array.from({ length: no }, ov)));
  }
  return { type, inputs: ni === 1 ? ['X'] : ['X1', 'X0'], outputs: no === 1 ? ['Z'] : ['Z1', 'Z0'], states, next, out };
}

function checkDesign(m, enc, ff, custom) {
  const d = F.design(m, enc, ff, custom);
  const n = m.states.length, ni = m.inputs.length, nc = 1 << ni;
  const codes = enc === 'custom' ? custom.codes : refCodes(n, enc);
  const k = enc === 'custom' ? custom.k : enc === 'onehot' ? n : Math.max(1, Math.ceil(Math.log2(n)));
  S.eq('ff count k', d.k, k, () => `${enc} n=${n}`);
  const v = F.verify(d);
  S.eq('self-verify', v.mismatches.length, 0, () => `${m.type} ${enc} ${ff}`);

  for (let s = 0; s < n; s++) {
    for (let c = 0; c < nc; c++) {
      const env = {};
      for (let b = 0; b < k; b++) env['Q' + b] = (codes[s] >> b) & 1;
      m.inputs.forEach((nm, i) => { env[nm] = (c >> (ni - 1 - i)) & 1; });

      const t = m.next[s][c];
      if (t >= 0) {
        let nx = 0;
        for (let b = 0; b < k; b++) {
          const inp = {};
          for (const kd in d.ffEqs[b]) inp[kd] = evalExpr(d.ffEqs[b][kd].expr, env);
          nx |= ffNext(ff, (codes[s] >> b) & 1, inp) << b;
        }
        S.eq('next state', nx, codes[t], () => `${m.type} ${enc} ${ff} s=${s} c=${c}`);
      }

      const want = m.type === 'moore' ? m.out[s] : m.out[s][c];
      want.forEach((w, o) => {
        if (w === null) return;
        S.eq('output eq', evalExpr(d.outEqs[o].expr, env), w, () => `${m.type} ${enc} ${ff} s=${s} c=${c} o=${o} ${d.outEqs[o].expr}`);
      });
    }
  }

  // Simulation vs direct table walk
  const seq = Array.from({ length: 12 }, () => rand.int(nc));
  const reset = rand.int(n);
  const rows = F.simulate(d, reset, seq);
  let cur = reset;
  for (let i = 0; i < seq.length; i++) {
    if (cur < 0) break;
    const r = rows[i];
    if (!S.eq('sim state', r.s, cur, () => `step ${i}`)) break;
    S.check('sim ok', !!r.ok, () => `step ${i}`);
    const t = m.next[cur][seq[i]];
    if (t < 0) break;
    cur = t;
  }
}

const encs = ['binary', 'gray', 'onehot'];
const ffs = ['D', 'T', 'JK'];

// ── Presets ──
for (const p of ['counter', 'traffic', 'blank']) {
  for (const e of encs) for (const f of ffs) checkDesign(F.preset(p), e, f);
}

// ── Random machines ──
const machineRuns = FULL ? 1000 : 120;
for (let it = 0; it < machineRuns; it++) {
  const m = randMachine();
  for (const e of encs) for (const f of ffs) checkDesign(m, e, f);
  if (it % 5 === 0) {
    const n = m.states.length;
    const r = F.codeRange(n);
    const k = rand.range(r.min, r.max);
    const pool = Array.from({ length: 1 << k }, (_, i) => i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = rand.int(i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    for (const f of ffs) checkDesign(m, 'custom', f, { k, codes: pool.slice(0, n) });
  }
}

// ── minimizeSparse vs LogicMin.minimize (nv 3..6) ──
const sparseSmall = FULL ? 400 : 120;
const litCount = cs => cs.reduce((s, c) => s + LM.popcount(c.mask), 0);
for (let it = 0; it < sparseSmall; it++) {
  const nv = rand.range(3, 6), size = 1 << nv;
  const ones = [], dcs = [];
  for (let x = 0; x < size; x++) {
    const r = rand();
    if (r < 0.15) ones.push(x);
    else if (r < 0.6) dcs.push(x);
  }
  const a = F.minimizeSparse(nv, ones, dcs);
  const b = LM.minimize(nv, ones, dcs);
  const onSet = new Set(ones), dcSet = new Set(dcs);
  const valid = a.cover.every(c => {
    for (let x = 0; x < size; x++) if ((x & c.mask) === c.value && !onSet.has(x) && !dcSet.has(x)) return false;
    return true;
  }) && ones.every(x => a.cover.some(c => (x & c.mask) === c.value));
  S.check('minimizeSparse valid', valid, () => `nv=${nv}`);
  S.eq('minimizeSparse terms', a.cover.length, b.cover.length, () => `nv=${nv}`);
  S.eq('minimizeSparse lits', litCount(a.cover), litCount(b.cover), () => `nv=${nv}`);
}

// ── minimizeSparse on larger sparse functions (nv 7..10): validity + primality ──
const sparseLarge = FULL ? 200 : 50;
for (let it = 0; it < sparseLarge; it++) {
  const nv = rand.range(7, 10), size = 1 << nv;
  const ones = [], dcs = [];
  for (let x = 0; x < size; x++) {
    const r = rand();
    if (r < 0.01) ones.push(x);
    else if (r < 0.9) dcs.push(x);
  }
  const onSet = new Set(ones), dcSet = new Set(dcs);
  const a = F.minimizeSparse(nv, ones, dcs);
  const valid = a.cover.every(c => {
    for (let x = 0; x < size; x++) if ((x & c.mask) === c.value && !onSet.has(x) && !dcSet.has(x)) return false;
    return true;
  }) && ones.every(x => a.cover.some(c => (x & c.mask) === c.value));
  const prime = a.cover.every(c => {
    for (let m = c.mask; m; m &= m - 1) {
      const bit = m & -m, mk = c.mask & ~bit, v = c.value & mk;
      let hitsOff = false;
      for (let x = 0; x < size; x++) if ((x & mk) === v && !onSet.has(x) && !dcSet.has(x)) { hitsOff = true; break; }
      if (!hitsOff) return false;
    }
    return true;
  });
  S.check('sparse large valid+prime', valid && prime, () => `nv=${nv} valid=${valid} prime=${prime}`);
}

// ── edges(): transition label grouping covers exact combos and outputs ──
function parsePat(p) {
  const out = [], n = p.length;
  for (let x = 0; x < (1 << n); x++) {
    let ok = true;
    for (let i = 0; i < n; i++) {
      const b = (x >> (n - 1 - i)) & 1;
      if (p[i] !== '-' && +p[i] !== b) { ok = false; break; }
    }
    if (ok) out.push(x);
  }
  return out;
}
const edgeRuns = FULL ? 500 : 120;
for (let it = 0; it < edgeRuns; it++) {
  const ni = 1 + rand.int(2), nc = 1 << ni, ns = 2 + rand.int(4);
  const type = rand() < 0.5 ? 'moore' : 'mealy';
  const m = { type, inputs: ni === 1 ? ['X'] : ['A', 'B'], outputs: ['Z'], states: Array.from({ length: ns }, (_, i) => 'S' + i), next: [], out: [] };
  for (let s = 0; s < ns; s++) {
    m.next.push(Array.from({ length: nc }, () => (rand() < 0.15 ? -1 : rand.int(ns))));
    m.out.push(type === 'moore'
      ? [rand.int(2)]
      : Array.from({ length: nc }, () => [rand() < 0.2 ? null : rand.int(2)]));
  }
  for (const e of F.edges(m)) {
    const got = [];
    for (const part of e.label.split(', ')) {
      const [p, o] = part.split('/');
      for (const c of parsePat(p)) {
        got.push(c);
        if (type === 'mealy') {
          const wantOut = m.out[e.from][c].map(v => (v === null ? 'x' : v)).join('');
          S.eq('edge mealy out', o, wantOut, () => `label=${e.label} c=${c}`);
        }
      }
    }
    const want = Array.from({ length: nc }, (_, c) => c).filter(c => m.next[e.from][c] === e.to);
    S.eq('edge combos', [...new Set(got)].sort((a, b) => a - b), want, () => `from=${e.from} to=${e.to} label=${e.label}`);
  }
}

// ── Excitation tables vs ffNext & helpers ──
for (const ff of ffs) {
  for (const [q, qn, e] of F.EXCITATION[ff]) {
    S.eq('excite lookup', F.excite(ff, q, qn), e, () => `${ff} ${q}->${qn}`);
    if (ff === 'JK') {
      for (const J of [0, 1]) for (const K of [0, 1]) {
        const inp = { J: e.J === null ? J : e.J, K: e.K === null ? K : e.K };
        S.eq('JK excitation', ffNext('JK', q, inp), qn, () => `q=${q} qn=${qn} J=${inp.J} K=${inp.K}`);
      }
    } else {
      S.eq(`${ff} excitation`, ffNext(ff, q, e), qn, () => `q=${q} qn=${qn}`);
    }
  }
}
S.check('parseSequence valid', F.parseSequence('01 10', 2).seq.length === 2);
S.check('parseSequence overlong', !!F.parseSequence('0'.repeat(65), 1).error);
S.check('checkCodes duplicate', !!F.checkCodes(['01', '01', '10'], ['A', 'B', 'C'], 2).error);
S.eq('ffCount binary 8', F.ffCount(8, 'binary'), 3);
// Adding a state must not auto-add self-loop transitions
{
  const bm = F.preset('blank');
  const st = { machine: bm, reset: 0, custom: { k: 1, strs: ['0', '1'] }, pos: null };
  const idx = F.addState(st, null, null);
  S.eq('addState index', idx, 2);
  S.eq('addState no self-loops', bm.next[idx], [-1, -1]);
  S.eq('addState blank edges', F.edges(bm).length, 0);
}
// Smart path target snapping and self-loop detection
{
  const two = [{ x: -80, y: 0 }, { x: 80, y: 0 }];
  // Closer to S1 than S0 -> autofills S1 even without reaching S1's circle
  S.eq('snap closer to S1', F.resolveLinkTarget(two, 0, { x: 10, y: 5 }, true, 28), 1);
  // Aimed toward S1 just past S0's border (dA=32) -> snaps immediately to S1 without self-loop flicker
  S.eq('snap aimed just past border', F.resolveLinkTarget(two, 0, { x: -48, y: 0 }, true, 28), 1);
  S.eq('snap aimed at S1', F.resolveLinkTarget(two, 0, { x: -30, y: 0 }, true, 28), 1);
  // Short pull outward just past border (touch-friendly self-loop, dA=33) -> self-loop on S0
  S.eq('snap short outward left self-loop', F.resolveLinkTarget(two, 0, { x: -113, y: 0 }, true, 28), 0);
  S.eq('snap short outward up self-loop', F.resolveLinkTarget(two, 0, { x: -80, y: -33 }, true, 28), 0);
  S.eq('snap outward left self-loop', F.resolveLinkTarget(two, 0, { x: -130, y: 0 }, true, 28), 0);
  S.eq('snap outward up self-loop', F.resolveLinkTarget(two, 0, { x: -80, y: -55 }, true, 28), 0);
  // Pulled out then curled back onto S0 -> self-loop on S0
  S.eq('snap curl-back self-loop', F.resolveLinkTarget(two, 0, { x: -75, y: 10 }, true, 28), 0);
  // Barely moved inside S0 without leaving -> no target yet
  S.eq('snap inside not left', F.resolveLinkTarget(two, 0, { x: -72, y: 4 }, false, 28), -1);
  // Direct hit on another state in 3-state triangle
  const tri = [{ x: 0, y: -80 }, { x: 80, y: 60 }, { x: -80, y: 60 }];
  S.eq('snap tri direct S2', F.resolveLinkTarget(tri, 0, { x: -75, y: 55 }, true, 28), 2);
  S.eq('snap tri outward top self-loop', F.resolveLinkTarget(tri, 0, { x: 0, y: -130 }, true, 28), 0);
}

S.done();
