// multipliers/index.html: Shift-and-Add, Booth radix-2, Array (carry-save + Baugh-Wooley),
// and Wallace Tree (+CLA/+RCA) checked in both unsigned and signed modes against independent
// BigInt datapath references. Verifies lanes never call the multiply() oracle.
import { loadPage, rng, suite, FULL } from './harness.mjs';

const X = loadPage('multipliers/index.html', {
  libs: ['lib/arith.js'],
  pick: 'function simulateSAA',
  exports: [
    'state', 'simulateSAA', 'simulateBooth', 'simulateArray', 'simulateWallace',
    'multiply', 'wallaceLevels', 'cpaDelay', 'boothEncode',
  ],
});

const realMultiply = X.multiply;
const B = BigInt;
const mod = (x, m) => ((x % m) + m) % m;
const sval = (v, n) => (v >= 2 ** (n - 1) ? v - 2 ** n : v);
const bitsToBig = bits => bits.reduce((acc, b, i) => acc + (B(b) << B(i)), 0n);
const vecToBig = vec => Object.entries(vec).reduce((acc, [c, b]) => acc + (B(b) << B(+c)), 0n);
const RCA = w => 2 * w;
const CLA = w => { let l = 0; for (let s = 1; s < w; s *= 4) l++; return 4 * Math.max(1, l); };
const sortObj = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [String(k), v]).sort((x, y) => +x[0] - +y[0]));
const cellsVals = row => sortObj(Object.fromEntries(Object.entries(row.cells).map(([c, x]) => [c, x.v])));
const heights = rows => { const h = {}; for (const r of rows) for (const c in r) h[c] = (h[c] || 0) + 1; return h; };

function runLane(key, a, b, n, signed, ft) {
  X.state.signed = signed;
  X.__ctx.__realMul = realMultiply;
  X.__run('multiply = function () { throw new Error("lane called multiply()"); }');
  try {
    return key === 'saa' ? X.simulateSAA(a, b, n)
      : key === 'booth' ? X.simulateBooth(a, b, n)
      : key === 'array' ? X.simulateArray(a, b, n)
      : X.simulateWallace(a, b, n, ft);
  } finally {
    X.__run('multiply = __realMul');
  }
}

function expected(a, b, n, signed) {
  const P = 1n << B(2 * n);
  return signed ? mod(B(sval(a, n)) * B(sval(b, n)), P) : B(a) * B(b);
}

function refPP(a, b, n, signed) {
  const rows = [];
  for (let i = 0; i < n; i++) {
    const r = {};
    for (let j = 0; j < n; j++) {
      let v = ((a >> j) & 1) & ((b >> i) & 1);
      if (signed && ((i === n - 1) ^ (j === n - 1))) v = 1 - v;
      r[i + j] = v;
    }
    rows.push(r);
  }
  if (signed) { rows[0][n] = 1; rows[n - 1][2 * n - 1] = 1; }
  return rows;
}

const S = suite('multipliers');
const rand = rng(0x501701);

function checkSAA(a, b, n, signed) {
  const sim = runLane('saa', a, b, n, signed);
  const exp = expected(a, b, n, signed);
  const ctx = () => `saa ${signed ? 's' : 'u'} n=${n} ${a}x${b}`;
  S.check('saa result', B(sim.result) === exp, () => `${ctx()} got=${sim.result} want=${exp}`);
  S.check('saa oracle', realMultiply(a, b, n) === Number(exp), () => `${ctx()} oracle=${realMultiply(a, b, n)} want=${exp}`);
  const N = 1n << B(n);
  let upper = 0n, lower = B(b);
  const per = signed ? 1 + RCA(n + 1) : RCA(n);
  S.eq('saa steps', sim.steps.length, n + 1, ctx);
  for (let i = 0; i < n; i++) {
    const st = sim.steps[i + 1];
    S.eq('saa time', st.time, (i + 1) * per, ctx);
    S.check('saa P', bitsToBig(st.data.P) === mod(upper, N) * N + lower, ctx);
    const lsb = Number(lower & 1n);
    const addVal = lsb ? ((signed && i === n - 1) ? -B(sval(a, n)) : signed ? B(sval(a, n)) : B(a)) : 0n;
    const sum = upper + addVal;
    const w = signed ? n + 1 : n;
    const drawnSum = mod(mod(upper, 1n << B(w)) + bitsToBig(st.data.addend) + B(st.data.cin), 1n << B(signed ? w : w + 1));
    S.check('saa sum', drawnSum === mod(sum, 1n << B(n + 1)) && bitsToBig(st.data.sum) === mod(sum, 1n << B(n + 1)), ctx);
    if (signed) S.check('saa no overflow', sum >= -(1n << B(n)) && sum < (1n << B(n)), ctx);
    const comb = sum * N + lower;
    const after = signed ? (comb >= 0n ? comb >> 1n : -((-comb + 1n) >> 1n)) : comb >> 1n;
    S.check('saa shift', bitsToBig(st.data.after) === mod(after, 1n << B(2 * n)), ctx);
    upper = after >> B(n);
    lower = mod(after, N);
    for (const k in st.product) S.check('saa known bit', B(st.product[k]) === ((exp >> B(+k)) & 1n), ctx);
  }
  S.eq('saa final bits', Object.keys(sim.steps[n].product).length, 2 * n, ctx);
  S.eq('saa delay', sim.delay, signed ? n * (2 * n + 3) : 2 * n * n, ctx);
  S.eq('saa area', sim.area, Math.round((signed ? (n + 1) * 1.2 : n) * 10) / 10, ctx);
}

function checkBooth(a, b, n, signed) {
  const sim = runLane('booth', a, b, n, signed);
  const exp = expected(a, b, n, signed);
  const ctx = () => `booth ${signed ? 's' : 'u'} n=${n} ${a}x${b}`;
  S.check('booth result', B(sim.result) === exp, () => `${ctx()} got=${sim.result} want=${exp}`);
  const q = signed ? n : n + 1;
  const m = signed ? B(sval(a, n)) : B(a);
  let A = 0n, Q = B(b), Q1 = 0n;
  const per = 1 + RCA(n + 1);
  const W1 = 1n << B(n + 1);
  S.eq('booth steps', sim.steps.length, q + 1, ctx);
  for (let i = 0; i < q; i++) {
    const st = sim.steps[i + 1];
    S.eq('booth time', st.time, (i + 1) * per, ctx);
    S.check('booth regs before', bitsToBig(st.data.A) === mod(A, W1) && bitsToBig(st.data.Q) === Q && B(st.data.Q1) === Q1, ctx);
    const q0 = Q & 1n;
    const op = q0 === 1n && Q1 === 0n ? 'sub' : q0 === 0n && Q1 === 1n ? 'add' : 'none';
    S.eq('booth op', st.data.op, op, ctx);
    const A2 = op === 'sub' ? A - m : op === 'add' ? A + m : A;
    S.check('booth A fits', A2 >= -(1n << B(n)) && A2 < (1n << B(n)), ctx);
    const drawn = mod(mod(A, W1) + bitsToBig(st.data.addend) + B(st.data.cin), W1);
    S.check('booth sum', drawn === mod(A2, W1) && bitsToBig(st.data.sum) === mod(A2, W1), ctx);
    if (op === 'sub') S.check('booth sub ~M+1', st.data.cin === 1 && bitsToBig(st.data.addend) === mod(~m, W1), ctx);
    const sh = ((A2 << B(q + 1)) + (Q << 1n) + Q1) >> 1n;
    Q1 = sh & 1n;
    Q = (sh >> 1n) & ((1n << B(q)) - 1n);
    A = sh >> B(q + 1);
    S.check('booth regs after', bitsToBig(st.data.An) === mod(A, W1) && bitsToBig(st.data.Qn) === Q && B(st.data.Q1n) === Q1, ctx);
    for (const k in st.product) S.check('booth known bit', B(st.product[k]) === ((exp >> B(+k)) & 1n), ctx);
  }
  S.check('booth A:Q', mod((A << B(q)) + Q, 1n << B(2 * n)) === exp, ctx);
  S.eq('booth digits', X.boothEncode(b, n).length, q, ctx);
  S.eq('booth delay', sim.delay, q * (2 * n + 3), ctx);
}

function checkArray(a, b, n, signed) {
  const sim = runLane('array', a, b, n, signed);
  const exp = expected(a, b, n, signed);
  const P = 1n << B(2 * n);
  const ctx = () => `array ${signed ? 's' : 'u'} n=${n} ${a}x${b}`;
  S.check('array result', B(sim.result) === exp, () => `${ctx()} got=${sim.result} want=${exp}`);
  const pp = refPP(a, b, n, signed);
  S.check('array PP sum', mod(pp.reduce((s, r) => s + vecToBig(r), 0n), P) === exp, ctx);
  const drawn = sim.steps[1].rows.slice(0, n).map(r => Object.fromEntries(Object.entries(r.cells).map(([c, x]) => [c, x.v])));
  S.eq('array drawn PP', drawn, pp.map(r => Object.fromEntries(Object.entries(r).map(([c, v]) => [String(c), v]))), ctx);
  let Sv = { ...pp[0] }, C = {}, t = 1;
  S.check('array AND time', sim.steps[0].time === 0 && sim.steps[1].time === 1, ctx);
  for (let k = 1; k < n; k++) {
    const st = sim.steps[k + 1];
    const S2 = {}, C2 = {};
    let f = 0;
    const cols = new Set([...Object.keys(pp[k]), ...Object.keys(Sv), ...Object.keys(C)].map(Number));
    for (const c of cols) {
      const present = [pp[k][c], Sv[c], C[c]].filter(v => v !== undefined);
      const tot = present.reduce((x, y) => x + y, 0);
      if (present.length === 1) { S2[c] = tot; continue; }
      if (present.length === 3) f++;
      S2[c] = tot % 2;
      if (c + 1 < 2 * n) C2[c + 1] = Math.floor(tot / 2);
    }
    t += f ? 2 : 1;
    Sv = S2; C = C2;
    S.eq('array row time', st.time, t, ctx);
    S.eq('array row S', sortObj(st.data.S), sortObj(Sv), ctx);
    S.eq('array row C', sortObj(st.data.C), sortObj(C), ctx);
    let rest = 0n;
    for (let j = k + 1; j < n; j++) rest += vecToBig(pp[j]);
    S.check('array invariant', mod(vecToBig(Sv) + vecToBig(C) + rest, P) === exp, ctx);
    S.eq('array bit settled', st.product[k], Number((exp >> B(k)) & 1n), ctx);
    S.eq('array drawn S', cellsVals(st.rows[n]), sortObj(Sv), ctx);
    S.eq('array drawn C', cellsVals(st.rows[n + 1]), sortObj(C), ctx);
  }
  let lo = Infinity, top = -1;
  for (const c of new Set([...Object.keys(Sv), ...Object.keys(C)].map(Number))) { if (c in Sv && c in C) lo = Math.min(lo, c); top = Math.max(top, c); }
  const w = Math.min(top, 2 * n - 1) - lo + 1;
  S.eq('array steps', sim.steps.length, 1 + n + w, ctx);
  for (let j = 0; j < w; j++) {
    const st = sim.steps[n + 1 + j];
    S.eq('array ripple time', st.time, t + RCA(j + 1), ctx);
    for (const k in st.product) S.check('array known bit', B(st.product[k]) === ((exp >> B(+k)) & 1n), ctx);
  }
  S.eq('array delay', sim.delay, signed ? 4 * n - 2 : 4 * n - 4, ctx);
  return { delay: sim.delay };
}

function checkWallace(a, b, n, signed, ft) {
  const sim = runLane('wallace', a, b, n, signed, ft);
  const exp = expected(a, b, n, signed);
  const P = 1n << B(2 * n);
  const ctx = () => `wallace+${ft} ${signed ? 's' : 'u'} n=${n} ${a}x${b}`;
  S.check('wallace result', B(sim.result) === exp, () => `${ctx()} got=${sim.result} want=${exp}`);
  let rows = refPP(a, b, n, signed);
  let t = 1, lvl = 0, idx = 2;
  let maxH = Math.max(...Object.values(heights(rows)));
  S.eq('wallace init height', maxH, n, ctx);
  while (rows.length > 2) {
    lvl++;
    const out = [];
    let f = 0, h = 0;
    for (let g = 0; g + 3 <= rows.length; g += 3) {
      const sv = {}, cy = {};
      const grp = rows.slice(g, g + 3);
      for (let c = 0; c < 2 * n; c++) {
        const bits = grp.filter(r => c in r).map(r => r[c]);
        if (!bits.length) continue;
        const tot = bits.reduce((x, y) => x + y, 0);
        if (bits.length === 1) { sv[c] = tot; continue; }
        if (bits.length === 3) f++; else h++;
        sv[c] = tot % 2;
        if (c + 1 < 2 * n) cy[c + 1] = tot >> 1;
      }
      out.push(sv, cy);
    }
    for (let r = rows.length - (rows.length % 3); r < rows.length; r++) out.push({ ...rows[r] });
    rows = out;
    t += f ? 2 : 1;
    const st = sim.steps[idx++];
    S.eq('wallace lvl time', st.time, t, ctx);
    S.check('wallace counters', st.data.fa === f && st.data.ha === h, ctx);
    S.eq('wallace rows', st.data.rows.map(sortObj), rows.map(sortObj), ctx);
    S.eq('wallace heights', sortObj(st.data.heights), sortObj(heights(rows)), ctx);
    S.eq('wallace drawn rows', st.rows.slice(0, rows.length).map(cellsVals), rows.map(sortObj), ctx);
    S.check('wallace invariant', mod(rows.reduce((s, r) => s + vecToBig(r), 0n), P) === exp, ctx);
    const newH = Math.max(...Object.values(heights(rows)));
    S.check('wallace shrinks', newH <= maxH, ctx);
    maxH = newH;
  }
  S.eq('wallace level count', lvl, X.wallaceLevels(n), ctx);
  S.check('wallace final height', maxH <= 2, ctx);
  let lo = Infinity, top = -1;
  const [x, y] = rows;
  for (const c of new Set([...Object.keys(x), ...Object.keys(y)].map(Number))) { if (c in x && c in y) lo = Math.min(lo, c); top = Math.max(top, c); }
  const w = Math.min(top, 2 * n - 1) - lo + 1;
  S.eq('wallace delay', sim.delay, t + (ft === 'cla' ? CLA(w) : RCA(w)), ctx);
  if (ft === 'rca') for (let j = 0; j < w; j++) S.eq('wallace ripple time', sim.steps[idx + j].time, t + RCA(j + 1), ctx);
  for (const st of sim.steps) for (const k in st.product) S.check('wallace known bit', B(st.product[k]) === ((exp >> B(+k)) & 1n), ctx);
  return { delay: sim.delay };
}

// ── Operand selection ──
const pairs = [];
// 4-bit: exhaustive in both modes
for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) pairs.push([a, b, 4]);
// 6-bit: exhaustive in --full, sampled in quick
if (FULL) {
  for (let a = 0; a < 64; a++) for (let b = 0; b < 64; b++) pairs.push([a, b, 6]);
} else {
  for (let i = 0; i < 80; i++) pairs.push([rand.int(64), rand.int(64), 6]);
}
// 8, 12, 16-bit: edge corners + random samples
for (const n of [8, 12, 16]) {
  const M = 2 ** n - 1, H = 2 ** (n - 1);
  for (const a of [0, 1, M, H, H - 1, H + 1]) for (const b of [0, 1, M, H, H - 1, H + 1]) pairs.push([a, b, n]);
  const rCount = FULL ? 1000 : 40;
  for (let i = 0; i < rCount; i++) pairs.push([rand.int(2 ** n), rand.int(2 ** n), n]);
}

for (const [a, b, n] of pairs) {
  for (const signed of [false, true]) {
    checkSAA(a, b, n, signed);
    checkBooth(a, b, n, signed);
    const ar = checkArray(a, b, n, signed);
    const wc = checkWallace(a, b, n, signed, 'cla');
    const wr = checkWallace(a, b, n, signed, 'rca');
    S.check('wallace+rca slower than array', wr.delay > ar.delay, () => `n=${n} signed=${signed}`);
    S.check('wallace+cla faster than array', wc.delay < ar.delay, () => `n=${n} signed=${signed}`);
  }
}

S.done();
