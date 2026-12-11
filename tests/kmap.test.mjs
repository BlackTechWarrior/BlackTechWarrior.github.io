// lib/logicmin.js (K-map generator, FSM designer) and lib/boolalg.js (K-map algebra steps)
// against brute force: every cube, every prime, the smallest cover by exhaustive search.
import { loadLibs, rng, suite, FULL } from './harness.mjs';

const ctx = loadLibs(['lib/logicmin.js', 'lib/boolalg.js']);
const LM = ctx.LogicMin, BA = ctx.BoolAlg;
ctx.console = { ...console, warn() {} };          // BoolAlg warns when it gives up; that's allowed
const T = suite('kmap (logicmin + boolalg)');
const R = rng(12345);
const pc = x => { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; };

// Every implicant: a cube (mask, value) all of whose minterms are ones or don't-cares
function implicants(n, allowed) {
  const full = (1 << n) - 1, out = [];
  for (let mask = 0; mask <= full; mask++) for (let v = 0; v <= full; v++) {
    if (v & ~mask) continue;
    let ok = true;
    for (let m = 0; m <= full && ok; m++) if ((m & mask) === v && !allowed.has(m)) ok = false;
    if (ok) out.push({ mask, value: v });
  }
  return out;
}
const inside = (a, b) => (a.mask & b.mask) === b.mask && (a.value & b.mask) === b.value;   // cube a ⊆ cube b
const key = c => c.mask + ':' + c.value;

// Fewest cubes, then fewest literals, by depth-first search over implicants
function refMin(n, ones, cubes) {
  const cov = cubes.map(c => { let b = 0n; ones.forEach((m, i) => { if ((m & c.mask) === c.value) b |= 1n << BigInt(i); }); return { ...c, cov: b, lits: pc(c.mask) }; }).filter(c => c.cov);
  const goal = (1n << BigInt(ones.length)) - 1n;
  let best = [Infinity, Infinity];
  (function dfs(covered, k, lits) {
    if (covered === goal) { if (k < best[0] || (k === best[0] && lits < best[1])) best = [k, lits]; return; }
    if (k >= best[0]) return;
    let i = 0; while ((covered >> BigInt(i)) & 1n) i++;
    for (const c of cov) if ((c.cov >> BigInt(i)) & 1n) dfs(covered | c.cov, k + 1, lits + c.lits);
  })(0n, 0, 0);
  return best;
}

function checkFunction(n, ones, dcs) {
  const ctxs = () => `n=${n} ones=${JSON.stringify(ones)} dcs=${JSON.stringify(dcs)}`;
  const res = T.guard('minimize', () => LM.minimize(n, ones, dcs), ctxs);
  if (!res) return;
  const allowed = new Set([...ones, ...dcs]);
  const imps = implicants(n, allowed);
  // primes: implicants not inside a bigger implicant, covering at least one 1
  const primes = imps.filter(c => !imps.some(d => d !== c && inside(c, d)) && ones.some(m => (m & c.mask) === c.value));
  T.eq('primes', res.primes.map(key).sort(), primes.map(key).sort(), ctxs);
  const essential = primes.filter(p => ones.some(m => (m & p.mask) === p.value && primes.filter(q => (m & q.mask) === q.value).length === 1));
  T.eq('essential', res.essential.map(key).sort(), essential.map(key).sort(), ctxs);
  // the cover is valid
  const valid = ones.every(m => res.cover.some(c => (m & c.mask) === c.value)) &&
    res.cover.every(c => { for (let m = 0; m < 1 << n; m++) if ((m & c.mask) === c.value && !allowed.has(m)) return false; return true; });
  T.check('cover valid', valid, ctxs);
  // ... and minimal (fewest cubes, then literals) whenever the engine claims exact
  const got = [res.cover.length, res.cover.reduce((s, c) => s + pc(c.mask), 0)];
  const want = ones.length ? refMin(n, ones, primes) : [0, 0];
  if (res.exact) T.eq('cover minimal', got, want, ctxs);
  else T.check('cover exact', false, () => 'search hit its budget: ' + ctxs());
  // cube minterm lists
  for (const c of res.cover) {
    const ms = []; for (let m = 0; m < 1 << n; m++) if ((m & c.mask) === c.value) ms.push(m);
    T.eq('cube minterms', [...c.minterms].sort((a, b) => a - b), ms, ctxs);
  }
  // Quine-McCluskey columns: column k holds every implicant of 2^k minterms
  const cols = T.guard('qmColumns', () => LM.qmColumns(n, ones, dcs), ctxs);
  if (cols) {
    const byK = {}; for (const c of imps) (byK[n - pc(c.mask)] = byK[n - pc(c.mask)] || []).push(key(c));
    cols.forEach((col, k) => T.eq('qm column', col.map(key).sort(), (byK[k] || []).sort(), () => `k=${k} ${ctxs()}`));
  }
  return res;
}

// Text forms
const VARS = ['A', 'B', 'C', 'D', 'E', 'F'];
function checkText(n, c) {
  let term = [], pat = '', sum = [];
  for (let i = 0; i < n; i++) {
    const bit = 1 << (n - 1 - i);
    if (c.mask & bit) { term.push(c.value & bit ? VARS[i] : VARS[i] + "'"); sum.push(c.value & bit ? VARS[i] + "'" : VARS[i]); pat += c.value & bit ? '1' : '0'; }
    else pat += '-';
  }
  const vars = VARS.slice(0, n);
  T.eq('cubeToPattern', LM.cubeToPattern(c, n), pat);
  T.eq('cubeToTerm', LM.cubeToTerm(c, vars), term.length ? term.join('·') : '1');
  T.eq('cubeToSum', LM.cubeToSum(c, vars), sum.length ? '(' + sum.join(' + ') + ')' : '(0)');
}

// ── Independent evaluator for BoolAlg's expressions: + ⊕ ⊙ ⊼ ⊽ · ' ( ) 0 1 ──
function evalExpr(src, env) {
  const s = src.replace(/\s+/g, '');
  let i = 0;
  const peek = () => s[i];
  function or() { let v = xor(); for (;;) { if (peek() === '+') { i++; v = v | xor(); } else if (peek() === '⊽') { i++; v = 1 - (v | xor()); } else return v; } }
  function xor() { let v = and(); for (;;) { if (peek() === '⊕') { i++; v = v ^ and(); } else if (peek() === '⊙') { i++; v = 1 - (v ^ and()); } else return v; } }
  function and() {
    let v = post();
    for (;;) {
      if (peek() === '·') { i++; v = v & post(); }
      else if (peek() === '⊼') { i++; v = 1 - (v & post()); }
      else return v;
    }
  }
  function post() { let v = atom(); while (peek() === "'") { i++; v = 1 - v; } return v; }
  function atom() {
    const ch = peek();
    if (ch === '(') { i++; const v = or(); if (s[i++] !== ')') throw new Error('expected ) in ' + src); return v; }
    if (ch === '0' || ch === '1') { i++; return +ch; }
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
    if (!m) throw new Error(`bad token at ${i} in ${src}`);
    i += m[0].length;
    if (!(m[0] in env)) throw new Error('unknown variable ' + m[0]);
    return env[m[0]];
  }
  const v = or();
  if (i !== s.length) throw new Error(`trailing text at ${i} in ${src}`);
  return v;
}
const terms = e => e === '0' ? [] : e.split(' + ').map(t => t.split('·').sort().join('·')).sort();

let derived = 0, gaveUp = 0;
function checkDerive(n, ones, dcs, res) {
  const vars = VARS.slice(0, n);
  const target = res.cover.length ? res.cover.map(c => LM.cubeToTerm(c, vars)).join(' + ') : '0';
  const ctxs = () => `n=${n} ones=${JSON.stringify(ones)} dcs=${JSON.stringify(dcs)} target=${target}`;
  const out = T.guard('derive', () => BA.derive({ ast: null, vars, ones, dcs, target, xor: null }), ctxs);
  if (out === undefined) return;
  if (!out) { gaveUp++; return; }
  derived++;
  const one = new Set(ones), dc = new Set(dcs);
  const exprs = [['start', out.start], ...out.steps.map(s => [s.law, s.expr])];
  for (const [law, e] of exprs) {
    let ok = true, why = '';
    for (let m = 0; m < 1 << n && ok; m++) {
      if (dc.has(m)) continue;
      const env = {}; vars.forEach((v, i) => env[v] = (m >> (n - 1 - i)) & 1);
      const got = T.guard('derive parse', () => evalExpr(e, env), () => `${law}: ${e}`);
      if (got === undefined) { ok = false; why = 'unparsable'; break; }
      if (got !== (one.has(m) ? 1 : 0)) { ok = false; why = 'differs at m' + m; }
    }
    T.check('derive step = F', ok, () => `${law} "${e}" ${why} ${ctxs()}`);
  }
  const last = out.steps.length ? out.steps[out.steps.length - 1].expr : out.start;
  T.eq('derive ends at target', terms(last), terms(target), ctxs);
}

// ── Runs ──
// quick: random samples; full: every function of 2 and 3 variables (3^8 = 6561 on/off/dc maps)
const plan = FULL ? [[4, 4000], [5, 400], [6, 40]] : [[2, 300], [3, 1000], [4, 2000], [5, 150], [6, 12]];
const fn = (n, ones, dcs) => { const r = checkFunction(n, ones, dcs); if (r) { if (n <= 4) checkDerive(n, ones, dcs, r); r.cover.forEach(c => checkText(n, c)); } };
if (FULL) for (const n of [1, 2, 3]) {
  const size = 1 << n;
  for (let code = 0; code < 3 ** size; code++) {
    const ones = [], dcs = []; let x = code;
    for (let m = 0; m < size; m++) { const d = x % 3; x = (x - d) / 3; if (d === 1) ones.push(m); else if (d === 2) dcs.push(m); }
    fn(n, ones, dcs);
  }
}
for (const [n, trials] of plan) for (let t = 0; t < trials; t++) {
  const pOne = 0.2 + R() * 0.4, pDc = R() < 0.3 ? 0 : R() * 0.25;
  const ones = [], dcs = [];
  for (let m = 0; m < 1 << n; m++) { const r = R(); if (r < pOne) ones.push(m); else if (r < pOne + pDc) dcs.push(m); }
  fn(n, ones, dcs);
}
// fixed cases: empty, full, all don't-care, classic textbook map
fn(4, [], []); fn(4, [...Array(16).keys()], []); fn(3, [], [0, 1, 2, 3, 4, 5, 6, 7]);
fn(4, [0, 2, 5, 7, 8, 10, 13, 15], []); fn(4, [4, 8, 10, 11, 12, 15], [9, 14]);
console.log(`     derive: ${derived} derived, ${gaveUp} returned null (allowed: "could not verify")`);
T.done();
