// float/index.html: IEEE-754 encode/decode at 16/32/64 bits against the platform's own
// Float16Array/Float32Array/Float64Array and an exact BigInt rounding reference; typed
// decimal/binary strings rounded once (no double rounding); the practice-round questions.
import { loadPage, rng, suite, FULL } from './harness.mjs';

const F = loadPage('float/index.html', {
  pick: 'function encodeHalfBits',
  exports: ['FMT', 'encodeBits', 'decodeValue', 'classifyBits', 'parseDecimalInput', 'parseBinaryInput', 'formatValue',
    'exactTyped', 'exactBits', 'encodeExact', 'encodeInput', 'formatErr', 'splitBits', 'newRoundQ', 'rounds'],
});
const T = suite('float');
const R = rng(99);
const FMT = F.FMT;
const N = FULL ? 10 : 1;           // full mode multiplies the random sample sizes
const hex = b => '0x' + b.toString(16).toUpperCase();

/* ── References ── */
const bits16 = x => { const a = new Float16Array(1); a[0] = x; return BigInt(new Uint16Array(a.buffer)[0]); };
const bits32 = x => { const a = new Float32Array(1); a[0] = x; return BigInt(new Uint32Array(a.buffer)[0]); };
const bits64 = x => { const a = new Float64Array(1); a[0] = x; return new BigUint64Array(a.buffer)[0]; };
const native = { 16: bits16, 32: bits32, 64: bits64 };
const fromBits = (b, w) => {
  if (w === 16) return new Float16Array(new Uint16Array([Number(b)]).buffer)[0];
  if (w === 32) return new Float32Array(new Uint32Array([Number(b)]).buffer)[0];
  return new Float64Array(new BigUint64Array([b]).buffer)[0];
};
// Exact rational n/d (n, d >= 0) to the nearest pattern, ties to even (independent of the page)
function refEncode(neg, n, d, fmt) {
  const sign = (neg ? 1n : 0n) << BigInt(fmt.w - 1);
  if (n === 0n) return sign;
  let E = n.toString(2).length - d.toString(2).length;
  if (!(E >= 0 ? n >= d << BigInt(E) : n << BigInt(-E) >= d)) E--;
  const p = fmt.mantBits; let q = Math.max(E, fmt.emin) - p;
  let num = n, den = d; if (q >= 0) den = d << BigInt(q); else num = n << BigInt(-q);
  let k = num / den; const r = num - k * den;
  if (2n * r > den || (2n * r === den && (k & 1n))) k++;
  if (k >= 1n << BigInt(p + 1)) { k >>= 1n; q++; }
  if (k < 1n << BigInt(p)) return sign | k;
  const ef = BigInt(q + p + fmt.bias);
  if (ef >= (1n << BigInt(fmt.expBits)) - 1n) return sign | (((1n << BigInt(fmt.expBits)) - 1n) << BigInt(p));
  return sign | (ef << BigInt(p)) | (k - (1n << BigInt(p)));
}
// Exact fraction of a double
function dblExact(x) {
  const b = bits64(Math.abs(x)); const e = Number(b >> 52n), m = b & ((1n << 52n) - 1n);
  const S = e ? m | (1n << 52n) : m; const q = (e || 1) - 1075;
  return q >= 0 ? { n: S << BigInt(q), d: 1n } : { n: S, d: 1n << BigInt(-q) };
}
// Exact fraction of a decimal string like -12.5e-3 (independent of the page's exactTyped)
function decExact(s) {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(s.trim());
  const frac = m[3] || '', e = (m[4] ? +m[4] : 0) - frac.length;
  const N = BigInt((m[2] + frac) || '0');
  return { neg: m[1] === '-', n: e >= 0 ? N * 10n ** BigInt(e) : N, d: e >= 0 ? 1n : 10n ** BigInt(-e) };
}

/* ── Random doubles: raw bit patterns, specials, values built to sit on half/single ties ── */
const SPECIAL = [0, -0, Infinity, -Infinity, NaN, 65504, 65519.99, 65520, -65520, 2 ** -24, 2 ** -25, 3 * 2 ** -26, 2 ** -149, 2 ** -150,
  3.4028235677973366e38, 1.401298464324817e-45, 5e-324, Number.MAX_VALUE, Number.MIN_VALUE, 6.103515625e-5, 6.097555160522461e-5];
function randDouble() {
  const r = R();
  if (r < 0.05) return R.pick(SPECIAL);
  if (r < 0.4) return fromBits(R.bits(64), 64);
  const E = R.int(340) - 170;
  let m = 1 + R();
  if (r < 0.6) { const p = R() < 0.5 ? 10 : 23; m = 1 + (R.int(2 ** p) + 0.5) / 2 ** p; }   // an exact tie at half/single
  return (R() < 0.5 ? -1 : 1) * m * 2 ** E;
}

// 1. encodeBits(double) at each width
for (let i = 0; i < 30000 * N; i++) {
  const x = randDouble();
  for (const w of [16, 32, 64]) {
    const g = F.encodeBits(x, w);
    if (Number.isNaN(x)) { T.eq('encode NaN', F.classifyBits(g, FMT[w]), 'nan', `w=${w}`); continue; }
    T.eq('encode ' + w, g, native[w](x), () => `x=${x}`);
    if (Number.isFinite(x)) { const e = dblExact(x); T.eq('encode ref ' + w, g, refEncode(x < 0 || Object.is(x, -0), e.n, e.d, FMT[w]), () => `x=${x}`); }
  }
}

// 2. decode: every half pattern; random single/double patterns
const same = (a, b) => Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b));
for (let b = 0n; b < 65536n; b++) {
  const v = F.decodeValue(b, FMT[16]);
  T.check('decode 16', same(v, fromBits(b, 16)), () => `${hex(b)} got ${v}`);
  if (!Number.isNaN(v)) T.eq('round trip 16', F.encodeBits(v, 16), b);
  if (Number.isFinite(v)) {   // half shows the exact decimal of its bits
    const s = F.formatValue(v, 16).replace('−', '-').replace('+', '');
    const X = decExact(s), Y = F.exactBits(b, FMT[16]);
    const yn = Y.n < 0n ? -Y.n : Y.n;
    T.check('format 16 exact', X.neg === (Y.n < 0n || Object.is(v, -0)) && X.n * Y.d === yn * X.d, () => `${hex(b)} shows ${s}`);
  }
}
for (let i = 0; i < 20000 * N; i++) {
  const b32 = R.bits(32), b64 = R.bits(64);
  const v32 = F.decodeValue(b32, FMT[32]), v64 = F.decodeValue(b64, FMT[64]);
  T.check('decode 32', same(v32, fromBits(b32, 32)), () => hex(b32));
  T.check('decode 64', same(v64, fromBits(b64, 64)), () => hex(b64));
  if (Number.isFinite(v32)) { const s = F.formatValue(v32, 32).replace('−', '-').replace(/^\+/, ''); T.eq('format 32 round trips', Math.fround(Number(s)), v32, () => s); }
  if (Number.isFinite(v64)) { const s = F.formatValue(v64, 64).replace('−', '-').replace(/^\+/, ''); T.eq('format 64 round trips', Number(s), v64, () => s); }
  for (const [b, w] of [[b32, 32], [b64, 64]]) {   // exactBits is the value of the pattern
    const v = w === 32 ? v32 : v64; if (!Number.isFinite(v) || v === 0) continue;
    const X = F.exactBits(b, FMT[w]), D = dblExact(v);
    T.check('exactBits ' + w, (X.n < 0n) === (v < 0) && (X.n < 0n ? -X.n : X.n) * D.d === D.n * X.d, () => hex(b));
  }
}

// 3. typed strings: the page rounds the exact typed number once, straight to each width
const typed = (raw, fmt) => ({ raw, fmt, value: fmt === 'decimal' ? F.parseDecimalInput(raw) : F.parseBinaryInput(raw) });
function randDec() {
  if (R() < 0.5) {   // within ±1e-30 relative of a half/single tie, written out exactly
    const fmt = FMT[R() < 0.5 ? 16 : 32], p = fmt.mantBits, E = R.int(20) - 10;
    const k = BigInt(R.int(2 ** p)) | (1n << BigInt(p));
    let n = 2n * k + 1n, d = 2n; const q = E - p;
    if (q >= 0) n <<= BigInt(q); else d <<= BigInt(-q);
    let dz = 0; while (d > 1n) { d /= 2n; n *= 5n; dz++; }
    const extra = 30, total = dz + extra;
    const s = (n * 10n ** BigInt(extra) + BigInt(R.int(3) - 1)).toString().padStart(total + 1, '0');
    return s.slice(0, s.length - total) + '.' + s.slice(s.length - total);
  }
  let s = ''; const len = 1 + R.int(25); for (let i = 0; i < len; i++) s += R.int(10);
  return (R() < 0.3 ? '-' : '') + s[0] + '.' + s.slice(1) + 'e' + (R.int(90) - 45);
}
for (let i = 0; i < 10000 * N; i++) {
  const s = randDec(), X = decExact(s), inp = typed(s, 'decimal');
  for (const w of [16, 32, 64]) T.eq('decimal string ' + w, F.encodeInput(inp, w), refEncode(X.neg, X.n, X.d, FMT[w]), () => s);
  T.eq('decimal string → double', F.encodeBits(inp.value, 64), refEncode(X.neg, X.n, X.d, FMT[64]), () => s);
}
function randBin() {
  if (R() < 0.5) return R() < 0.5 ? '1.' + '0'.repeat(22) + '11' + '0'.repeat(40) + '1' : '1.' + '0'.repeat(23) + '1' + '0'.repeat(40) + '1';
  let s = '1'; const len = 1 + R.int(80); for (let j = 0; j < len; j++) s += R() < 0.5 ? '0' : '1';
  const cut = 1 + R.int(s.length - 1);
  return (R() < 0.3 ? '-' : '') + s.slice(0, cut) + '.' + s.slice(cut) + 'e' + (R.int(60) - 30);
}
for (let i = 0; i < 5000 * N; i++) {
  const s = randBin(), inp = typed(s, 'binary');
  const m = /^(-?)([01]+)\.([01]*)(?:e(-?\d+))?$/.exec(s);
  const e = +(m[4] || 0) - m[3].length, Nn = BigInt('0b' + m[2] + m[3]);
  const n = e >= 0 ? Nn << BigInt(e) : Nn, d = e >= 0 ? 1n : 1n << BigInt(-e);
  for (const w of [16, 32, 64]) T.eq('binary string ' + w, F.encodeInput(inp, w), refEncode(m[1] === '-', n, d, FMT[w]), () => s);
  T.eq('binary string → double', F.encodeBits(inp.value, 64), refEncode(m[1] === '-', n, d, FMT[64]), () => s);
}
// regressions: inputs one step from a halfway point that a double in between rounds the wrong way
for (const [s, w, want] of [
  ['1.0000000596046448', 32, 0x3F800001n], ['16777217.000000001', 32, 0x4B800001n], ['1.00048828125000001', 16, 0x3C01n],
  ['1.5', 16, 0x3E00n], ['-0', 32, 0x80000000n], ['65520', 16, 0x7C00n], ['65519.99', 16, 0x7BFFn], ['1e-8', 16, 0n],
  ['5.960464477539063e-8', 16, 1n], ['3e-8', 16, 1n], ['2.9802322387695312e-8', 16, 0n]]) {
  T.eq('regression', hex(F.encodeInput(typed(s, 'decimal'), w)), hex(want), `${s} @${w}`);
}

// 4. formatErr: three significant digits of an exact fraction
for (let i = 0; i < 5000 * N; i++) {
  const n = BigInt(R.int(1e9) + 1) * (R() < 0.5 ? -1n : 1n), d = BigInt(R.int(1e9) + 1) * 10n ** BigInt(R.int(20));
  const s = F.formatErr(n, d).replace('−', '-').replace('+', '');
  const val = Number(n) / Number(d);
  const sig = s.replace(/^-/, '').replace(/e.*/, '').replace('.', '').replace(/^0+/, '');
  T.check('formatErr', Math.abs(Number(s) - val) <= Math.abs(val) * 0.0051 && sig.length <= 3 && (s.startsWith('-') === (n < 0n)), () => `${n}/${d} → ${s}`);
}

// 5. practice rounds: field answers are the stored exponent field; gap answers are the
//    exponent of the distance to the next larger float, and gap values are never negative
F.__ctx.__rand = R; F.__run('Math.random = __rand;');
for (let i = 0; i < 3000 * N; i++) {
  F.newRoundQ();
  const q = F.rounds.q;
  if (q.kind === 'field') {
    T.eq('round: field', q.answer, Number((native[q.w](q.v) >> BigInt(FMT[q.w].mantBits)) & ((1n << BigInt(FMT[q.w].expBits)) - 1n)), () => `v=${q.v} w=${q.w}`);
  } else {
    T.check('round: gap value positive', q.v > 0, () => `v=${q.v}`);
    const next = fromBits(native[32](q.v) + (q.v > 0 ? 1n : -1n), 32);   // next larger single
    const gap = next - q.v;
    T.eq('round: gap', 2 ** q.answer, gap, () => `v=${q.v} answer=${q.answer}`);
  }
  T.eq('round: value is sig×2^E', q.v, (q.v < 0 ? -1 : 1) * q.sig * 2 ** q.E);
}

T.done();
