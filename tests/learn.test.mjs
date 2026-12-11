// learn/app.js: live widget math for Fixed-Point (round-to-even, saturation, two's complement),
// Booth encoding (signed recoding invariant sum(d[i]*2^i) == signed(B)), and Overflow detection
// (C_in[MSB] ^ C_out[MSB] == signed overflow).
import { loadLibs, rng, suite, FULL } from './harness.mjs';

// Minimal interactive DOM element stub that tracks listeners, innerHTML and children by id.
function makeWidgetDOM() {
  const byId = new Map();
  function makeEl(id, val = '') {
    const listeners = {};
    const el = {
      id, value: String(val), innerHTML: '',
      addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
      dispatch(ev, nextVal) {
        if (nextVal !== undefined) el.value = String(nextVal);
        for (const fn of listeners[ev] || []) fn({ target: el });
      },
    };
    byId.set(id, el);
    return el;
  }
  const container = {
    _html: '',
    set innerHTML(s) {
      this._html = s;
      // Register any id="..." controls referenced in the widget template
      for (const m of s.matchAll(/id="([^"]+)"/g)) {
        if (!byId.has(m[1])) {
          const valM = s.slice(m.index, m.index + 120).match(/value="([^"]*)"/);
          makeEl(m[1], valM ? valM[1] : '');
        }
      }
    },
    get innerHTML() { return this._html; },
    querySelector(sel) {
      const id = sel.startsWith('#') ? sel.slice(1) : sel;
      return byId.get(id) || makeEl(id);
    },
    querySelectorAll() { return []; },
  };
  return { container, byId };
}

const ctx = loadLibs(['learn/app.js'], { document: undefined });
const { topicById } = ctx.P14M_LEARN;

const S = suite('learn widgets');
const rand = rng(0x1EA240);

// ── 1. Fixed-point widget: Q4.4, Q8.8, Q4.12, Q12.4 ──
{
  const topic = topicById('fixed-point');
  const { container, byId } = makeWidgetDOM();
  topic.interactive(container);
  const fpVal = byId.get('fpVal');
  const fpFmt = byId.get('fpFmt');
  const fpOut = byId.get('fpOutput');

  function refFixed(dec, m, f) {
    const total = m + f;
    const scale = 1 << f;
    const maxV = (1 << (total - 1)) - 1;
    const minV = -(1 << (total - 1));
    // Independent round-to-nearest-even using exact scaled value
    const x = dec * scale;
    const fl = Math.floor(x);
    const rem = x - fl;
    let raw = rem < 0.5 ? fl : rem > 0.5 ? fl + 1 : (fl % 2 === 0 ? fl : fl + 1);
    const sat = raw > maxV || raw < minV;
    if (raw > maxV) raw = maxV;
    if (raw < minV) raw = minV;
    const unsigned = raw < 0 ? raw + (1 << total) : raw;
    return {
      raw, sat, actual: raw / scale,
      bits: unsigned.toString(2).padStart(total, '0'),
    };
  }

  const formats = [[4, 4], [8, 8], [4, 12], [12, 4]];
  const cases = [
    0, 3.75, 3.7, -3.75, -8, 7.9375, 8, -8.5, 100, -100,
    // Exact half-way ties (round-to-even in Q4.4: 1/32 = 0.03125)
    0.03125, 0.09375, 0.15625, -0.03125, -0.09375, -0.15625,
    // Q8.8 / Q4.12 / Q12.4 boundary values
    -128, 127.99609375, 128, -2048, 2047.9375, 0.000244140625,
  ];
  const randCount = FULL ? 200 : 40;
  for (let i = 0; i < randCount; i++) cases.push((rand() - 0.5) * 40);

  for (const [m, f] of formats) {
    fpFmt.dispatch('change', `${m},${f}`);
    for (const dec of cases) {
      fpVal.dispatch('input', String(dec));
      const html = fpOut.innerHTML;
      const gotBits = [...html.matchAll(/class="fp-bit [^"]+">([01])</g)].map(x => x[1]).join('');
      const want = refFixed(dec, m, f);
      S.eq('fixed-point bits', gotBits, want.bits, () => `Q${m}.${f} x=${dec}`);
      const storedM = html.match(/stored as (-?\d+)/);
      S.eq('fixed-point stored', storedM ? Number(storedM[1]) : null, want.raw, () => `Q${m}.${f} x=${dec}`);
      const backM = html.match(/= <strong>(-?[\d.eE+-]+)<\/strong>/);
      S.eq('fixed-point value', backM ? Number(backM[1]) : null, want.actual, () => `Q${m}.${f} x=${dec}`);
      S.eq('fixed-point sat', html.includes('saturates'), want.sat, () => `Q${m}.${f} x=${dec}`);
    }
  }
}

// ── 2. Booth widget: radix-2 signed recoding sum(d[i]*2^i) == signed(B) ──
{
  const topic = topicById('booth-algorithm');
  const { container, byId } = makeWidgetDOM();
  topic.interactive(container);
  const bBits = byId.get('boothBits');
  const bVal = byId.get('boothVal');
  const bOut = byId.get('boothOutput');

  for (const n of [4, 8]) {
    bBits.dispatch('change', String(n));
    const vals = (n === 4 || FULL)
      ? Array.from({ length: 1 << n }, (_, i) => i - (1 << (n - 1)))
      : [-128, -127, -64, -5, -1, 0, 1, 7, 11, 14, 30, 85, 126, 127];
    for (const v of vals) {
      bVal.dispatch('input', String(v));
      const html = bOut.innerHTML;
      const digits = [...html.matchAll(/class="booth-bit booth-(?:pos|neg|zero)"[^>]*>([^<]+)<\/div>/g)]
        .map(m => m[1].trim() === '+1' ? 1 : m[1].trim() === '\u22121' ? -1 : 0)
        .reverse(); // DOM is MSB..LSB, reverse to index 0..n-1
      S.eq('booth digit count', digits.length, n, () => `n=${n} v=${v}`);
      const sum = digits.reduce((acc, d, i) => acc + d * (1 << i), 0);
      S.eq('booth weighted sum', sum, v, () => `n=${n} v=${v} d=${JSON.stringify(digits)}`);
    }
  }
}

// ── 3. Overflow widget: C_in[MSB] ^ C_out[MSB] matches exact signed range check ──
{
  const topic = topicById('overflow-detection');
  const { container, byId } = makeWidgetDOM();
  topic.interactive(container);
  const ovBits = byId.get('ovBits');
  const ovA = byId.get('ovA');
  const ovB = byId.get('ovB');
  const ovOut = byId.get('ovOutput');

  ovBits.dispatch('change', '4');
  for (let a = -8; a <= 7; a++) {
    for (let b = -8; b <= 7; b++) {
      ovA.dispatch('input', String(a));
      ovB.dispatch('input', String(b));
      const html = ovOut.innerHTML;
      const wantOv = (a + b) < -8 || (a + b) > 7;
      S.eq('overflow 4-bit', html.includes('overflow-bad'), wantOv, () => `a=${a} b=${b}`);
      const xorM = html.match(/XOR = ([01])/);
      S.eq('overflow XOR', xorM ? Number(xorM[1]) : null, wantOv ? 1 : 0, () => `a=${a} b=${b}`);
    }
  }
  ovBits.dispatch('change', '8');
  for (const [a, b] of [[100, 50], [127, 1], [-128, -1], [-128, 127], [64, 63], [-64, -64]]) {
    ovA.dispatch('input', String(a));
    ovB.dispatch('input', String(b));
    const wantOv = (a + b) < -128 || (a + b) > 127;
    S.eq('overflow 8-bit', ovOut.innerHTML.includes('overflow-bad'), wantOv, () => `a=${a} b=${b}`);
  }
}

S.done();
