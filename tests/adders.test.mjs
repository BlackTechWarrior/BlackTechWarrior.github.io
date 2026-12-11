// adders/index.html: RCA, CLA, Carry-Select, and Carry-Save (+RCA/+CLA) checked
// against an independent gate-level netlist reference for arithmetic, signal values
// at every gate delay, settling times, unit states, area (FA-eq), and descriptions.
import { loadPage, rng, suite, FULL } from './harness.mjs';

const api = loadPage('adders/index.html', {
  libs: ['lib/arith.js'],
  pick: 'function runAdder',
  exports: ['runAdder', 'ADDERS', 'K'],
});

/* ── Independent gate-level netlist reference ── */
class Ref {
  constructor() { this.n = {}; }
  node(key, o) { if (this.n[key]) throw new Error('dup ' + key); this.n[key] = { key, ...o }; return this.n[key]; }
  src(key, v, extra) { return this.node(key, { v, t: 0, d: 0, gates: 0, ...extra }); }
  gate(key, op, ins, extra) {
    const I = ins.map(k => { const x = this.n[k]; if (!x) throw new Error('missing ' + k + ' for ' + key); return x; });
    let v, d, gates;
    if (op === 'XOR') { v = I.reduce((s, x) => s ^ x.v, 0); d = 1; gates = I.length - 1; }
    else if (op === 'AND') { v = I.every(x => x.v) ? 1 : 0; d = 1; gates = I.length - 1; }
    else if (op === 'MAJ') { const s = I[0].v + I[1].v + I[2].v; v = s >= 2 ? 1 : 0; d = 2; gates = 3; }
    else if (op === 'MUX') { v = I[0].v ? I[2].v : I[1].v; d = 2; gates = 3; }
    else if (op === 'WIRE') { v = I[0].v; d = 0; gates = 0; }
    const t = Math.max(0, ...I.map(x => x.t)) + d;
    return this.node(key, { v, t, d, gates, ...extra });
  }
  sop(key, terms, extra) {
    const v = terms.some(tm => tm.every(k => this.n[k].v)) ? 1 : 0;
    const t = Math.max(0, ...terms.flat().map(k => this.n[k].t)) + 2;
    const gates = terms.reduce((s, tm) => s + tm.length - 1, 0) + terms.length - 1;
    return this.node(key, { v, t, d: 2, gates, ...extra });
  }
}

function refRipple(R, lo, hi, A, B, cinKey, pre) {
  let c = cinKey;
  for (let i = lo; i <= hi; i++) {
    const u = pre + 'fa' + i;
    R.gate(pre + 'p' + i, 'XOR', [A + i, B + i], { unit: u });
    R.gate(pre + 's' + i, 'XOR', [pre + 'p' + i, c], { unit: u, sum: true });
    const k = R.gate(pre + 'c' + (i + 1), 'MAJ', [A + i, B + i, c], { unit: u, carry: true });
    c = k.key;
  }
  return c;
}

function refLookahead(R, lo, hi, A, B, cinKey) {
  const w = hi - lo + 1;
  let L = 1; while (4 ** L < w) L++;
  for (let i = lo; i <= hi; i++) {
    R.gate('g' + i, 'AND', [A + i, B + i], { unit: 'fa' + i });
    R.gate('p' + i, 'XOR', [A + i, B + i], { unit: 'fa' + i });
  }
  const units = l => { const out = []; for (let j = 0; j * 4 ** l < w; j++) out.push(j); return out; };
  const range = (l, j) => [lo + j * 4 ** l, Math.min(lo + (j + 1) * 4 ** l - 1, hi)];
  const kids = (l, j) => units(l - 1).filter(k => Math.floor(k / 4) === j);
  const GP = (l, j) => (l === 0 ? ['g' + (lo + j), 'p' + (lo + j)] : ['G' + l + '.' + j, 'P' + l + '.' + j]);
  for (let l = 1; l < L; l++) for (const j of units(l)) {
    const ks = kids(l, j), u = 'clu' + l + '.' + j, terms = [];
    for (let m = ks.length - 1; m >= 0; m--) {
      const tm = [GP(l - 1, ks[m])[0]];
      for (let q = m + 1; q < ks.length; q++) tm.push(GP(l - 1, ks[q])[1]);
      terms.push(tm);
    }
    R.sop('G' + l + '.' + j, terms, { unit: u, level: l });
    R.gate('P' + l + '.' + j, 'AND', ks.map(k => GP(l - 1, k)[1]), { unit: u, level: l });
  }
  const carries = (l, j, cin) => {
    const ks = kids(l, j), u = 'clu' + l + '.' + j, out = [cin], top = l === L;
    for (let m = 1; m <= ks.length - (top ? 0 : 1); m++) {
      const terms = [];
      for (let q = m - 1; q >= -1; q--) {
        const tm = [q >= 0 ? GP(l - 1, ks[q])[0] : cin];
        for (let r = q + 1; r < m; r++) tm.push(GP(l - 1, ks[r])[1]);
        terms.push(tm);
      }
      const bit = m < ks.length ? range(l - 1, ks[m])[0] : range(l, j)[1] + 1;
      out.push(R.sop('c' + bit, terms, { unit: u, level: l, carry: true }).key);
    }
    if (l > 1) ks.forEach((k, m) => carries(l - 1, k, out[m]));
    else ks.forEach((k, m) => { R.gate('s' + (lo + k), 'XOR', ['p' + (lo + k), out[m]], { unit: 'fa' + (lo + k), sum: true }); });
  };
  carries(L, 0, cinKey);
}

function reference(arch, a, b, c, n, fin) {
  const R = new Ref();
  const bit = (x, i) => (x >>> i) & 1;
  for (let i = 0; i < n; i++) { R.src('a' + i, bit(a, i)); R.src('b' + i, bit(b, i)); }
  if (arch === 'rca') { R.src('c0', 0, { carry: true }); refRipple(R, 0, n - 1, 'a', 'b', 'c0', ''); }
  else if (arch === 'cla') { R.src('c0', 0, { carry: true }); refLookahead(R, 0, n - 1, 'a', 'b', 'c0'); }
  else if (arch === 'csel') {
    R.src('c0', 0, { carry: true });
    refRipple(R, 0, Math.min(4, n) - 1, 'a', 'b', 'c0', '');
    R.src('tie0', 0); R.src('tie1', 1);
    for (let s = 4; s < n; s += 4) {
      const e = Math.min(s + 3, n - 1);
      refRipple(R, s, e, 'a', 'b', 'tie0', 'r0:');
      refRipple(R, s, e, 'a', 'b', 'tie1', 'r1:');
      for (let i = s; i <= e; i++) R.gate('s' + i, 'MUX', ['c' + s, 'r0:s' + i, 'r1:s' + i], { unit: 'mux' + s / 4, sum: true });
      R.gate('c' + (e + 1), 'MUX', ['c' + s, 'r0:c' + (e + 1), 'r1:c' + (e + 1)], { unit: 'mux' + s / 4, carry: true });
    }
  } else {
    for (let i = 0; i < n; i++) R.src('k' + i, bit(c, i));
    for (let i = 0; i < n; i++) {
      R.gate('x' + i, 'XOR', ['a' + i, 'b' + i], { unit: 'csa' + i });
      R.gate('ps' + i, 'XOR', ['x' + i, 'k' + i], { unit: 'csa' + i, carry: true });
      R.gate('pc' + (i + 1), 'MAJ', ['a' + i, 'b' + i, 'k' + i], { unit: 'csa' + i, carry: true });
    }
    R.gate('s0', 'WIRE', ['ps0'], { sum: true });
    R.src('c1', 0, { carry: true });
    if (fin === 'cla') refLookahead(R, 1, n - 1, 'ps', 'pc', 'c1');
    else refRipple(R, 1, n - 1, 'ps', 'pc', 'c1', '');
  }
  return R.n;
}

const S = suite('adders');
const rand = rng(0xADD001);

function eqMap(group, got, want, ctx) {
  const ks = new Set([...Object.keys(got), ...Object.keys(want)]);
  let ok = true, bad = '';
  for (const k of ks) if (got[k] !== want[k]) { ok = false; bad = `${k}: got ${got[k]} want ${want[k]}`; break; }
  S.check(group, ok, () => `${ctx} ${bad}`);
}

function check(arch, a, b, c, n, fin) {
  const sim = api.runAdder(arch, a, b, c, n, fin);
  const ref = reference(arch, a, b, c, n, fin);
  const nodes = Object.values(ref);
  const label = `${arch}${fin ? '+' + fin : ''} n=${n} a=${a} b=${b} c=${c}`;

  const total = arch === 'csva' ? a + b + c : a + b;
  const want = total % 2 ** n, wantCout = Math.floor(total / 2 ** n);
  S.eq('result', sim.result, want, () => label);
  S.eq('cout', sim.cout, wantCout, () => label);

  const maxT = Math.max(...nodes.map(x => x.t));
  const L = m => { let l = 1; while (4 ** l < m) l++; return l; };
  const formula = arch === 'rca' ? 2 * n : arch === 'cla' ? 4 * L(n) : arch === 'csel' ? 2 * 4 + 2 * (Math.ceil(n / 4) - 1)
    : 2 + (fin === 'cla' ? 4 * L(n - 1) : 2 * (n - 1));
  S.check('delay', sim.delay === maxT && sim.steps.length === maxT + 1 && formula === maxT, () => `${label} sim=${sim.delay} ref=${maxT} formula=${formula}`);

  const byUnit = {};
  for (const x of nodes) if (x.unit) (byUnit[x.unit] = byUnit[x.unit] || []).push(x);

  sim.steps.forEach((st, t) => {
    S.eq('step time', st.time, t, () => label);
    const vals = {}, sums = {}, carries = {}, units = { fa: {}, clu: {}, mux: {} };
    for (const x of nodes) {
      if (x.t <= t) vals[x.key] = x.v;
      if (x.sum && x.t <= t) sums[x.key] = x.v;
      if (x.carry) { if (x.t <= t) carries[x.key] = 'resolved'; else if (t >= x.t - x.d) carries[x.key] = 'active'; }
    }
    for (const [u, outs] of Object.entries(byUnit)) {
      const kind = u.startsWith('clu') ? 'clu' : u.startsWith('mux') ? 'mux' : 'fa';
      if (outs.every(o => o.t <= t)) units[kind][u] = 'resolved';
      else if (outs.some(o => t >= o.t - o.d && t < o.t)) units[kind][u] = 'computing';
    }
    eqMap('vals', st.vals, vals, `${label} t=${t}`);
    eqMap('sums', st.sums, sums, `${label} t=${t}`);
    eqMap('carries', st.carries, carries, `${label} t=${t}`);
    for (const k of ['fa', 'clu', 'mux']) eqMap(k, st[k], units[k], `${label} t=${t}`);
    S.check('desc', !!st.desc, () => `${label} t=${t} empty desc`);
    for (const m of st.desc.matchAll(/\b([CS])(\d+) = ([01])\b/g)) {
      const x = ref[m[1].toLowerCase() + m[2]];
      S.check('desc arrival', !!x && x.v === +m[3] && x.t === t, () => `${label} t=${t} "${m[0]}" ref v=${x?.v} t=${x?.t}`);
    }
  });

  const gates = nodes.reduce((s, x) => s + x.gates, 0);
  const area = arch === 'csva' ? api.ADDERS.csva.area(n, fin) : api.ADDERS[arch].area(n);
  S.check('area', Math.abs(area - gates / 5) < 1e-9, () => `${label} area=${area} ref=${gates / 5}`);
}

const ARCHS = [['rca'], ['cla'], ['csel'], ['csva', 'rca'], ['csva', 'cla']];

// ── 4-bit: exhaustive in both modes (for csva, exhaustive c in full, sampled c in quick) ──
for (let a = 0; a < 16; a++) {
  for (let b = 0; b < 16; b++) {
    for (const [arch, fin] of ARCHS) {
      if (arch === 'csva') {
        const cs = FULL ? Array.from({ length: 16 }, (_, i) => i) : [0, 15, (a ^ b) & 15];
        for (const c of cs) check(arch, a, b, c, 4, fin);
      } else {
        check(arch, a, b, 0, 4, fin);
      }
    }
  }
}

// ── 8-bit: exhaustive in --full, edges + random sample in quick ──
if (FULL) {
  for (let a = 0; a < 256; a++) {
    for (let b = 0; b < 256; b++) {
      for (const [arch, fin] of ARCHS) {
        if (arch === 'csva') {
          for (const c of [0, 255, (a ^ b) & 255, rand.int(256)]) check(arch, a, b, c, 8, fin);
        } else {
          check(arch, a, b, 0, 8, fin);
        }
      }
    }
  }
} else {
  const e8 = [0, 1, 127, 128, 254, 255, 0x55, 0xAA];
  for (const a of e8) for (const b of e8) {
    for (const [arch, fin] of ARCHS) check(arch, a, b, (a ^ b) & 255, 8, fin);
  }
  for (let k = 0; k < 120; k++) {
    const a = rand.int(256), b = rand.int(256), c = rand.int(256);
    for (const [arch, fin] of ARCHS) check(arch, a, b, c, 8, fin);
  }
}

// ── 16-bit and 32-bit: edges + full-width carry chains + random samples ──
for (const n of [16, 32]) {
  const max = 2 ** n;
  const edge = [0, 1, max - 1, max - 2, 2 ** (n - 1), 2 ** (n - 1) - 1, 0x55555555 % max, 0xAAAAAAAA % max];
  const pairs = [[1, max - 1, max - 1], [max - 1, 1, 0]];
  for (const x of edge) for (const y of edge) pairs.push([x, y, edge[(x + y) % edge.length]]);
  const randCount = FULL ? 800 : 40;
  for (let k = 0; k < randCount; k++) {
    const a = Number(rand.bits(n)), b = Number(rand.bits(n)), c = Number(rand.bits(n));
    pairs.push([a, b, c]);
  }
  for (const [a, b, c] of pairs) {
    for (const [arch, fin] of ARCHS) check(arch, a >>> 0, b >>> 0, c >>> 0, n, fin);
  }
}

S.done();
