/* p14m Learn: topic data, widgets and rendering.
   Runs in the browser (landing + widget mounting) and in Node
   (scripts/build-learn.mjs reads globalThis.P14M_LEARN to emit
   the static /learn/<id>/ pages). */
(function (global) {
'use strict';
/* ═══════════════════════ Content Definitions ═══════════════════════ */

/*
 * HOW TO ADD A NEW TOPIC:
 * 1. Add an entry to the TOPICS array below following the schema.
 * 2. If it belongs to a new category, add the category to CATEGORIES first.
 * 3. Set `type` to "tool", "concept", or "breakdown".
 * 4. Fill in whichever `content` fields fit the topic — the renderer adapts.
 * 5. Optionally add an `interactive` function (receives a container DOM element).
 * 6. That's it. No other code changes needed.
 */

const CATEGORIES = {
  foundations: {
    name: 'Building blocks',
    order: 0,
    intro: 'The fundamental components and conventions used throughout these topics. Start here if terms like "full adder", "gate delay", or "FA-eq" are unfamiliar.',
  },
  timing: {
    name: 'Timing and performance',
    order: 1,
    intro: 'Hardware speed is limited by how fast signals propagate through gates and wires. Understanding critical paths, setup/hold constraints, and the area-speed tradeoff is essential for designing circuits that meet timing at a target clock frequency.',
  },
  multipliers: {
    name: 'Multiplier architectures',
    order: 2,
    intro: 'Binary multiplication in hardware has three stages: partial product generation (AND gates), partial product reduction (the core architectural choice), and final addition (carry-propagate adder). Architectures differ in how they organize reduction: sequentially reusing one adder, or in parallel across a 2D array or tree. The fundamental tradeoff: more combinational hardware buys less delay.',
  },
  adders: {
    name: 'Final-stage adders',
    order: 3,
    intro: 'The final stage of any parallel multiplier is a carry-propagate addition of two rows. The choice of adder directly impacts total delay. These architectures also stand alone as general-purpose binary adders.',
  },
  numbers: {
    name: 'Number systems',
    order: 4,
    intro: 'How hardware encodes different kinds of numbers: signed integers, fractions, and real numbers with wide dynamic range. The representation determines what arithmetic the hardware can do and how much it costs.',
  },
  orderbook: {
    name: 'Order book and matching',
    order: 5,
    intro: 'How electronic exchanges organize buy and sell orders, match them, and execute trades. These data structures and algorithms are implemented in FPGA-based matching engines at trading firms, where nanosecond-level latency matters: making this a direct application of hardware engineering.',
  },
  memory: {
    name: 'Memory hierarchy',
    order: 6,
    intro: 'Processors are fast; main memory is slow. Caches bridge this gap by keeping recently and nearby data close to the CPU. Understanding how addresses map to cache locations, why some access patterns thrash, and how associativity and block size affect hit rate is fundamental to writing fast software and designing efficient hardware.',
  },
};

/* Worked math (DESIGN.md, "Worked math"): one aligned grid, like Bits' step grid.
   rows: arrays of cells; a cell is text or [text, class], where class is
   n (number, right-aligned), o (operator), b (bit, muted), r (result) or s (sentence, sans).
   tight: operators between every term, so the columns sit closer.
   The grid scrolls sideways on narrow screens instead of wrapping. */
function mathGrid(rows, label, tight) {
  const cols = Math.max(...rows.map(r => r.length));
  const cell = c => {
    const [t, k] = Array.isArray(c) ? c : [c, ''];
    return `<span${k ? ` class="${k}"` : ''}>${t}</span>`;
  };
  const body = rows.map(r => r.map(cell).join('') + '<span></span>'.repeat(cols - r.length)).join('');
  return `<div class="math-scroll" role="group" aria-label="${label}"><div class="math-grid${tight ? ' tight' : ''}" style="grid-template-columns: repeat(${cols}, max-content)">${body}</div></div>`;
}

/* Explanations (DESIGN.md, "Explanations"): things compared on the same attributes
   are a plain hairline table, one row per thing. head: column labels; rows: arrays
   of cells, the first naming the row. A cell is text or [text, class] ('t-data' sets
   a value in mono). Scrolls sideways inside its own box on narrow screens. */
function tableOf(head, rows, label) {
  const cell = (c, i) => {
    const [t, k] = Array.isArray(c) ? c : [c, ''];
    const cls = k ? ` class="${k}"` : '';
    return i ? `<td${cls}>${t}</td>` : `<th scope="row"${cls}>${t}</th>`;
  };
  const thead = '<thead><tr>' + head.map(h => `<th scope="col">${h}</th>`).join('') + '</tr></thead>';
  const tbody = '<tbody>' + rows.map(r => '<tr>' + r.map(cell).join('') + '</tr>').join('') + '</tbody>';
  return `<div class="table-scroll" role="region" tabindex="0" aria-label="${label}"><table>${thead}${tbody}</table></div>`;
}

// A two's complement pattern as its weighted sum: each bit over the term it adds,
// the MSB weighing −2^(n−1)
function weightedSum(bits, result, label) {
  const n = bits.length, top = [], sum = [];
  for (let i = 0; i < n; i++) {
    const w = 2 ** (n - 1 - i), b = bits[i];
    const term = b === '1' ? (i === 0 ? '−' + w : String(w)) : '0';
    if (i) { top.push(''); sum.push(['+', 'o']); }
    top.push([b, 'b n']);
    sum.push([term, 'n']);
  }
  sum.push(['=', 'o'], [result, 'r n']);
  return mathGrid([top, sum], label, true);
}

const TOPICS = [
  /* ── Building Blocks ── */
  {
    id: 'logic-gates',
    title: 'Logic Gates',
    shortDescription: 'AND, OR, XOR, NOT: the atomic units of digital hardware.',
    type: 'concept',
    tags: ['fundamentals'],
    category: 'foundations',
    tool: 'circuitgen',
    tryItLink: '/circuitgen/',
    content: {
      problem: 'How does hardware compute? Every digital circuit is built from a small set of Boolean logic gates.',
      howItWorks: tableOf(['Gate', 'Output', 'Written'], [
          ['AND', '1 only when <em>all</em> inputs are 1', ['A\u00B7B', 't-data']],
          ['OR', '1 when <em>any</em> input is 1', ['A+B', 't-data']],
          ['XOR (exclusive OR)', '1 when the inputs <em>differ</em>', ['A\u2295B', 't-data']],
          ['NOT (inverter)', 'the input flipped: 0 becomes 1, 1 becomes 0', '<span class="t-data">\u00ACA</span> or <span class="t-data">A\u0304</span>'],
          ['NAND, NOR', 'AND or OR followed by NOT', ''],
        ], 'Logic gates')
        + 'XOR is the "addition without carry" gate. NAND is "universal": any circuit can be built from NAND gates alone.',
      keyInsight: 'Every circuit: adders, multipliers, CPUs: is just a composition of these gates. A single gate switching is the smallest unit of time in our delay models.',
    },
    relatedTopics: ['full-adder', 'conventions'],
    order: 1,
  },
  {
    id: 'full-adder',
    title: 'Full Adder (FA)',
    shortDescription: 'Adds three 1-bit inputs (A, B, carry-in) producing a sum and carry-out.',
    type: 'concept',
    tags: ['fundamentals'],
    category: 'foundations',
    tool: 'adders',
    tryItLink: '/adders/',
    content: {
      problem: 'How do you add binary numbers one column at a time, including a carry from the previous column?',
      howItWorks: 'A full adder takes three 1-bit inputs: A, B, and C<sub>in</sub> (carry-in from the previous bit position). It produces two outputs:<br><br>'
        + '<strong>Sum</strong> = A \u2295 B \u2295 C<sub>in</sub> (XOR of all three)<br>'
        + '<strong>C<sub>out</sub></strong> = A\u00B7B + C<sub>in</sub>\u00B7(A \u2295 B) (carry-out to the next bit position)<br><br>'
        + 'Internally it uses 2 XOR gates, 2 AND gates, and 1 OR gate. The critical path from C<sub>in</sub> to C<sub>out</sub> passes through 2 gate levels, which is why one FA contributes <strong>2 gate delays</strong> to the carry chain.<br><br>'
        + 'A <strong>half adder</strong> is simpler: only 2 inputs (A, B), no carry-in. Sum = A\u2295B, Carry = A\u00B7B. Used for the least-significant bit where there is no incoming carry.',
      keyInsight: 'The full adder is the universal building block of binary arithmetic. Every adder architecture chains or arranges FAs differently: but they all use the same FA at the core.',
    },
    relatedTopics: ['logic-gates', 'conventions', 'rca'],
    order: 2,
  },
  {
    id: 'conventions',
    title: 'Measurement Conventions',
    shortDescription: 'What FA-eq, gate delays, and other notation in these topics mean.',
    type: 'concept',
    tags: ['fundamentals', 'notation'],
    category: 'foundations',
    content: {
      problem: 'How do we compare hardware architectures fairly? We need standard units for area (size) and delay (speed).',
      howItWorks: '<strong>Gate delay:</strong> the time for one logic gate (AND, OR, etc.) to switch its output. A circuit with "10 gate delays" has 10 gates in sequence on its critical path. Physical gate delays are ~10\u2013100 picoseconds depending on process, so counting gates lets us compare architectures independent of technology.<br><br>'
        + '<strong>FA-eq</strong> (full adder equivalent): a normalized unit of silicon area equal to one full adder (~5 gates). Non-adder logic, such as a CLA\u2019s lookahead gates, is converted to FA-eq so architectures can be compared on the same scale.<br><br>'
        + '<strong>Common shorthand:</strong>'
        + '<dl class="how-terms">'
        + '<dt><em>n</em></dt><dd>Operand bit width (e.g., <em>n</em> = 8 means 8-bit inputs).</dd>'
        + '<dt>MSB, LSB</dt><dd>Most and Least Significant Bit. MSB is leftmost (highest weight); LSB is rightmost (bit 0).</dd>'
        + '<dt>CPA</dt><dd>Carry-Propagate Adder, any adder that produces a final sum (RCA, CLA, etc.), such as the final stage of a Wallace Tree.</dd>'
        + '<dt>MUX</dt><dd>Multiplexer, a selector switch that picks one of several inputs (used in Carry Select adders to choose between the carry=0 and carry=1 results).</dd>'
        + '</dl>',
      keyInsight: 'FA-eq measures how much silicon you need (area/cost). Gate delays measure how fast the critical path is (speed). The core tradeoff in hardware design: spending more area (FA-eq) to reduce delay (gate delays).',
    },
    relatedTopics: ['full-adder', 'logic-gates'],
    order: 3,
  },
  {
    id: 'twos-complement',
    title: "Two's Complement",
    shortDescription: 'The standard way hardware represents negative integers.',
    type: 'concept',
    tags: ['fundamentals', 'signed'],
    category: 'foundations',
    tool: 'bits',
    tryItLink: '/bits/',
    content: {
      problem: 'How does hardware represent negative numbers using only 0s and 1s?',
      howItWorks: 'In an n-bit two\'s complement system, the MSB has a <em>negative</em> weight: \u2212(2<sup>n\u22121</sup>) instead of +(2<sup>n\u22121</sup>). The remaining bits have normal positive weights.<br><br>'
        + 'For example, in 8-bit, <code>11111011</code> adds up to <strong>\u22125</strong>:'
        + weightedSum('11111011', '\u22125', '11111011 as a weighted sum')
        + 'To negate a number: flip all bits, then add 1. So for \u22125:'
        + mathGrid([
          ['\u22125', ['=', 'o'], 'NOT(00000101)', ['+', 'o'], ['1', 'n']],
          ['', ['=', 'o'], '11111010', ['+', 'o'], ['1', 'n']],
          ['', ['=', 'o'], ['11111011', 'r']],
        ], 'Negating 5')
        + '<strong>Range:</strong> n bits represent \u2212(2<sup>n\u22121</sup>) to +(2<sup>n\u22121</sup> \u2212 1). For 8-bit: \u2212128 to +127.<br><br>'
        + 'The key advantage: addition works identically for signed and unsigned numbers: the same adder hardware handles both. Subtraction is just addition of the negated value.',
      keyInsight: 'Two\'s complement makes the adder "sign-blind": one circuit handles both signed and unsigned addition. This is why Booth\'s algorithm gets signed multiplication "for free."',
    },
    relatedTopics: ['booth-algorithm', 'full-adder'],
    order: 4,
  },
  {
    id: 'partial-products',
    title: 'Partial Products',
    shortDescription: 'The intermediate terms generated during binary multiplication.',
    type: 'concept',
    tags: ['fundamentals', 'multipliers'],
    category: 'foundations',
    tool: 'multipliers',
    tryItLink: '/multipliers/',
    content: {
      problem: 'What are partial products and why do they matter?',
      howItWorks: 'Multiplying <em>A</em> \u00D7 <em>B</em> works like long multiplication in decimal. Each bit of <em>B</em> is ANDed with every bit of <em>A</em>, giving one shifted row per multiplier bit:<br>'
        + '<pre>    1011  (A)\n  \u00D7 1101  (B)\n  \u2500\u2500\u2500\u2500\u2500\u2500\n    1011  B[0]=1 \u2192 A &lt;&lt; 0\n   0000   B[1]=0 \u2192 skip\n  1011    B[2]=1 \u2192 A &lt;&lt; 2\n 1011     B[3]=1 \u2192 A &lt;&lt; 3</pre>'
        + 'Each row is a <strong>partial product</strong>. An <em>n</em>\u00D7<em>n</em> multiplication produces <em>n</em> partial products that must be summed into the final 2<em>n</em>-bit product.<br><br>'
        + '<strong>3:2 counters:</strong> a full adder repurposed for reduction. It takes 3 partial product bits in the same column and outputs 2 bits (a sum in that column and a carry into the next), which is why FAs appear throughout Wallace Trees and carry-save arrays.',
      keyInsight: 'All multiplier architectures solve the same problem: how to sum n partial products efficiently. The choice is sequential (one at a time), array (row by row), or tree (all at once).',
    },
    relatedTopics: ['shift-and-add', 'array-multiplier', 'wallace-tree', 'full-adder', 'carry-save'],
    order: 5,
  },
  {
    id: 'carry-save',
    title: 'Carry Save Adder (CSA)',
    shortDescription: 'Adds three numbers producing two (sum + carry) with zero propagation delay.',
    type: 'concept',
    tags: ['fundamentals', 'multipliers'],
    category: 'foundations',
    tool: 'adders',
    tryItLink: '/adders/',
    content: {
      problem: 'How do you add three binary numbers without waiting for carries to ripple?',
      howItWorks: 'A carry save adder is a row of n independent full adders with <em>no carry chain between them</em>. Each FA takes one bit from each of the three input numbers and produces a sum bit and a carry bit independently. The result is two numbers (a sum row and a carry row) instead of one.<br><br>'
        + 'This is the same hardware as a single level of a ripple carry adder, but with the horizontal carry wires removed. Because no FA waits on another, the entire row completes in just <strong>2 gate delays</strong> regardless of width.<br><br>'
        + 'The tradeoff: you started with 3 numbers and now have 2. To get a final answer, you eventually need a carry-propagate adder (RCA, CLA, etc.) to combine the last two rows. Bit 0 of the carry row is always 0, so the lowest sum bit passes straight through and the final adder is n\u22121 bits wide: total delay 2 + final(n\u22121).',
      keyInsight: 'A CSA doesn\'t finish the addition: it just reduces the problem from 3 numbers to 2 in one full-adder delay, whatever the width. Stack multiple CSA layers and you get a Wallace Tree.',
    },
    relatedTopics: ['wallace-tree', 'array-multiplier', 'full-adder', 'partial-products'],
    order: 6,
  },
  {
    id: 'circuit-diagrams',
    title: 'Circuit Diagrams',
    shortDescription: 'From boolean expressions to gate-level circuits.',
    type: 'tool',
    tags: ['digital-logic', 'gates', 'circuits'],
    category: 'foundations',
    tool: 'circuitgen',
    content: {
      problem: 'How do you go from a boolean expression to actual hardware?',
      howItWorks: 'Every boolean expression maps directly to a circuit. Each operator becomes a gate, each variable becomes an input wire. The expression\u2019s AST (abstract syntax tree) <em>is</em> the circuit topology: depth in the tree corresponds to columns of gates from input to output.',
      keyInsight: 'A boolean expression and its circuit diagram are the same structure drawn two different ways.',
    },
    tryItLink: '/circuitgen/',
    relatedTopics: ['logic-gates', 'full-adder'],
    order: 7,
  },
  {
    id: 'sign-extension',
    title: 'Sign Extension',
    shortDescription: 'Widening a signed number from N to M bits without changing its value.',
    type: 'concept',
    tags: ['fundamentals', 'signed'],
    category: 'foundations',
    content: {
      problem: 'How do you widen an N-bit signed number to M bits (M > N) so it keeps the same value?',
      howItWorks: 'In two\u2019s complement, the MSB carries the sign. To extend from N to M bits, copy the sign bit into every new upper bit position. The value is unchanged because each copied bit adds 0 net weight.<br><br>'
        + 'Example: extend 4-bit \u22123 (<code>1101</code>) to 8 bits \u2192 <code>11111101</code>. The four new MSBs are all 1 (the sign). Evaluating gives the same value:'
        + weightedSum('11111101', '\u22123', '11111101 as a weighted sum')
        + 'For unsigned numbers, the equivalent is <strong>zero extension</strong>: pad the upper bits with 0. The choice between sign- and zero-extension is why ISAs have separate instructions (e.g., <code>MOVSX</code> vs <code>MOVZX</code> in x86).',
      keyInsight: 'Sign extension is just copying the MSB upward. It\u2019s free in hardware: literally wires, no gates needed.',
    },
    relatedTopics: ['twos-complement', 'overflow-detection', 'fixed-point'],
    order: 8,
  },
  {
    id: 'overflow-detection',
    title: 'Overflow Detection',
    shortDescription: 'How hardware knows when an arithmetic result doesn\u2019t fit.',
    type: 'concept',
    tags: ['fundamentals', 'signed', 'arithmetic'],
    category: 'foundations',
    content: {
      problem: 'When two N-bit numbers are added, the true mathematical result might need N+1 bits. How does hardware detect this?',
      howItWorks: '<strong>Unsigned overflow</strong> is simple: the carry-out of the MSB position is 1. This means the result exceeds 2<sup>N</sup>\u22121.<br><br>'
        + '<strong>Signed overflow</strong> is different. It occurs when the result\u2019s sign is wrong: specifically when both operands have the same sign but the result has the opposite sign. The rule:<br><br>'
        + 'Overflow = C<sub>in</sub>[MSB] \u2295 C<sub>out</sub>[MSB]<br><br>'
        + 'That is, overflow happens when the carry <em>into</em> the sign bit differs from the carry <em>out of</em> it. Equivalently, by the signs:'
        + tableOf(['Operands', 'Result', 'Overflow'], [
          ['(+) + (+)', '(\u2212)', 'yes'],
          ['(\u2212) + (\u2212)', '(+)', 'yes'],
          ['Mixed signs', 'either', 'never'],
        ], 'Signed overflow by sign')
        + 'Hardware implements this with a single XOR gate on the two carry signals. CPUs set the overflow flag (V or OF) using exactly this logic.',
      keyInsight: 'Signed overflow is a single XOR of two carry bits. The adder already produces both carries, so detection is essentially free.',
    },
    interactive: overflowWidget,
    relatedTopics: ['twos-complement', 'full-adder', 'sign-extension'],
    order: 9,
  },
  {
    id: 'fixed-point',
    title: 'Fixed-Point Representation',
    shortDescription: 'Representing fractional numbers without a floating-point unit.',
    type: 'concept',
    tags: ['fundamentals', 'numbers'],
    category: 'foundations',
    content: {
      problem: 'How do you represent numbers like 3.75 in hardware without a floating-point unit?',
      howItWorks: 'Fixed-point uses a regular integer with an <em>implied</em> binary point at a fixed position. The hardware does integer arithmetic; the programmer tracks where the point is.<br><br>'
        + '<strong>Q notation:</strong> Q<em>m</em>.<em>f</em> names the format: <em>m</em> integer bits (the sign bit included) and <em>f</em> fraction bits, <em>m</em> + <em>f</em> bits in all. Q4.4 is 8 bits: 4 before the point, 4 after.<br><br>'
        + '<strong>Converting:</strong> multiply by 2<sup><em>f</em></sup> and round to the nearest integer; that integer is what is stored. To read it back, divide by 2<sup><em>f</em></sup>.'
        + mathGrid([
          ['stored', ['=', 'o'], 'round(x \u00D7 2<sup>f</sup>)'],
          ['value', ['=', 'o'], 'stored \u00F7 2<sup>f</sup>'],
        ], 'Fixed-point conversion')
        + 'In Q4.4, 3.75 converts exactly. A value that is not a multiple of 2<sup>\u2212<em>f</em></sup> rounds, like 3.7:'
        + mathGrid([
          [['x', 'lbl n'], '', '', '', '', ['stored', 'lbl'], ['reads back', 'lbl']],
          [['3.75', 'n'], ['\u00D7', 'o'], '2<sup>4</sup>', ['=', 'o'], ['60', 'n'], '0011 1100', '0011.1100'],
          [['3.7', 'n'], ['\u00D7', 'o'], '2<sup>4</sup>', ['=', 'o'], ['59.2', 'n'], '59', '3.6875'],
        ], 'Q4.4 conversions')
        + '<strong>Range:</strong> the stored integer is two\u2019s complement, so the top bit is the sign.'
        + mathGrid([
          ['', ['from', 'lbl n'], ['up to', 'lbl']],
          ['Qm.f', ['\u22122<sup>m\u22121</sup>', 'n'], '2<sup>m\u22121</sup> \u2212 2<sup>\u2212f</sup>'],
          ['Q4.4', ['\u22128', 'n'], '7.9375'],
        ], 'Q format range')
        + 'Q4.4 does not reach 15. (This is the ARM convention. TI counts <em>m</em> without the sign bit, so the same 8 bits are Q3.4 there; check which one a datasheet uses.)<br><br>'
        + '<strong>Arithmetic:</strong> Addition and subtraction work directly if both operands use the same Q format. Multiplying two Q<em>m</em>.<em>f</em> numbers gives a double-width Q(2<em>m</em>).(2<em>f</em>) product. Shift it right by <em>f</em> to get back <em>f</em> fraction bits, then keep the low <em>m</em> + <em>f</em> bits; if the bits dropped from the top are not all copies of the sign bit, the result overflowed.<br><br>'
        + '<strong>Resolution:</strong> with <em>f</em> fractional bits, the smallest representable step is 2<sup>\u2212f</sup>. Q8.8 has resolution 1/256 \u2248 0.0039. More fractional bits = finer resolution but smaller integer range.',
      keyInsight: 'Fixed-point is just integer arithmetic with a bookkeeping convention. The hardware is identical to an integer ALU: no FPU needed.',
    },
    interactive: fixedPointWidget,
    relatedTopics: ['twos-complement', 'sign-extension', 'ieee754'],
    order: 10,
  },
  {
    id: 'priority-encoder',
    title: 'Priority Encoder',
    shortDescription: 'Given multiple active inputs, finding the highest-priority one quickly.',
    type: 'concept',
    tags: ['fundamentals', 'combinational'],
    category: 'foundations',
    content: {
      problem: 'Multiple interrupt lines or request signals are active simultaneously. How does hardware instantly determine which one to service first?',
      howItWorks: 'A priority encoder has N input lines and outputs the binary index of the highest-priority active input (plus a "valid" bit indicating at least one input is active). Priority is fixed by position: input N\u22121 has highest priority, input 0 has lowest.<br><br>'
        + 'For example, an 8-to-3 priority encoder: if inputs 2, 5, and 7 are all active, the output is <code>111</code> (binary 7) because input 7 has the highest priority.<br><br>'
        + '<strong>Implementation:</strong> can be built as a cascade of OR gates and simple logic. For an 8-input encoder, the critical path is just 3\u20134 gate delays regardless of which input is active. As a tree, the depth grows as O(log N) with the number of inputs.<br><br>'
        + '<strong>Leading zero detection</strong> is a priority encoder in disguise: given a binary number, finding the position of the most significant 1 is exactly the same as finding the highest-priority active input. This is critical for floating-point normalization and variable-length shift operations.',
      keyInsight: 'A priority encoder answers "which is the most important active signal?" in O(log N) gate depth for N inputs, whichever inputs are active: the hardware equivalent of finding the MSB.',
    },
    relatedTopics: ['logic-gates', 'barrel-shifter', 'ieee754'],
    order: 11,
  },
  {
    id: 'barrel-shifter',
    title: 'Barrel Shifter',
    shortDescription: 'Shifting by a variable amount in O(log n) delays.',
    type: 'concept',
    tags: ['fundamentals', 'combinational'],
    category: 'foundations',
    content: {
      problem: 'How do you shift a value by a variable number of positions in one clock cycle, not one position per cycle?',
      howItWorks: 'A barrel shifter decomposes the shift amount into powers of 2 and uses log\u2082(n) stages of multiplexers. Each stage conditionally shifts by 2<sup>k</sup> positions based on bit k of the shift amount.<br><br>'
        + 'For an 8-bit barrel shifter with shift amount S[2:0], every stage gives each bit a 2:1 MUX choosing between its current position and the position shifted by that stage\u2019s amount:'
        + tableOf(['Stage', 'Select bit', 'Shifts by'], [
          ['Stage 0', ['S[0]', 't-data'], ['1', 't-data']],
          ['Stage 1', ['S[1]', 't-data'], ['2', 't-data']],
          ['Stage 2', ['S[2]', 't-data'], ['4', 't-data']],
        ], 'Barrel shifter stages')
        + 'The shift amount 5 = 101\u2082 activates stages 0 and 2, shifting by 1 then by 4, for a total shift of 5. Total delay: log\u2082(n) MUX delays, regardless of the shift amount.<br><br>'
        + '<strong>Area:</strong> n \u00D7 log\u2082(n) multiplexers. For 32-bit: 32 \u00D7 5 = 160 MUXes.',
      keyInsight: 'By decomposing the shift into power-of-2 stages, a barrel shifter achieves any shift amount in O(log n) time instead of O(n).',
    },
    interactive: barrelShifterWidget,
    relatedTopics: ['priority-encoder', 'logic-gates'],
    order: 12,
  },
  {
    id: 'comparator',
    title: 'Comparator Circuits',
    shortDescription: 'How hardware compares two binary numbers to determine greater, less, or equal.',
    type: 'concept',
    tags: ['fundamentals', 'combinational', 'arithmetic'],
    category: 'foundations',
    content: {
      problem: 'How does hardware answer "is A > B?" in a single clock cycle? This is the core operation behind priority queues, sorting networks, and matching engines.',
      howItWorks: '<strong>1-bit comparator:</strong> compares two bits A and B, producing three outputs: A&gt;B, A=B, A&lt;B.<br>'
        + '\u2022 A&gt;B = A \u00B7 \u00ACB<br>'
        + '\u2022 A&lt;B = \u00ACA \u00B7 B<br>'
        + '\u2022 A=B = A \u2299 B (XNOR)<br><br>'
        + '<strong>N-bit magnitude comparator:</strong> compares from the MSB down. At each bit position, if the bits differ, the comparison is decided: the number with a 1 in that position is greater. If the bits are equal, move to the next position. If all bits are equal, the numbers are equal.<br><br>'
        + '<strong>Cascaded comparators:</strong> for wide operands, smaller comparators (e.g., 4-bit) can be cascaded. The high comparator\u2019s result takes priority; the low comparator\u2019s result is only used when the upper bits are equal. This is like carry propagation in adders, and the same acceleration techniques (lookahead, tree structures) apply.<br><br>'
        + '<strong>In practice:</strong> subtraction-based comparison (compute A\u2212B and check the sign/borrow) is often used since the ALU already has a subtractor. But dedicated comparator trees are faster when you only need the comparison result, not the difference.',
      keyInsight: 'Comparison is decided by the highest bit where <em>A</em> and <em>B</em> differ. A ripple comparator takes O(<em>n</em>) delay while a tree comparator takes O(log <em>n</em>), the same speedup CLA gives over RCA. Trading firms use tree comparators in FPGA matching engines to check price crosses in minimal cycles.',
    },
    interactive: comparatorWidget,
    relatedTopics: ['logic-gates', 'priority-encoder', 'order-matching-engine'],
    order: 13,
  },
  {
    id: 'fifo-queue',
    title: 'FIFO Queues in Hardware',
    shortDescription: 'First-in-first-out buffers: the fundamental building block for pipelining, buffering, and order matching.',
    type: 'concept',
    tags: ['fundamentals', 'sequential', 'data-structures'],
    category: 'foundations',
    content: {
      problem: 'How does hardware store a sequence of items and retrieve them in the same order? FIFOs appear everywhere: between pipeline stages, at bus interfaces, in network switches, and in order book matching engines.',
      howItWorks: '<strong>Circular buffer:</strong> the most common FIFO implementation uses a fixed-size memory array with two pointers:<br><br>'
        + '\u2022 <strong>Write pointer (tail)</strong>: points to the next empty slot. Advances on enqueue.<br>'
        + '\u2022 <strong>Read pointer (head)</strong>: points to the oldest item. Advances on dequeue.<br>'
        + '\u2022 Both pointers wrap around when they reach the end of the array.<br><br>'
        + '<strong>Full/empty detection:</strong> the tricky part. If head = tail, is the FIFO empty or full? Common solutions:<br>'
        + '\u2022 <strong>Extra bit:</strong> use (N+1)-bit pointers for an N-slot FIFO. Full when pointers match in low bits but differ in the extra bit. Empty when pointers are exactly equal.<br>'
        + '\u2022 <strong>Counter:</strong> track the number of occupied slots separately.<br>'
        + '\u2022 <strong>Waste a slot:</strong> never fill the last slot; full = (tail+1) mod size == head.<br><br>'
        + '<strong>Synchronous vs asynchronous:</strong> when the producer and consumer run on different clocks (e.g., crossing clock domains), an <em>async FIFO</em> uses Gray code pointers so only one bit transitions per cycle, making single-bit synchronization manageable via multi-stage synchronizers. This is one of the most important and subtle structures in digital design.<br><br>'
        + '<strong>Depth sizing:</strong> FIFO depth is chosen to absorb burst traffic without overflow. Too shallow = data loss under burst. Too deep = wasted area.',
      keyInsight: 'A FIFO decouples a producer from a consumer: they don\u2019t need to run at the same rate or even the same clock. In order book engines, each price level\u2019s order queue is a FIFO: first order in is the first to be matched (price-time priority).',
    },
    interactive: fifoWidget,
    relatedTopics: ['comparator', 'order-book-mechanics', 'cache-fundamentals'],
    order: 14,
  },

  {
    id: 'karnaugh-maps',
    title: 'Karnaugh Maps',
    shortDescription: 'A visual method for simplifying Boolean expressions by grouping adjacent cells.',
    type: 'tool',
    tags: ['fundamentals', 'boolean', 'minimization', 'combinational'],
    category: 'foundations',
    tool: 'kmap',
    content: {
      problem: 'A truth table with n inputs has 2<sup>n</sup> rows. Writing a sum-of-products (SOP) expression directly from the table gives one product term per 1-output row. For 4 inputs, that can be up to 16 terms. How do you find the simplest equivalent expression?',
      howItWorks: '<strong>The K-map</strong> is a 2D grid where each cell is one row of the truth table, arranged so <em>adjacent cells differ by exactly one variable</em> (Gray code ordering). This means neighboring 1-cells can always be combined.<br><br>'
        + '<strong>Grouping rules:</strong><br>'
        + '\u2022 Groups must be rectangular and contain 2<sup>k</sup> cells (1, 2, 4, 8, \u2026).<br>'
        + '\u2022 The grid wraps around: the leftmost column is adjacent to the rightmost, top row to bottom row.<br>'
        + '\u2022 Every 1-cell must be covered by at least one group. Groups can overlap.<br>'
        + '\u2022 Make groups as large as possible: each doubling eliminates one variable from that term.<br><br>'
        + '<strong>Reading the result:</strong> For each group, identify which variables stay constant across all cells in the group. Variables that are 1 appear uncomplemented; variables that are 0 appear complemented. Variables that change within the group disappear. The final expression is the OR (sum) of all group terms.<br><br>'
        + '<strong>Don\'t-cares (X):</strong> Inputs that can never occur (or whose output doesn\'t matter) can be treated as 0 or 1: whichever makes groups larger. This is free simplification that the truth table alone can\'t reveal.<br><br>'
        + '<strong>POS minimization:</strong> To get a product-of-sums (POS) form, group the 0-cells instead of the 1-cells. Each group of 0s gives a sum (OR) term, and the final expression is the AND of those terms.',
      keyInsight: 'A group of 2<sup>k</sup> cells eliminates k variables. A single cell = 0 variables eliminated (full minterm). Two cells = 1 variable gone. Four cells = 2 variables gone. The K-map makes this visual: you literally see simplification as larger rectangles.',
    },
    interactive: kmapWidget,
    tryItLink: '/kmap/',
    relatedTopics: ['logic-gates', 'circuit-diagrams'],
    order: 15,
  },
  {
    id: 'flip-flops',
    title: 'Flip-Flops & Latches',
    shortDescription: 'How hardware remembers: level-sensitive latches vs edge-triggered flip-flops.',
    type: 'concept',
    tags: ['fundamentals', 'sequential', 'storage', 'clock'],
    category: 'foundations',
    content: {
      problem: 'Logic gates are combinational: their output depends only on current inputs, with no memory. How does hardware store a bit?',
      howItWorks: '<strong>SR latch:</strong> two cross-coupled NOR (or NAND) gates form a feedback loop. Setting S=1 stores a 1; setting R=1 stores a 0. The output holds its value when both inputs are 0. Problem: S=R=1 is undefined (forbidden state).<br><br>'
        + '<strong>D latch:</strong> adds a gate to ensure only one of S/R is active. When Enable is high, the output <strong>follows</strong> the D input (transparent). When Enable goes low, the output <strong>latches</strong> and holds the last value of D. Problem: while the latch is transparent, any glitch on D passes straight through.<br><br>'
        + '<strong>D flip-flop (edge-triggered):</strong> two D latches in series with inverted enable signals (leader-follower). The output changes <strong>only on the rising edge of the clock</strong>. During the rest of the cycle, the output is stable regardless of what D does. This is what makes synchronous design work: all flip-flops sample simultaneously at the clock edge, giving combinational logic a full cycle to settle.<br><br>'
        + '<strong>Other types:</strong><br>'
        + '\u2022 <strong>T flip-flop:</strong> toggles its output when T=1. Used in counters.<br>'
        + '\u2022 <strong>JK flip-flop:</strong> like SR but J=K=1 toggles instead of being undefined. General-purpose but D is simpler and dominates modern design.<br><br>'
        + '<strong>Setup and hold:</strong> D must be stable for a window around the clock edge: <em>setup time</em> before, <em>hold time</em> after. Violating these causes <strong>metastability</strong>: the flip-flop output can float at an intermediate voltage, potentially for an unpredictable duration.',
      keyInsight: 'The D flip-flop is the universal storage element in synchronous digital design. Every register, every pipeline stage, every state machine is built from D flip-flops. The edge-triggered behavior creates a clean separation: combinational logic computes during the cycle, flip-flops capture the result at the edge.',
    },
    interactive: flipFlopWidget,
    relatedTopics: ['logic-gates', 'setup-hold', 'pipelining', 'fsm'],
    order: 16,
  },
  {
    id: 'fsm',
    title: 'Finite State Machines',
    shortDescription: 'How hardware makes decisions that depend on history: states, transitions, and outputs.',
    type: 'concept',
    tags: ['fundamentals', 'sequential', 'state-machine', 'control'],
    category: 'foundations',
    content: {
      problem: 'A combinational circuit\'s output depends only on current inputs. But many tasks need history: "output 1 only after seeing input sequence 1-0-1." How does hardware track where it is in a process?',
      howItWorks: '<strong>An FSM</strong> has a finite set of <strong>states</strong>, stored in flip-flops. On each clock edge, the machine reads its current state and inputs, computes the <strong>next state</strong> and <strong>outputs</strong> via combinational logic, and transitions.<br><br>'
        + '<strong>Moore vs Mealy:</strong><br>'
        + '\u2022 <strong>Moore:</strong> outputs depend <em>only on the current state</em>. Outputs change one cycle after the input that caused the transition. Simpler, more predictable timing.<br>'
        + '\u2022 <strong>Mealy:</strong> outputs depend on <em>current state AND current inputs</em>. Can respond in the same cycle as the input. Often needs fewer states than Moore, but outputs can glitch if inputs change asynchronously.<br><br>'
        + '<strong>State encoding:</strong><br>'
        + '\u2022 <strong>Binary:</strong> uses \u2308log<sub>2</sub>(N)\u2309 flip-flops for N states. Compact, but next-state logic can be complex.<br>'
        + '\u2022 <strong>One-hot:</strong> one flip-flop per state, exactly one is high at a time. Uses more flip-flops but next-state logic is simpler and faster: preferred in FPGAs where flip-flops are abundant.<br><br>'
        + '<strong>In practice:</strong> FSMs are everywhere in hardware. A traffic light controller, a UART receiver, a cache controller, a CPU\'s control unit, a matching engine\'s order processing pipeline: all are FSMs. The implementation is always: flip-flops for state + combinational logic for transitions and outputs.',
      keyInsight: 'An FSM is the hardware equivalent of a state machine diagram. Flip-flops store "where am I?", combinational logic answers "given where I am and what I see, where do I go next?" Every sequential circuit, from a simple counter to a CPU, is an FSM.',
    },
    interactive: fsmWidget,
    tool: 'fsm',
    tryItLink: '/fsm/',
    relatedTopics: ['flip-flops', 'logic-gates', 'setup-hold'],
    order: 17,
  },

  /* ── Timing & Performance ── */
  {
    id: 'critical-path',
    title: 'Critical Path',
    shortDescription: 'The slowest signal path that limits clock speed.',
    type: 'concept',
    tags: ['timing', 'performance'],
    category: 'timing',
    tool: 'adders',
    content: {
      problem: 'What determines the maximum clock frequency of a digital circuit?',
      howItWorks: 'The <strong>critical path</strong> is the longest combinational delay between any register output and any register input (or between primary inputs and outputs in purely combinational circuits). The clock period must be at least as long as this worst-case delay, or the circuit produces incorrect results.<br><br>'
        + 'To find the critical path:'
        + '<ol><li>Trace every possible signal path through the combinational logic.</li><li>Sum the gate delays along each path.</li><li>Identify the maximum. That path is the bottleneck.</li></ol>'
        + '<strong>Example: RCA vs CLA:</strong> In a 16-bit RCA, the worst-case critical path is the carry chain from bit 0 to the carry out: 32 gate delays. In a 16-bit two-level CLA, the lookahead logic computes the carries in parallel, so the critical path is 8 gate delays. Same function, vastly different critical paths.<br><br>'
        + 'Reducing the critical path is the central goal of most hardware optimization. Techniques include pipelining (insert registers to break long paths), parallelism (CLA instead of RCA), and speculation (Carry Select).',
      keyInsight: 'The critical path is the single bottleneck that limits your clock speed. Every optimization technique in digital design is ultimately about shortening it.',
    },
    tryItLink: '/adders/',
    relatedTopics: ['gate-delay', 'pipelining', 'area-vs-speed', 'rca', 'cla'],
    order: 1,
  },
  {
    id: 'gate-delay',
    title: 'Gate Delay & Propagation',
    shortDescription: 'Why outputs don\u2019t change instantly when inputs change.',
    type: 'concept',
    tags: ['timing', 'fundamentals'],
    category: 'timing',
    tool: 'adders',
    content: {
      problem: 'When an input changes, why doesn\u2019t the output change immediately?',
      howItWorks: 'Every logic gate has a finite <strong>propagation delay</strong> (t<sub>pd</sub>): the time from when an input changes to when the output settles to its new value. This delay exists because transistors need time to charge and discharge internal capacitances.<br><br>'
        + 'Typical values in modern CMOS: an inverter is ~10\u201320 ps, a 2-input NAND is ~15\u201330 ps. Larger fan-in gates (e.g., 4-input AND) are slower because more transistors are stacked in series.<br><br>'
        + '<strong>Rise vs fall time:</strong> t<sub>pLH</sub> (low-to-high) and t<sub>pHL</sub> (high-to-low) are often different because PMOS and NMOS transistors have different drive strengths. Datasheets usually report the worst case.<br><br>'
        + '<strong>Contamination delay</strong> (t<sub>cd</sub>) is the <em>minimum</em> delay: the earliest the output <em>might</em> start changing. This matters for hold-time analysis. The window between t<sub>cd</sub> and t<sub>pd</sub> is when the output is potentially unstable.<br><br>'
        + 'In our abstract models, we count "gate delays" as uniform units. In real design, each gate type has a different delay, and synthesis tools optimize by choosing gate sizes and topologies.',
      keyInsight: 'Gate delay is the atomic unit of hardware speed. Every timing analysis: critical path, setup/hold, pipelining: starts with knowing how long each gate takes.',
    },
    tryItLink: '/adders/',
    relatedTopics: ['critical-path', 'setup-hold', 'conventions'],
    order: 2,
  },
  {
    id: 'setup-hold',
    title: 'Setup & Hold Time',
    shortDescription: 'When data must be stable relative to the clock edge.',
    type: 'concept',
    tags: ['timing', 'sequential'],
    category: 'timing',
    content: {
      problem: 'A flip-flop captures data on the clock edge. How long must the data be stable before and after that edge?',
      howItWorks: '<strong>Setup time</strong> (t<sub>su</sub>): the minimum time data must be stable <em>before</em> the active clock edge. If data changes too close to the edge, the flip-flop may capture the wrong value or enter metastability.<br><br>'
        + '<strong>Hold time</strong> (t<sub>hold</sub>): the minimum time data must remain stable <em>after</em> the active clock edge. Changing data too soon after the edge can corrupt the captured value.<br><br>'
        + '<strong>The timing window:</strong> data must be stable during the interval [t<sub>clk</sub> \u2212 t<sub>su</sub>, t<sub>clk</sub> + t<sub>hold</sub>]. Outside this window, data is free to change.<br><br>'
        + '<strong>Setup violation</strong> means the combinational logic between two flip-flops is too slow: the fix is a faster critical path or a slower clock. <strong>Hold violation</strong> means the logic is too fast: signals race through before the capturing flip-flop is done. The fix is adding delay (buffer insertion).<br><br>'
        + '<strong>Metastability:</strong> if setup or hold is violated, the flip-flop output may hover at an intermediate voltage for an unpredictable time before eventually settling to 0 or 1. This is especially dangerous at clock domain crossings.',
      keyInsight: 'Setup time constrains how fast your clock can run. Hold time constrains how fast your logic can be. Both must be satisfied simultaneously for correct operation.',
    },
    relatedTopics: ['gate-delay', 'critical-path', 'pipelining'],
    order: 3,
  },
  {
    id: 'pipelining',
    title: 'Pipelining',
    shortDescription: 'Increasing throughput by breaking a slow path into register stages.',
    type: 'concept',
    tags: ['timing', 'performance', 'architecture'],
    category: 'timing',
    tool: 'multipliers',
    content: {
      problem: 'A combinational circuit has a long critical path limiting your clock speed. How do you increase throughput without redesigning the logic?',
      howItWorks: 'Insert registers at intermediate points in the combinational logic to split one long path into K shorter stages. Each stage completes in 1/(K) of the original delay, so the clock can run K\u00D7 faster.<br><br>'
        + '<strong>Throughput vs latency:</strong> pipelining increases <em>throughput</em> (results per second) but not <em>latency</em> (time for one result). A 4-stage pipeline produces one result per cycle at a 4\u00D7 faster clock, but each individual result still takes 4 cycles to complete.<br><br>'
        + '<strong>Example: multiplier:</strong> A combinational array multiplier for 16-bit operands might have a critical path of 60 gate delays. Splitting it into 4 pipeline stages (15 gate delays each) allows the clock to run 4\u00D7 faster. Once the pipeline is full, you get one 16-bit product every cycle.<br><br>'
        + '<strong>Cost:</strong> each pipeline stage adds a register (N flip-flops wide), increasing area and power. There\u2019s also a diminishing return: register overhead (setup time + clock-to-Q delay) eats into the speedup as stages get very short.',
      keyInsight: 'Pipelining doesn\u2019t make any single computation faster: it lets you overlap multiple computations so the throughput increases by the number of stages.',
    },
    tryItLink: '/multipliers/',
    relatedTopics: ['critical-path', 'setup-hold', 'area-vs-speed'],
    order: 4,
  },
  {
    id: 'area-vs-speed',
    title: 'Area vs Speed Tradeoffs',
    shortDescription: 'Why making a circuit faster usually costs more hardware.',
    type: 'concept',
    tags: ['timing', 'performance', 'design'],
    category: 'timing',
    tool: 'adders',
    content: {
      problem: 'Can you make any circuit arbitrarily fast? What are the limits?',
      howItWorks: 'Nearly every technique for cutting critical path delay trades silicon for parallelism:<br><br>'
        + '\u2022 <strong>RCA \u2192 CLA:</strong> lookahead logic raises area from <em>n</em> to ~2.4<em>n</em> FA-eq, dropping delay from O(<em>n</em>) to O(log <em>n</em>).<br>'
        + '\u2022 <strong>Carry Select:</strong> duplicates each block (for carry=0 and carry=1) plus MUXes (~2.3\u20132.5\u00D7 RCA area). With fixed 4-bit blocks, delay is 2<em>k</em> + 2(\u2308<em>n</em>/<em>k</em>\u2309\u22121): still linear, but one quarter the RCA slope (one MUX per block instead of one FA per bit). Delay reaches O(\u221A<em>n</em>) only when block size grows with \u221A<em>n</em>.<br>'
        + '\u2022 <strong>Pipelining:</strong> adds <em>n</em> flip-flops per stage for higher throughput.<br>'
        + '\u2022 <strong>Tree vs Array multiplier:</strong> similar FA count, but a tree\u2019s irregular wiring takes more routing area.<br><br>'
        + '<strong>Diminishing returns:</strong> the first jump (RCA to CLA) delivers a huge speedup; deeper pipelining or speculation buys smaller gains at steeper area and power cost.',
      keyInsight: 'Speed costs silicon. The art of hardware design is finding the sweet spot: the architecture that meets your timing target with minimum area and power.',
    },
    tryItLink: '/adders/',
    relatedTopics: ['critical-path', 'pipelining', 'rca', 'cla', 'carry-select', 'cache-fundamentals'],
    order: 5,
  },

  {
    id: 'pipeline-hazards',
    title: 'Pipeline Hazards',
    shortDescription: 'Data, control, and structural hazards: what breaks pipelining and how hardware fixes it.',
    type: 'concept',
    tags: ['timing', 'performance', 'pipelining', 'hazards'],
    category: 'timing',
    content: {
      problem: 'Pipelining overlaps instruction execution for higher throughput. But what happens when instruction 2 needs the result of instruction 1, which hasn\'t finished yet?',
      howItWorks: '<strong>Data hazards (RAW)</strong>: Read After Write. Instruction B reads a register that instruction A hasn\'t written back yet. Example:<br>'
        + '<code>ADD R1, R2, R3</code>: writes R1 in WB stage (cycle 5)<br>'
        + '<code>SUB R4, R1, R5</code>: needs R1 in ID stage (cycle 3)<br><br>'
        + '<strong>Without forwarding:</strong> the pipeline must <strong>stall</strong> (insert bubble cycles) until the result is available. A 2-cycle stall per dependency devastates throughput.<br><br>'
        + '<strong>Forwarding (bypassing):</strong> the result is available at the EX stage output <em>before</em> it\'s written to the register file. Hardware adds multiplexers that route the EX or MEM stage result directly to the next instruction\'s ALU input. This eliminates most stalls.<br><br>'
        + '<strong>Load-use hazard:</strong> one case forwarding can\'t fully solve. A load instruction\'s data isn\'t available until the end of the MEM stage. If the very next instruction needs that value for EX, a <strong>1-cycle stall</strong> is unavoidable. Compilers reorder instructions to fill this slot when possible (delay slot scheduling).<br><br>'
        + '<strong>Control hazards:</strong> branch instructions change the PC, but the pipeline has already fetched the next sequential instructions. Options: <strong>stall</strong> until the branch resolves (expensive), <strong>predict</strong> the branch direction (modern CPUs: ~95% accuracy), or <strong>flush</strong> the pipeline on misprediction.<br><br>'
        + '<strong>Structural hazards:</strong> two instructions need the same hardware resource in the same cycle (e.g., one memory port for both instruction fetch and data load). Solved by duplicating resources (separate instruction and data caches).',
      keyInsight: 'Forwarding is the key optimization. It works because the result exists inside the pipeline before it\'s written back: you just need wires (and muxes) to route it where it\'s needed. The only stall that remains in a well-designed pipeline is the 1-cycle load-use penalty.',
    },
    interactive: pipelineHazardWidget,
    relatedTopics: ['pipelining', 'critical-path', 'area-vs-speed'],
    order: 6,
  },

  /* ── Multiplier Architectures ── */
  {
    id: 'shift-and-add',
    title: 'Shift-and-Add',
    shortDescription: 'Sequential multiplication using one adder, reused n times.',
    type: 'tool',
    tags: ['sequential', 'multipliers'],
    category: 'multipliers',
    tool: 'multipliers',
    content: {
      problem: 'How do you multiply two n-bit numbers with minimal hardware?',
      howItWorks: '<strong>Register layout:</strong> one 2<em>n</em>-bit product register holds the running sum in its upper half and the multiplier in its lower half, reusing a single adder across <em>n</em> clock cycles.<br><br>'
        + '<strong>Each cycle:</strong> inspect the lowest bit. If it is 1, add the multiplicand into the upper half (keeping the carry-out); then shift the whole register right by one bit. After <em>n</em> cycles, the register holds the full 2<em>n</em>-bit product.',
      keyInsight: 'One <em>n</em>-bit adder, reused <em>n</em> times: trades clock cycles for minimal silicon area.',
      tradeoffs: {
        // Rows: [case, operator, formula, what it means]
        'Area': ['FA-eq', [
          ['unsigned', '', 'n', 'one n-bit adder'],
          ['signed', '', '1.2(n+1)', 'an (n+1)-bit adder plus n+1 XOR gates'],
        ]],
        'Delay': ['gate delays', [
          ['unsigned', '', '2n<sup>2</sup>', ''],
          ['signed', '', 'n(2n+3)', 'slowest'],
        ]],
        bestWhen: 'Area is critical and latency is acceptable.',
      },
    },
    tryItLink: '/multipliers/',
    relatedTopics: ['booth-algorithm', 'array-multiplier', 'partial-products'],
    order: 1,
  },
  {
    id: 'booth-algorithm',
    title: "Booth's Algorithm (Radix-2)",
    shortDescription: 'Recodes the multiplier to skip runs of 1s and handle signed natively.',
    type: 'tool',
    tags: ['sequential', 'multipliers', 'signed'],
    category: 'multipliers',
    tool: 'multipliers',
    content: {
      problem: 'How do you cut down additions in sequential multiplication and handle signed numbers without extra sign logic?',
      howItWorks: '<strong>The core idea:</strong> a run of consecutive 1s equals one subtraction plus one addition. For example, 7 is <code>0111</code> (three adds), which equals 8 \u2212 1: subtract at bit 0, then add at bit 3 (two operations instead of three). Longer runs save even more work.<br><br>'
        + '<strong>Scanning bit pairs:</strong> Booth scans the multiplier <em>B</em> from right to left, pairing each bit <code>b[i]</code> with the previous bit <code>b[i\u22121]</code> (starting with an implied <code>0</code> to the right of bit 0). Each pair picks a signed digit <code>d[i] = b[i\u22121] \u2212 b[i]</code>:'
        + tableOf(['Pair', 'd[i]', 'Action', 'Meaning'], [
          ['<span class="t-data">00</span> or <span class="t-data">11</span>', ['0', 't-data'], 'skip', 'inside a run of 0s or 1s'],
          [['10', 't-data'], ['\u22121', 't-data'], 'subtract A', 'entering a run of 1s'],
          [['01', 't-data'], ['+1', 't-data'], 'add A', 'leaving a run of 1s'],
        ], 'Booth recoding')
        + '<strong>In hardware:</strong> each cycle checks the bottom pair (<code>Q<sub>0</sub></code>, <code>Q<sub>\u22121</sub></code>), adds or subtracts the multiplicand into an (<em>n</em>+1)-bit accumulator so it never overflows, and shifts right arithmetically to keep the sign. Unsigned operands add one leading 0 bit and take <em>n</em>+1 cycles.<br><br>'
        + '<strong>Worst case:</strong> alternating bits like <code>01010101</code> trigger an operation on every bit and do worse than plain shift-and-add.',
      keyInsight: 'Signed multiplication comes for free: the recoding gives the top bit its weight of \u22122<sup><em>n</em>\u22121</sup>, and the arithmetic right shift preserves the sign.',
      tradeoffs: {
        'Area': ['FA-eq', [
          ['', '', '1.2(n+1)', 'an (n+1)-bit adder plus n+1 XOR gates for subtraction'],
        ]],
        'Delay': ['gate delays', [
          ['signed', '', 'n(2n+3)', ''],
          ['unsigned', '', '(n+1)(2n+3)', 'one extra cycle for the zero-extended multiplier'],
        ]],
        bestWhen: 'Signed multiplication, or multipliers with long runs of 1s.',
      },
    },
    interactive: boothWidget,
    tryItLink: '/multipliers/',
    relatedTopics: ['shift-and-add', 'array-multiplier', 'twos-complement'],
    order: 2,
  },
  {
    id: 'array-multiplier',
    title: 'Array Multiplier',
    shortDescription: 'Parallel n\u00D7n grid of adders with regular, layout-friendly structure.',
    type: 'tool',
    tags: ['parallel', 'multipliers', 'combinational'],
    category: 'multipliers',
    tool: 'multipliers',
    content: {
      problem: 'How do you multiply in parallel without complex tree routing?',
      howItWorks: '<strong>Partial products:</strong> an <em>n</em>\u00D7<em>n</em> grid of AND gates generates all partial product bits at once (with Baugh-Wooley sign inversions for signed mode).<br><br>'
        + '<strong>Carry-save rows:</strong> each row of full adders folds one partial product into a running sum vector and carry vector. Carries pass diagonally to the next row instead of rippling across, so each row costs just one adder delay.<br><br>'
        + '<strong>Final merge:</strong> an (<em>n</em>\u22121)-bit ripple-carry adder combines the final sum and carry rows into the 2<em>n</em>-bit product.',
      keyInsight: 'The perfectly regular 2D grid maps straight to silicon layout: easy to design, route, and manufacture.',
      tradeoffs: {
        'Area': ['FA-eq', [
          ['', '', '0.2n<sup>2</sup>', 'AND gates'],
          ['', '+', '(n\u22121)(n\u22122)', 'FA'],
          ['', '+', 'n\u22121', 'HA'],
          ['', '+', 'RCA(n\u22121)', 'a final (n\u22121)-bit ripple adder'],
          ['8 bits', '=', '64.6', ''],
        ]],
        'Delay': ['gate delays', [
          ['unsigned', '', '4n\u22124', ''],
          ['signed', '', '4n\u22122', ''],
        ]],
        bestWhen: 'Layout regularity matters more than absolute speed.',
      },
    },
    tryItLink: '/multipliers/',
    relatedTopics: ['wallace-tree', 'shift-and-add', 'carry-save', 'rca'],
    order: 3,
  },
  {
    id: 'wallace-tree',
    title: 'Wallace Tree',
    shortDescription: 'Logarithmic reduction tree: fastest with a CLA final adder.',
    type: 'tool',
    tags: ['parallel', 'multipliers', 'combinational', 'tree'],
    category: 'multipliers',
    tool: 'multipliers',
    content: {
      problem: 'How do you minimize reduction delay from n partial products to a final sum?',
      howItWorks: '<strong>3:2 compression:</strong> instead of folding rows one by one like an array, a Wallace tree groups partial product rows in threes and compresses every group in parallel with 3:2 counters (full adders). Each level turns 3 rows into 2, shrinking the height by about 1.5\u00D7.<br><br>'
        + '<strong>Reduction levels:</strong> the level count <em>L</em> follows the Dadda height sequence 2, 3, 4, 6, 9, 13, 19, 28, \u2026 (each term is \u230A1.5 \u00D7 previous\u230B): <em>L</em> is how many terms fall below <em>n</em>. That gives 4 levels for 8 bits and 6 levels for 16 bits.<br><br>'
        + '<strong>Final addition:</strong> once only 2 rows remain, a carry-propagate adder (RCA or CLA) produces the final product.',
      keyInsight: 'O(log <em>n</em>) reduction levels instead of O(<em>n</em>), at the cost of irregular wiring that is harder to lay out than an array.',
      tradeoffs: {
        'Area': ['FA-eq', [
          ['', '', '0.2n<sup>2</sup>', 'AND gates'],
          ['', '+', '', 'reduction counters'],
          ['', '+', '', 'final adder'],
          ['8 bits, CLA', '=', '79.4', 'larger than an array'],
        ]],
        'Delay': ['gate delays', [
          ['', '', '1 + 2L + CPA(w)', ''],
          ['', '', 'w ~ 1.5n', 'the width of the final 2-row overlap'],
          ['8 bits', '', 'w = 11', ''],
          ['16 bits', '', 'w = 25', ''],
        ]],
        bestWhen: 'Speed is critical: fastest multiplier architecture when paired with CLA.',
      },
    },
    tryItLink: '/multipliers/',
    relatedTopics: ['array-multiplier', 'carry-save', 'cla', 'rca'],
    order: 4,
  },

  /* ── Final-stage Adders ── */
  {
    id: 'rca',
    title: 'Ripple Carry Adder (RCA)',
    shortDescription: 'Simplest adder: carry ripples bit-by-bit from LSB to MSB.',
    type: 'tool',
    tags: ['adders', 'sequential'],
    category: 'adders',
    tool: 'adders',
    content: {
      problem: 'Add two n-bit binary numbers with minimum hardware.',
      howItWorks: 'Chain n full adders in series. Bit 0\u2019s carry-out feeds bit 1\u2019s carry-in, and so on. Each FA must wait for the previous carry: the carry ripples from LSB to MSB sequentially.',
      keyInsight: 'Delay grows linearly with width: doubling n doubles the delay.',
      tradeoffs: {
        'Area': ['FA-eq', [
          ['', '', 'n', 'minimum possible'],
        ]],
        'Delay': ['gate delays', [
          ['worst case', '', '2n', ''],
          ['last sum', '', '2n\u22121', ''],
          ['carry out', '', '2n', ''],
        ]],
        bestWhen: 'n is small or area is the primary constraint.',
      },
    },
    tryItLink: '/adders/',
    relatedTopics: ['cla', 'carry-select', 'full-adder'],
    order: 1,
  },
  {
    id: 'cla',
    title: 'Carry Lookahead Adder (CLA)',
    shortDescription: 'Computes all carries in parallel using generate/propagate logic.',
    type: 'tool',
    tags: ['adders', 'parallel', 'lookahead'],
    category: 'adders',
    tool: 'adders',
    content: {
      problem: 'How do you eliminate the sequential carry chain in addition?',
      howItWorks: '<strong>Generate and propagate:</strong> each bit precomputes two signals from its inputs alone:<br>'
        + '\u2022 <strong>Generate</strong> (<code>G = A \u00B7 B</code>): both bits are 1, so this column creates a carry regardless of carry-in.<br>'
        + '\u2022 <strong>Propagate</strong> (<code>P = A \u2295 B</code>): one bit is 1, so an incoming carry passes straight through.<br><br>'
        + '<strong>Lookahead units (CLUs):</strong> a CLU combines <em>G</em>, <em>P</em>, and <em>C</em><sub>0</sub> to compute every carry in parallel as a two-level Boolean function. Bits are grouped in 4s per CLU, and wider adders stack CLU levels hierarchically.',
      keyInsight: 'Every carry is a direct Boolean function of the inputs: <code>C<sub>1</sub> = G<sub>0</sub> + P<sub>0</sub>\u00B7C<sub>0</sub></code> settles in constant time, with no ripple.',
      tradeoffs: {
        'Area': ['FA-eq', [
          ['n bits', '', '~2.1\u20132.4n', ''],
          ['8 bits', '', '17.4', ''],
          ['32 bits', '', '76.6', ''],
        ]],
        'Delay': ['gate delays', [
          ['', '', '4\u2308log<sub>4</sub> n\u2309', 'across L lookahead levels'],
          ['', '=', '1 + 2L + 2(L\u22121) + 1', ''],
          ['16 bits', '', '8', ''],
          ['32 bits', '', '12', ''],
        ]],
        bestWhen: 'Speed is critical and about 2\u00D7 area overhead is acceptable.',
      },
    },
    tryItLink: '/adders/',
    relatedTopics: ['rca', 'carry-select', 'wallace-tree'],
    order: 2,
  },
  {
    id: 'carry-select',
    title: 'Carry Select Adder (CSeA)',
    shortDescription: 'Speculates on carry-in, computes both options, selects with a MUX.',
    type: 'tool',
    tags: ['adders', 'speculative'],
    category: 'adders',
    tool: 'adders',
    content: {
      problem: 'How do you speed up addition without full lookahead complexity?',
      howItWorks: '<strong>Speculative blocks:</strong> splits the operand into <em>k</em>-bit blocks. Block 0 is a plain ripple-carry adder fed by <em>C</em><sub>0</sub>. Every higher block runs two adders in parallel: one assuming carry-in = 0, the other assuming carry-in = 1.<br><br>'
        + '<strong>Fast selection:</strong> once the real carry arrives from the previous block, a multiplexer picks the right sum and carry-out in 2 gate delays instead of waiting for another ripple chain.',
      keyInsight: 'Speculate both outcomes, then pick: doubling the adders replaces each block\u2019s ripple chain with a single 2-delay MUX.',
      tradeoffs: {
        'Area': ['FA-eq', [
          ['n bits', '', '~2.3\u20132.5n', ''],
          ['32 bits', '', '81', ''],
        ]],
        'Delay': ['gate delays', [
          ['', '', '2k + 2(\u2308n/k\u2309\u22121)', 'first block ripples, then one 2-delay MUX per remaining block'],
        ]],
        bestWhen: 'Moderate speedup needed with predictable, regular layout.',
      },
    },
    tryItLink: '/adders/',
    relatedTopics: ['rca', 'cla'],
    order: 3,
  },

  /* ── Number Systems ── */
  {
    id: 'ieee754',
    title: 'IEEE 754 Floating Point',
    shortDescription: 'How hardware represents real numbers with wide dynamic range.',
    type: 'concept',
    tags: ['numbers', 'representation'],
    category: 'numbers',
    content: {
      problem: 'Fixed-point has limited range. How does hardware represent very large and very small numbers with the same format?',
      howItWorks: 'IEEE 754 splits a number into three fields. Their widths in bits, for single precision (32 bits) and double precision (64 bits):'
        + tableOf(['Field', 'Single', 'Double', 'What it holds'], [
          ['Sign', ['1', 't-data'], ['1', 't-data'], '0 = positive, 1 = negative'],
          ['Exponent', ['8', 't-data'], ['11', 't-data'], 'stored with a bias (127 in single, 1023 in double), so actual exponent = <em>E</em> \u2212 bias; in single the range is \u2212126 to +127'],
          ['Mantissa', ['23', 't-data'], ['52', 't-data'], 'the fractional bits after an implied leading 1 (<code>1.mantissa</code>), giving 24 bits of precision in single'],
        ], 'IEEE 754 fields, in bits')
        + 'For single precision:'
        + '<pre>value = (\u22121)<sup>sign</sup> \u00D7 2<sup>E \u2212 127</sup> \u00D7 1.mantissa</pre>'
        + '<strong>Special values:</strong>'
        + mathGrid([
          ['E = 0', 'mantissa = 0', ['\u2192', 'o'], ['\u00B10 (signed zero)', 's']],
          ['E = 0', 'mantissa \u2260 0', ['\u2192', 'o'], ['subnormal: (\u22121)<sup>s</sup> \u00D7 2<sup>\u2212126</sup> \u00D7 0.mantissa', '']],
          ['E = 255', 'mantissa = 0', ['\u2192', 'o'], ['\u00B1Infinity', 's']],
          ['E = 255', 'mantissa \u2260 0', ['\u2192', 'o'], ['NaN (Not a Number)', 's']],
        ], 'Special values'),
      keyInsight: 'The exponent gives huge dynamic range (~10<sup>\u00B138</sup> for single, ~10<sup>\u00B1308</sup> for double) while the mantissa gives ~7 or ~16 decimal digits of precision. The tradeoff vs fixed-point: much more complex hardware (FPU) for much more flexible range.',
    },
    interactive: ieeeWidget,
    tryItLink: '/float/',
    relatedTopics: ['fixed-point', 'sign-extension', 'twos-complement'],
    order: 1,
  },

  {
    id: 'endianness',
    title: 'Endianness',
    shortDescription: 'Big-endian vs little-endian: how multi-byte values map to memory addresses.',
    type: 'concept',
    tags: ['numbers', 'representation', 'memory'],
    category: 'numbers',
    content: {
      problem: 'A 32-bit integer like <code>0x44332211</code> occupies 4 bytes. When stored at memory address 0x00, which byte goes where? Different processors answer this differently.',
      howItWorks: '<code>0x44332211</code> stored at address 0x00, byte by byte:'
        + tableOf(['Address'].concat(['0x00', '0x01', '0x02', '0x03'].map(a => '<span class="t-data">' + a + '</span>')), [
          ['Big-endian', ['0x44', 't-data'], ['0x33', 't-data'], ['0x22', 't-data'], ['0x11', 't-data']],
          ['Little-endian', ['0x11', 't-data'], ['0x22', 't-data'], ['0x33', 't-data'], ['0x44', 't-data']],
        ], 'Byte order of 0x44332211')
        + '<strong>Big-endian:</strong> the <strong>most significant byte</strong> (MSB) is stored at the lowest address. '
        + 'Reads left-to-right, same as how we write numbers. Used by network protocols (TCP/IP), SPARC, and older Motorola/PowerPC.<br><br>'
        + '<strong>Little-endian:</strong> the <strong>least significant byte</strong> (LSB) is stored at the lowest address. '
        + 'Looks "backwards" but has a hardware advantage: the address of the value doesn\'t change regardless of size. The byte at address 0 is always the least significant, whether you\'re reading 1, 2, or 4 bytes. This simplifies type casting in hardware. Used by x86, ARM (default), and RISC-V (default).<br><br>'
        + '<strong>Network byte order:</strong> TCP/IP standardized big-endian. When an x86 machine sends a 16-bit port number, it must byte-swap it first (<code>htons()</code> in C). The receiver byte-swaps it back. This is a constant source of bugs when the conversion is forgotten.<br><br>'
        + '<strong>Bi-endian:</strong> ARM and RISC-V can operate in either mode, configured at boot. In practice, little-endian dominates because the x86 ecosystem established it as the default for most software.',
      keyInsight: 'Endianness only matters when you view memory as individual bytes. Inside the CPU, a 32-bit register is just a 32-bit value: there\'s no byte order. The issue arises at the boundary: storing to memory, sending over a network, or reading a binary file written by a different architecture.',
    },
    interactive: endiannessWidget,
    relatedTopics: ['ieee754', 'twos-complement'],
    order: 2,
  },

  /* ── Order Book & Matching ── */
  {
    id: 'order-book-mechanics',
    title: 'Order Book Mechanics',
    shortDescription: 'How limit order books organize bids, asks, and the spread: the core data structure of every electronic exchange.',
    type: 'concept',
    tags: ['trading', 'data-structures', 'matching'],
    category: 'orderbook',
    content: {
      problem: 'When thousands of buyers and sellers want to trade the same instrument, how does an exchange organize and prioritize their orders?',
      howItWorks: '<strong>The limit order book</strong> is the central data structure. It maintains two sorted sides:<br><br>'
        + '<strong>Bid side</strong>: buy orders, sorted highest price first (conceptually a max-heap; in practice, sorted trees or skip lists for efficient level iteration). The best bid is the highest price any buyer is willing to pay.<br>'
        + '<strong>Ask side</strong>: sell orders, sorted lowest price first (conceptually a min-heap; in practice, sorted trees or skip lists). The best ask is the lowest price any seller will accept.<br><br>'
        + '<strong>The spread</strong> is the gap between best bid and best ask. A tighter spread means more liquidity: less cost to trade immediately.<br><br>'
        + '<strong>Order types:</strong><br>'
        + '\u2022 <strong>Limit order</strong>: specifies a price. Rests in the book if no match; fills immediately if it crosses the spread (buy price \u2265 best ask, or sell price \u2264 best bid).<br>'
        + '\u2022 <strong>Market order</strong>: no price specified, fills at best available. Walks through price levels if the first level doesn\'t have enough quantity.<br>'
        + '\u2022 <strong>Iceberg/reserve order</strong>: only a portion of the total quantity is visible. After each fill, the visible portion refills from the hidden reserve.<br><br>'
        + '<strong>Depth</strong> is the cumulative quantity at each price level. A deep book is harder to move with a single order: more liquidity absorbs impact.',
      keyInsight: 'The order book is essentially two priority queues (heaps) with FIFO ordering within each price level. At each price, orders are matched first-come-first-served: this is called <strong>price-time priority</strong>, the most common matching algorithm used by major exchanges.',
    },
    tryItLink: '/orderbook/',
    relatedTopics: ['order-matching-engine', 'market-data-infrastructure', 'fifo-queue', 'comparator'],
    order: 1,
  },
  {
    id: 'order-matching-engine',
    title: 'Matching Engines & Hardware',
    shortDescription: 'How orders are matched, why FPGA implementations dominate, and why this matters for hardware engineers.',
    type: 'concept',
    tags: ['trading', 'FPGA', 'hardware', 'latency'],
    category: 'orderbook',
    content: {
      problem: 'Once orders are in the book, how does the exchange decide which orders trade against each other? And why do trading firms implement this in hardware?',
      howItWorks: '<strong>Matching (crossing)</strong> occurs when a new order\'s price crosses the spread:<br>'
        + '\u2022 New buy at price P where P \u2265 best ask \u2192 match against resting asks, starting at best ask, FIFO within each level.<br>'
        + '\u2022 New sell at price P where P \u2264 best bid \u2192 match against resting bids, starting at best bid, FIFO within each level.<br><br>'
        + '<strong>Partial fills:</strong> if a buy for 100 hits a resting ask of 60, the ask is fully filled (removed), 40 remaining continues matching at the next level. If no more levels cross, the remainder rests in the book as a new bid.<br><br>'
        + '<strong>The aggressor</strong> is the incoming order that initiates the match. Trade records track which side was the aggressor: this is how exchanges classify trades as "buy-initiated" or "sell-initiated."<br><br>'
        + '<strong>Why hardware?</strong> Exchanges (Nasdaq, CME) and trading firms implement matching engines on <strong>FPGAs</strong> for sub-microsecond latency (published figures from Optiver and Xilinx cite hundreds of nanoseconds, versus single-digit microseconds for tuned C++).<br><br>'
        + '<strong>Deterministic latency:</strong> the algorithm is simple (sorted insert + FIFO queue), but every order must finish in the exact same number of clock cycles. Software can\u2019t guarantee that past OS scheduling, cache misses, and memory allocation. An FPGA pipelines comparison, insertion, and matching at wire speed with fixed timing.',
      keyInsight: 'A matching engine is textbook digital hardware in production: comparator trees for priority queues, RAM circular buffers for per-level FIFOs, and pipelining for deterministic latency.',
    },
    tryItLink: '/orderbook/',
    relatedTopics: ['order-book-mechanics', 'comparator', 'fifo-queue', 'market-data-infrastructure'],
    order: 2,
  },
  {
    id: 'market-data-infrastructure',
    title: 'Market Data Infrastructure',
    shortDescription: 'How market data travels from exchanges to trading firms: UDP feeds, co-location, and FPGA network cards.',
    type: 'concept',
    tags: ['trading', 'networking', 'FPGA', 'latency', 'hardware'],
    category: 'orderbook',
    content: {
      problem: 'The order book you just interacted with gets its data from somewhere. In the real world, how does market data travel from an exchange to the trading firm\'s matching engine: and why does every microsecond on that path matter?',
      howItWorks: '<strong>The data feed:</strong> exchanges stream every order, cancel, and trade in compact binary formats like <strong>ITCH</strong> (Nasdaq), <strong>PITCH</strong> (Cboe), or <strong>OPRA</strong> (options). An ITCH message is 20\u201350 bytes, built for fast hardware parsing.<br><br>'
        + '<strong>Why UDP, not TCP:</strong> feeds use <strong>multicast UDP</strong>. TCP retransmissions add latency and stall the stream for everyone; UDP blasts packets to all subscribers at wire speed. Subscribers spot gaps via sequence numbers and fetch missed packets on a separate recovery channel.<br><br>'
        + '<strong>Network hops:</strong> every switch, router, or NIC adds ~100ns\u20131\u00b5s. Fewer hops means lower latency.<br><br>'
        + '<strong>Co-location:</strong> trading firms rent racks inside the exchange\u2019s data center, cutting wide-area latency completely. At 10\u201350 meters of fiber (~5ns/meter), cable length itself matters, so exchanges sell equal-length cables for fairness.<br><br>'
        + '<strong>FPGA Smart NICs:</strong> a standard OS network stack adds microseconds in interrupts, copies, and context switches. An FPGA NIC bypasses the CPU, parsing Ethernet frames and updating the hardware order book in the same cycles packets arrive, reaching single-digit or sub-microsecond tick-to-trade latency.',
      keyInsight: 'The live path is: exchange \u2192 multicast UDP \u2192 co-located switch \u2192 FPGA NIC \u2192 hardware order book \u2192 order out. Every stage is tuned to shave microseconds.',
    },
    tryItLink: '/orderbook/',
    relatedTopics: ['order-matching-engine', 'order-book-mechanics', 'fifo-queue'],
    order: 3,
  },

  /* ── Memory Hierarchy ── */
  {
    id: 'cache-fundamentals',
    title: 'Cache Memory',
    shortDescription: 'How CPU caches map addresses to fast local storage using tag, index, and offset bits.',
    type: 'concept',
    tags: ['cache', 'memory', 'locality', 'hardware', 'performance'],
    category: 'memory',
    content: {
      problem: 'A modern CPU can execute an instruction every ~0.3ns, but reading from main memory (DRAM) takes ~50\u2013100ns: a 200\u00d7 gap. Without a fast intermediary, the processor stalls waiting for data on almost every load. How does hardware bridge this speed gap?',
      howItWorks: '<strong>The cache</strong> is a small, fast SRAM buffer between CPU and DRAM. A <strong>hit</strong> returns in 1\u20134 cycles; a <strong>miss</strong> fetches a whole <strong>block</strong> from memory into the cache.<br><br>'
        + '<strong>Address breakdown:</strong> every address splits into <strong style="color:var(--d1)">tag</strong> | <strong style="color:var(--success)">index</strong> | <strong style="color:var(--mant)">offset</strong>. <strong>Index</strong> selects the cache set, <strong>tag</strong> identifies which memory block is stored there, and <strong>offset</strong> picks the byte inside the block.<br><br>'
        + '<strong>Associativity:</strong><br>'
        + '\u2022 <strong>Direct-mapped</strong> (1 way per set): fast and simple, but two addresses mapping to the same set evict each other (a <strong>conflict miss</strong>).<br>'
        + '\u2022 <strong>Set-associative</strong> (<em>k</em> ways per set): checks <em>k</em> tags in parallel; fewer conflict misses at the cost of extra comparators.<br>'
        + '\u2022 <strong>Fully associative</strong> (1 set, <em>N</em> ways): zero conflict misses, but must compare every tag at once.<br><br>'
        + '<strong>Locality and replacement:</strong> caches rely on <strong>spatial locality</strong> (fetching whole blocks because nearby addresses are accessed together) and <strong>temporal locality</strong> (evicting the <strong>LRU</strong>, least recently used, way when a set is full).',
      keyInsight: 'A cache is a hardware hash table: index is the hash, tag is the key, and associativity is slots per bucket. Thrashing happens when two addresses collide in a bucket with no spare way.',
    },
    tryItLink: '/cache/',
    relatedTopics: ['fifo-queue', 'area-vs-speed'],
    order: 1,
  },
  {
    id: 'write-policies',
    title: 'Write Policies',
    shortDescription: 'Write-through vs write-back: when and how cached writes reach main memory.',
    type: 'concept',
    tags: ['cache', 'memory', 'write-back', 'write-through', 'dirty bit'],
    category: 'memory',
    content: {
      problem: 'When the CPU writes data that\'s in the cache, the cache copy is updated instantly. But main memory still has the old value. When should the cache send the update to memory: immediately, or later?',
      howItWorks: '<strong>Write-through:</strong> every write updates both cache and main memory immediately. Simple and always consistent, but every store hits the memory bus. A small FIFO <strong>write buffer</strong> absorbs stores in the background so the CPU only stalls if the buffer fills.<br><br>'
        + '<strong>Write-back:</strong> writes update only the cache and set a 1-bit <strong>dirty</strong> flag. Memory is updated only when a dirty line is evicted, collapsing 100 repeated writes into 1 memory transfer at the cost of checking the dirty bit on eviction.<br><br>'
        + '<strong>On a write miss:</strong> <strong>write-allocate</strong> fetches the block into cache first (exploiting locality); <strong>no-write-allocate</strong> writes straight to memory.<br><br>'
        + '<strong>Common pairings:</strong><br>'
        + '\u2022 <strong>Write-back + write-allocate:</strong> standard for modern CPU L1/L2 caches.<br>'
        + '\u2022 <strong>Write-through + no-write-allocate:</strong> simpler, used in some embedded and GPU caches.',
      keyInsight: 'One dirty bit per line turns 1000 loop writes to the same element into 1 memory write, which is why modern CPU caches use write-back.',
    },
    interactive: writePolicyWidget,
    tryItLink: '/cache/',
    relatedTopics: ['cache-fundamentals', 'fifo-queue'],
    order: 2,
  },
  {
    id: 'replacement-policies',
    title: 'Cache Replacement Policies',
    shortDescription: 'LRU, FIFO, and Random: how caches decide which line to evict.',
    type: 'concept',
    tags: ['cache', 'memory', 'eviction', 'LRU', 'FIFO'],
    category: 'memory',
    content: {
      problem: 'When a cache set is full and a new block must be loaded, one existing line must be evicted. Which one? The choice directly affects hit rate, and the hardware cost varies dramatically between policies.',
      howItWorks: '<strong>LRU (Least Recently Used):</strong> evicts the line unused for the longest, exploiting temporal locality. Tracking cost grows fast with associativity:'
        + tableOf(['Ways', 'Orders', 'Bits per set'], [
          ['2-way', ['2', 't-data'], ['1', 't-data']],
          ['4-way', ['4! = 24', 't-data'], ['5', 't-data']],
          ['8-way', ['8!', 't-data'], 'exact LRU is too costly'],
        ], 'LRU tracking cost')
        + 'So real 8+ way caches use tree-based <strong>pseudo-LRU</strong> (7 bits for 8 ways).<br><br>'
        + '<strong>FIFO (First In, First Out):</strong> evicts the oldest loaded line via one counter per set. Simple, but it can evict hot data and suffers from <strong>Belady\u2019s anomaly</strong> (adding ways can increase misses, unlike LRU). Common in TLBs and write buffers rather than data caches.<br><br>'
        + '<strong>Random:</strong> picks a victim with an LFSR or counter and zero per-set state. At 8+ ways, random stays within 1\u20132% of LRU\u2019s hit rate, which is why designs like ARM Cortex-A L2 caches use it.',
      keyInsight: 'LRU wins clearly at 2\u20134 ways where tracking is cheap. At high associativity (8\u201316 ways), exact recency costs more silicon than it saves, and random replacement comes within 1\u20132% for free.',
    },
    interactive: replacementPolicyWidget,
    tryItLink: '/cache/',
    relatedTopics: ['cache-fundamentals', 'write-policies', 'fifo-queue'],
    order: 3,
  },
];

/* ═══════════════════════ Interactive Widgets ═══════════════════════ */

function boothWidget(container) {
  let bits = 8;
  let val = 14;

  function parseNum(s) {
    s = s.trim();
    if (/^-/.test(s)) return -parseNum(s.slice(1));
    if (/^0[xX]/.test(s)) return parseInt(s.substring(2), 16);
    if (/^0[bB]/.test(s)) return parseInt(s.substring(2), 2);
    if (/^0[oO]/.test(s)) return parseInt(s.substring(2), 8);
    return parseInt(s, 10);
  }

  function encode(v, n) {
    const digits = [];
    for (let i = 0; i < n; i++) {
      const prev = i === 0 ? 0 : (v >>> (i - 1)) & 1;
      const curr = (v >>> i) & 1;
      digits.push(prev - curr);
    }
    return digits;
  }

  // Build inputs once
  const field = 'display:inline-flex;align-items:center;gap:8px';
  let html = '<div class="widget-label">Try it: Booth encoding</div>';
  html += '<div class="booth-input-row">';
  html += `<label style="${field}">Width <select class="booth-input" style="width:84px;" id="boothBits">`;
  for (const b of [4, 8]) {
    html += `<option value="${b}" ${b === bits ? 'selected' : ''}>${b}-bit</option>`;
  }
  html += '</select></label>';
  html += `<label style="${field}">Multiplier B <input class="booth-input" id="boothVal" value="${val}" placeholder="14, -5, 0b01010101" type="text"></label>`;
  html += '</div>';
  html += '<div style="font-size:var(--fs-xs);color:var(--muted);margin:-2px 0 8px;">Signed two\u2019s complement (accepts decimal, 0b, or 0x).</div>';
  html += '<div id="boothOutput"></div>';
  container.innerHTML = html;

  const boothOutput = container.querySelector('#boothOutput');

  function updateOutput() {
    const clamped = val & ((1 << bits) - 1);
    const digits = encode(clamped, bits);
    const signedVal = clamped >= (1 << (bits - 1)) ? clamped - (1 << bits) : clamped;
    const isPattern = /^\s*-?0[xXbBoO]/.test(container.querySelector('#boothVal').value);
    const wrapped = !isPattern && signedVal !== val;

    let h = `<div style="margin-bottom:4px;font-size:var(--fs-xs);color:var(--muted);">Binary (${bits}-bit signed B = ${signedVal}${wrapped ? `, wrapped from ${val}` : ''}):</div>`;
    h += '<div class="widget-scroll" style="margin-bottom:8px;">';
    h += '<div class="booth-bits">';
    for (let i = bits - 1; i >= 0; i--) {
      h += `<div class="booth-bit">${(clamped >>> i) & 1}</div>`;
    }
    h += '</div>';
    h += '<div class="booth-bits" style="margin-top:2px;">';
    for (let i = bits - 1; i >= 0; i--) {
      h += `<div class="booth-bit-label">b${i}</div>`;
    }
    h += '</div></div>';

    // Booth encoding
    h += '<div style="margin-bottom:4px;font-size:var(--fs-xs);color:var(--muted);">Booth digits (01 \u2192 +1, 10 \u2192 \u22121, 00/11 \u2192 0):</div>';
    h += '<div class="widget-scroll" style="margin-bottom:8px;">';
    h += '<div class="booth-bits">';
    for (let i = bits - 1; i >= 0; i--) {
      const d = digits[i];
      const cls = d === 1 ? 'booth-pos' : d === -1 ? 'booth-neg' : 'booth-zero';
      const label = d === 1 ? '+1' : d === -1 ? '\u22121' : '0';
      h += `<div class="booth-bit ${cls}" style="font-size:11px;">${label}</div>`;
    }
    h += '</div>';
    h += '<div class="booth-bits" style="margin-top:2px;">';
    for (let i = bits - 1; i >= 0; i--) {
      h += `<div class="booth-bit-label">d${i}</div>`;
    }
    h += '</div></div>';

    // Operations
    h += '<div class="booth-result-row">';
    const ops = digits.map((d, i) => {
      if (d === 1) return `<span class="booth-op booth-pos">+A &lt;&lt; ${i}</span>`;
      if (d === -1) return `<span class="booth-op booth-neg">\u2212A &lt;&lt; ${i}</span>`;
      return null;
    }).filter(Boolean);
    if (ops.length === 0) h += 'Operations: none (product is 0).';
    else h += 'Operations: <span class="booth-ops">' + ops.join('') + '</span>';
    h += '</div>';

    // Booth efficiency note
    const nonZero = digits.filter(d => d !== 0).length;
    const onesInBinary = clamped.toString(2).split('').filter(c => c === '1').length;
    h += '<div class="booth-result-row" style="color:var(--muted);font-size:var(--fs-xs);margin-top:6px;">';
    if (nonZero < onesInBinary) {
      h += `Booth uses <strong>${nonZero}</strong> op${nonZero !== 1 ? 's' : ''} vs <strong>${onesInBinary}</strong> for shift-and-add (collapses runs of 1s).`;
    } else if (nonZero > onesInBinary) {
      h += `Booth uses <strong>${nonZero}</strong> ops vs <strong>${onesInBinary}</strong> for shift-and-add (alternating bits hurt Booth).`;
    } else {
      h += `Tie: <strong>${nonZero}</strong> op${nonZero !== 1 ? 's' : ''} for both Booth and shift-and-add.`;
    }
    h += '</div>';

    boothOutput.innerHTML = h;
  }

  container.querySelector('#boothBits').addEventListener('change', e => {
    bits = parseInt(e.target.value);
    updateOutput();
  });
  container.querySelector('#boothVal').addEventListener('input', e => {
    const v = parseNum(e.target.value);
    if (!isNaN(v)) { val = v; updateOutput(); }
  });

  updateOutput();
}

function overflowWidget(container) {
  let bits = 8;
  let valA = 100;
  let valB = 50;

  function toSigned(v, n) {
    v = v & ((1 << n) - 1);
    if (v >= (1 << (n - 1))) v -= (1 << n);
    return v;
  }

  // Build inputs once
  let html = '<div class="widget-label">Try it: Overflow detection</div>';
  html += '<div class="overflow-row">';
  html += `<select class="overflow-input" style="width:60px;" id="ovBits">`;
  for (const b of [4, 8]) {
    html += `<option value="${b}" ${b === bits ? 'selected' : ''}>${b}-bit</option>`;
  }
  html += '</select>';
  html += `<span style="font-size:var(--fs-xs);">A:</span><input class="overflow-input" id="ovA" value="${valA}" type="number">`;
  html += `<span style="font-size:var(--fs-xs);">B:</span><input class="overflow-input" id="ovB" value="${valB}" type="number">`;
  html += '</div>';
  html += '<div id="ovOutput"></div>';
  container.innerHTML = html;

  const ovOutput = container.querySelector('#ovOutput');

  function renderBits(val, label) {
    let h = `<div style="font-size:var(--fs-xs);color:var(--muted);margin-bottom:2px;">${label} (signed: ${toSigned(val, bits)}):</div>`;
    h += '<div class="widget-scroll"><div class="overflow-bits">';
    for (let i = bits - 1; i >= 0; i--) {
      const cls = i === bits - 1 ? ' sign' : '';
      h += `<div class="overflow-bit${cls}">${(val >>> i) & 1}</div>`;
    }
    h += '</div></div>';
    return h;
  }

  function updateOutput() {
    const mask = (1 << bits) - 1;
    const a = valA & mask;
    const b = valB & mask;
    const sum = (a + b) & mask;
    const signedA = toSigned(a, bits);
    const signedB = toSigned(b, bits);
    const signedSum = toSigned(sum, bits);
    const trueSum = signedA + signedB;
    const overflow = trueSum !== signedSum;

    const msbMask = 1 << (bits - 1);
    const lowerMask = msbMask - 1;
    const lowerSum = (a & lowerMask) + (b & lowerMask);
    const cIn = (lowerSum >> (bits - 1)) & 1;
    const fullSum = a + b;
    const cOut = (fullSum >> bits) & 1;

    let h = renderBits(a, 'A');
    h += renderBits(b, 'B');
    h += '<div style="border-top:1px solid var(--rule);margin:6px 0;"></div>';
    h += renderBits(sum, 'A + B');

    h += '<div class="overflow-result">';
    h += `C<sub>in</sub>[MSB] = ${cIn}, C<sub>out</sub>[MSB] = ${cOut}, XOR = ${cIn ^ cOut}<br>`;
    if (overflow) {
      h += `<span class="overflow-bad">Overflow! True result ${trueSum} doesn\u2019t fit in ${bits} bits (range ${-(1<<(bits-1))} to ${(1<<(bits-1))-1}).</span>`;
    } else {
      h += `<span class="overflow-ok">No overflow. Result ${signedSum} is correct.</span>`;
    }
    h += '</div>';

    ovOutput.innerHTML = h;
  }

  container.querySelector('#ovBits').addEventListener('change', e => { bits = parseInt(e.target.value); updateOutput(); });
  container.querySelector('#ovA').addEventListener('input', e => { valA = parseInt(e.target.value) || 0; updateOutput(); });
  container.querySelector('#ovB').addEventListener('input', e => { valB = parseInt(e.target.value) || 0; updateOutput(); });

  updateOutput();
}

function fixedPointWidget(container) {
  let decimal = 3.75;
  let intBits = 4;
  let fracBits = 4;

  // Build inputs once
  let html = '<div class="widget-label">Try it: Fixed-point converter</div>';
  html += '<div class="fp-row">';
  // Each label wraps its control, so a label never wraps away from what it names
  const field = 'display:inline-flex;align-items:center;gap:8px';
  html += `<label style="${field}">Number <input class="fp-input" id="fpVal" value="${decimal}" placeholder="e.g. 3.75" type="text" inputmode="decimal" style="width:100px;"></label>`;
  html += `<label style="${field}">Format `;
  html += `<select class="fp-select" id="fpFmt">`;
  for (const [m, f] of [[4,4],[8,8],[4,12],[12,4]]) {
    const sel = m === intBits && f === fracBits ? 'selected' : '';
    html += `<option value="${m},${f}" ${sel}>Q${m}.${f} (${m+f}-bit)</option>`;
  }
  html += '</select></label>';
  html += '</div>';
  html += '<div id="fpOutput"></div>';
  container.innerHTML = html;

  const fpOutput = container.querySelector('#fpOutput');

  function updateOutput() {
    const totalBits = intBits + fracBits;
    const scale = 1 << fracBits;
    const maxVal = (1 << (totalBits - 1)) - 1;
    const minVal = -(1 << (totalBits - 1));
    const maxDecimal = maxVal / scale;
    const minDecimal = minVal / scale;

    // Round to nearest, ties to even (scaling by 2^f is exact, so ties are exact .5s)
    const x = decimal * scale;
    const fl = Math.floor(x);
    const d = x - fl;
    let raw = d < 0.5 ? fl : d > 0.5 ? fl + 1 : (fl % 2 === 0 ? fl : fl + 1);
    let saturated = false;
    if (raw > maxVal) { raw = maxVal; saturated = true; }
    if (raw < minVal) { raw = minVal; saturated = true; }
    const actual = raw / scale;

    const unsigned = raw < 0 ? raw + (1 << totalBits) : raw;

    let h = '<div class="widget-scroll"><div class="fp-bits">';
    for (let i = totalBits - 1; i >= 0; i--) {
      const bit = (unsigned >>> i) & 1;
      const cls = i >= fracBits ? 'int-part' : 'frac-part';
      h += `<div class="fp-bit ${cls}">${bit}</div>`;
      if (i === fracBits) h += '<span class="fp-radix">.</span>';
    }
    h += '</div></div>';

    h += '<div class="fp-info">';
    // The working: scale by 2^f, round, and that integer is the bits above
    const scaled = +(decimal * scale).toPrecision(12);
    h += `<strong>Working:</strong> ${decimal} \u00D7 2<sup>${fracBits}</sup> = ${scaled}`;
    if (saturated) h += `, beyond the ${raw === maxVal ? 'largest' : 'smallest'} stored integer, so it saturates to ${raw}`;
    else if (scaled !== raw) h += `, which rounds to ${raw}`;
    h += ` \u2192 stored as ${raw}${raw < 0 ? ` (two\u2019s complement ${unsigned.toString(2).padStart(totalBits, '0')})` : ''}<br>`;
    h += `<strong>Q${intBits}.${fracBits}</strong>: ${intBits} integer bits including the sign bit, ${fracBits} fraction bits (${totalBits} bits total)<br>`;
    h += `Reading it back: ${raw} \u00F7 2<sup>${fracBits}</sup> = <strong>${actual}</strong>`;
    if (!saturated && actual !== decimal) h += ` (off by ${+Math.abs(actual - decimal).toPrecision(6)}: the nearest step, ties to even)`;
    h += `<br>Range: [${minDecimal}, ${maxDecimal}], resolution: ${(1/scale).toFixed(fracBits <= 8 ? fracBits : 8)}`;
    h += '</div>';

    fpOutput.innerHTML = h;
  }

  container.querySelector('#fpVal').addEventListener('input', e => {
    const v = parseFloat(e.target.value);
    if (!isNaN(v)) { decimal = v; updateOutput(); }
  });
  container.querySelector('#fpFmt').addEventListener('change', e => {
    const [m, f] = e.target.value.split(',').map(Number);
    intBits = m; fracBits = f; updateOutput();
  });

  updateOutput();
}

function barrelShifterWidget(container) {
  const n = 8;
  let shift = 5;
  const stages = Math.ceil(Math.log2(n));

  // Build inputs once
  let html = '<div class="widget-label">Barrel shifter: 8-bit, 3 stages</div>';
  html += '<div id="barrelOutput" class="widget-scroll"></div>';
  html += '<div class="barrel-note">';
  html += `Shift amount: <input class="overflow-input" id="barrelShift" type="number" min="0" max="${n-1}" value="${shift}" style="width:50px;"> `;
  html += `<span id="barrelBinary">= ${shift.toString(2).padStart(stages, '0')}<sub>2</sub></span>`;
  html += `<br>Each stage: if control bit is 1, shift by 2<sup>k</sup>; if 0, pass through. Active stages highlighted.`;
  html += '</div>';
  container.innerHTML = html;

  const barrelOutput = container.querySelector('#barrelOutput');
  const barrelBinary = container.querySelector('#barrelBinary');

  function updateOutput() {
    let h = '<div class="barrel-diagram">';

    // Input row
    h += '<div class="barrel-stage"><div class="barrel-label">Input</div><div class="barrel-muxes">';
    for (let i = n - 1; i >= 0; i--) h += `<div class="barrel-mux pass">d${i}</div>`;
    h += '</div></div>';

    // Each stage
    let current = [];
    for (let i = 0; i < n; i++) current[i] = i;

    for (let s = 0; s < stages; s++) {
      const shiftAmt = 1 << s;
      const active = (shift >> s) & 1;
      const next = [];

      h += `<div class="barrel-stage"><div class="barrel-label">Stage ${s}<br>shift ${shiftAmt}${active ? ' \u2713' : ''}</div><div class="barrel-muxes">`;
      for (let i = n - 1; i >= 0; i--) {
        if (active && i - shiftAmt >= 0) {
          next[i] = current[i - shiftAmt];
          h += `<div class="barrel-mux">d${next[i]}</div>`;
        } else if (active && i - shiftAmt < 0) {
          next[i] = -1;
          h += '<div class="barrel-mux">0</div>';
        } else {
          next[i] = current[i];
          h += `<div class="barrel-mux pass">d${next[i]}</div>`;
        }
      }
      h += '</div></div>';
      current = next;
    }

    // Output row
    h += '<div class="barrel-stage"><div class="barrel-label">Output</div><div class="barrel-muxes">';
    for (let i = n - 1; i >= 0; i--) {
      const v = current[i] < 0 ? '0' : 'd' + current[i];
      h += `<div class="barrel-mux">${v}</div>`;
    }
    h += '</div></div>';
    h += '</div>';

    barrelOutput.innerHTML = h;
    barrelBinary.innerHTML = `= ${shift.toString(2).padStart(stages, '0')}<sub>2</sub>`;
  }

  container.querySelector('#barrelShift').addEventListener('input', e => {
    const v = parseInt(e.target.value);
    if (!isNaN(v) && v >= 0 && v < n) { shift = v; updateOutput(); }
  });

  updateOutput();
}

function ieeeWidget(container) {
  let inputStr = '3.14';

  // Build input once
  let html = '<div class="widget-label">Try it: IEEE 754 single precision</div>';
  html += '<div class="ieee-row">';
  html += `<input class="ieee-input" id="ieeeVal" value="${inputStr}" placeholder="decimal number" type="text">`;
  html += '</div>';
  html += '<div id="ieeeOutput"></div>';
  container.innerHTML = html;

  const ieeeOutput = container.querySelector('#ieeeOutput');

  function updateOutput() {
    const val = parseFloat(inputStr);

    if (isNaN(val) && inputStr.toLowerCase() !== 'nan') {
      ieeeOutput.innerHTML = '<div class="ieee-info">Enter a number, "Infinity", "-Infinity", or "NaN".</div>';
      return;
    }

    // Get the IEEE 754 bits via DataView
    const buf = new ArrayBuffer(4);
    const dv = new DataView(buf);
    if (inputStr.toLowerCase() === 'nan') dv.setFloat32(0, NaN);
    else dv.setFloat32(0, val);
    const bits32 = dv.getUint32(0);

    const sign = (bits32 >>> 31) & 1;
    const exp = (bits32 >>> 23) & 0xFF;
    const mant = bits32 & 0x7FFFFF;

    let h = '';

    // Field labels + bits share one horizontal scroller so they stay aligned
    h += '<div class="widget-scroll">';
    h += '<div class="ieee-field-labels">';
    h += '<div class="ieee-field-label sign">S</div>';
    h += '<div class="ieee-field-label exp">Exponent (8 bits)</div>';
    h += '<div class="ieee-field-label mant">Mantissa (23 bits)</div>';
    h += '</div>';

    // Bit display
    h += '<div class="ieee-bits">';
    h += `<div class="ieee-bit ieee-sign">${sign}</div>`;
    for (let i = 7; i >= 0; i--) {
      h += `<div class="ieee-bit ieee-exp">${(exp >>> i) & 1}</div>`;
    }
    for (let i = 22; i >= 0; i--) {
      h += `<div class="ieee-bit ieee-mant">${(mant >>> i) & 1}</div>`;
    }
    h += '</div>';
    h += '</div>';

    // Interpretation
    h += '<div class="ieee-info">';
    h += `<span style="color:var(--error);">Sign:</span> ${sign} (${sign ? 'negative' : 'positive'})<br>`;
    const expActual = exp === 0
      ? (mant === 0 ? 'zero, no exponent applies' : '\u2212126 (actual, subnormal: field 0 uses 1 \u2212 127)')
      : exp === 255 ? 'special (infinity or NaN)' : `${exp - 127} (actual)`;
    h += `<span style="color:var(--d1);">Exponent:</span> ${exp} (biased) = ${expActual}<br>`;
    h += `<span style="color:var(--success);">Mantissa:</span> 0x${mant.toString(16).toUpperCase().padStart(6, '0')} = ${mant} / 2<sup>23</sup><br>`;

    if (exp === 0 && mant === 0) {
      h += `<span class="ieee-special">${sign ? '\u2212' : '+'}0 (zero)</span>`;
    } else if (exp === 0) {
      const denorm = mant / (1 << 23);
      const value = (sign ? -1 : 1) * Math.pow(2, -126) * denorm;
      h += `<span class="ieee-special">Denormalized:</span> (\u22121)<sup>${sign}</sup> \u00D7 2<sup>\u2212126</sup> \u00D7 0.${mant.toString(2).padStart(23,'0')} = ${value.toExponential(6)}`;
    } else if (exp === 255 && mant === 0) {
      h += `<span class="ieee-special">${sign ? '\u2212' : '+'}Infinity</span>`;
    } else if (exp === 255) {
      h += '<span class="ieee-special">NaN (Not a Number)</span>';
    } else {
      const significand = 1 + mant / (1 << 23);
      h += `Value = (\u22121)<sup>${sign}</sup> \u00D7 2<sup>${exp - 127}</sup> \u00D7 ${significand.toFixed(8)} = <strong>${dv.getFloat32(0)}</strong>`;
    }
    h += '</div>';

    ieeeOutput.innerHTML = h;
  }

  container.querySelector('#ieeeVal').addEventListener('input', e => { inputStr = e.target.value; updateOutput(); });

  updateOutput();
}

function comparatorWidget(container) {
  let bits = 8;
  let valA = 183;
  let valB = 170;

  let html = '<div class="widget-label">Try it: Magnitude comparator</div>';
  html += '<div class="cmp-input-row">';
  html += '<select class="cmp-input" style="width:60px;" id="cmpBits">';
  for (const b of [4, 8]) html += `<option value="${b}" ${b === bits ? 'selected' : ''}>${b}-bit</option>`;
  html += '</select>';
  html += '<span style="font-size:var(--fs-xs);">A:</span><input class="cmp-input" id="cmpA" value="' + valA + '" type="number">';
  html += '<span style="font-size:var(--fs-xs);">B:</span><input class="cmp-input" id="cmpB" value="' + valB + '" type="number">';
  html += '</div>';
  html += '<div id="cmpOutput"></div>';
  container.innerHTML = html;

  const cmpOutput = container.querySelector('#cmpOutput');

  function updateOutput() {
    const mask = (1 << bits) - 1;
    const a = valA & mask;
    const b = valB & mask;

    // Find the deciding bit
    let decidingBit = -1;
    for (let i = bits - 1; i >= 0; i--) {
      const aBit = (a >>> i) & 1;
      const bBit = (b >>> i) & 1;
      if (aBit !== bBit) { decidingBit = i; break; }
    }

    let h = '';
    // Unsigned n-bit comparator: say so when an input does not fit
    [['A', valA, a], ['B', valB, b]].forEach(([nm, v, m]) => {
      if (v !== m) h += '<div style="font-size:var(--fs-xs);color:var(--warn);margin-bottom:6px;">' + nm + ' = ' + v + ' does not fit in ' + bits + ' unsigned bits (0 to ' + mask + '), so the comparator sees its low ' + bits + ' bits: ' + m + '.</div>';
    });

    // Render A bits
    h += '<div style="font-size:var(--fs-xs);color:var(--muted);margin-bottom:2px;">A = ' + a + ':</div>';
    h += '<div class="widget-scroll"><div class="cmp-bits-row">';
    for (let i = bits - 1; i >= 0; i--) {
      const bit = (a >>> i) & 1;
      let cls = 'cmp-bit';
      if (i === decidingBit) cls += ' deciding';
      else if (decidingBit !== -1 && i < decidingBit) cls += ' skipped';
      else if (decidingBit === -1) cls += ' equal';
      h += '<div class="' + cls + '">' + bit + '</div>';
    }
    h += '</div></div>';

    // Render B bits
    h += '<div style="font-size:var(--fs-xs);color:var(--muted);margin-bottom:2px;margin-top:4px;">B = ' + b + ':</div>';
    h += '<div class="widget-scroll"><div class="cmp-bits-row">';
    for (let i = bits - 1; i >= 0; i--) {
      const bit = (b >>> i) & 1;
      let cls = 'cmp-bit';
      if (i === decidingBit) cls += ' deciding';
      else if (decidingBit !== -1 && i < decidingBit) cls += ' skipped';
      else if (decidingBit === -1) cls += ' equal';
      h += '<div class="' + cls + '">' + bit + '</div>';
    }
    h += '</div></div>';

    // Step-by-step explanation
    h += '<div class="cmp-step">';
    let steps = [];
    for (let i = bits - 1; i >= 0; i--) {
      const aBit = (a >>> i) & 1;
      const bBit = (b >>> i) & 1;
      if (aBit === bBit) {
        steps.push('Bit ' + i + ': A[' + i + ']=' + aBit + ' = B[' + i + ']=' + bBit + ': equal, check next');
        if (i === 0 && decidingBit === -1) {
          steps.push('All bits equal, so A = B');
        }
      } else {
        steps.push('Bit ' + i + ': A[' + i + ']=' + aBit + ' \u2260 B[' + i + ']=' + bBit + ', so ' + (aBit > bBit ? 'A > B' : 'A < B') + ' (decided)');
        break;
      }
    }
    h += steps.join('<br>');
    h += '</div>';

    // Result
    h += '<div class="cmp-result">';
    if (a > b) h += '<span class="cmp-gt">A > B</span>: decided at bit ' + decidingBit + ' (A has 1, B has 0)';
    else if (a < b) h += '<span class="cmp-lt">A < B</span>: decided at bit ' + decidingBit + ' (A has 0, B has 1)';
    else h += '<span class="cmp-eq">A = B</span>: all ' + bits + ' bits are identical';
    h += '</div>';

    cmpOutput.innerHTML = h;
  }

  container.querySelector('#cmpBits').addEventListener('change', function(e) { bits = parseInt(e.target.value); updateOutput(); });
  container.querySelector('#cmpA').addEventListener('input', function(e) { valA = parseInt(e.target.value) || 0; updateOutput(); });
  container.querySelector('#cmpB').addEventListener('input', function(e) { valB = parseInt(e.target.value) || 0; updateOutput(); });
  updateOutput();
}

function fifoWidget(container) {
  const SIZE = 8;
  let fifo = new Array(SIZE).fill(null);
  let head = 0;    // read pointer
  let tail = 0;    // write pointer
  let count = 0;
  let nextVal = 1;
  let log = [];

  let html = '<div class="widget-label">Try it: Circular FIFO (8 slots)</div>';
  html += '<div class="fifo-controls">';
  html += '<input class="fifo-input" id="fifoVal" value="1" type="number" min="0" max="99">';
  html += '<button class="fifo-btn" id="fifoEnq">Enqueue</button>';
  html += '<button class="fifo-btn" id="fifoDeq">Dequeue</button>';
  html += '<button class="fifo-btn" id="fifoReset">Clear</button>';
  html += '</div>';
  html += '<div id="fifoOutput"></div>';
  container.innerHTML = html;

  const fifoOutput = container.querySelector('#fifoOutput');
  const fifoValInput = container.querySelector('#fifoVal');

  function enqueue() {
    if (count >= SIZE) { log.push('FULL: enqueue rejected'); render(); return; }
    const v = parseInt(fifoValInput.value) || 0;
    fifo[tail] = v;
    log.push('Enqueue ' + v + ' at slot ' + tail);
    tail = (tail + 1) % SIZE;
    count++;
    nextVal = v + 1;
    fifoValInput.value = nextVal;
    render();
  }

  function dequeue() {
    if (count <= 0) { log.push('EMPTY: dequeue rejected'); render(); return; }
    const v = fifo[head];
    fifo[head] = null;
    log.push('Dequeue ' + v + ' from slot ' + head);
    head = (head + 1) % SIZE;
    count--;
    render();
  }

  function reset() {
    fifo = new Array(SIZE).fill(null);
    head = 0; tail = 0; count = 0; nextVal = 1;
    fifoValInput.value = '1';
    log = ['FIFO cleared'];
    render();
  }

  function render() {
    let h = '';

    // Pointer labels + ring + index labels share one horizontal scroller
    h += '<div class="widget-scroll">';
    h += '<div class="fifo-labels">';
    for (let i = 0; i < SIZE; i++) {
      let lbl = '';
      if (i === head && i === tail) lbl = '<span class="fifo-ptr-label fifo-ptr-rd">H</span><span class="fifo-ptr-label fifo-ptr-wr">T</span>';
      else if (i === head) lbl = '<span class="fifo-ptr-label fifo-ptr-rd">Head</span>';
      else if (i === tail) lbl = '<span class="fifo-ptr-label fifo-ptr-wr">Tail</span>';
      h += '<div class="fifo-label-cell">' + lbl + '</div>';
    }
    h += '</div>';

    // Slots
    h += '<div class="fifo-ring">';
    for (let i = 0; i < SIZE; i++) {
      let cls = 'fifo-slot';
      if (fifo[i] !== null) cls += ' occupied';
      if (i === head && count > 0) cls += ' head-slot';
      if (i === tail) cls += ' tail-slot';
      const display = fifo[i] !== null ? fifo[i] : '\u00B7';
      h += '<div class="' + cls + '">' + display + '</div>';
    }
    h += '</div>';

    // Index labels
    h += '<div class="fifo-labels">';
    for (let i = 0; i < SIZE; i++) h += '<div class="fifo-label-cell">[' + i + ']</div>';
    h += '</div>';
    h += '</div>';

    // Status
    h += '<div class="fifo-status">';
    h += 'Count: <strong>' + count + '/' + SIZE + '</strong>';
    if (count === SIZE) h += ': <span class="fifo-status-full">FULL</span>';
    else if (count === 0) h += ': <span class="fifo-status-empty">EMPTY</span>';
    h += ' | Head: ' + head + ' | Tail: ' + tail;
    h += '</div>';

    // Log (last 5 entries)
    if (log.length > 0) {
      h += '<div class="fifo-log">';
      const recent = log.slice(-5);
      for (let i = recent.length - 1; i >= 0; i--) h += recent[i] + '<br>';
      h += '</div>';
    }

    fifoOutput.innerHTML = h;

    // Update button states
    container.querySelector('#fifoEnq').disabled = count >= SIZE;
    container.querySelector('#fifoDeq').disabled = count <= 0;
  }

  container.querySelector('#fifoEnq').addEventListener('click', enqueue);
  container.querySelector('#fifoDeq').addEventListener('click', dequeue);
  container.querySelector('#fifoReset').addEventListener('click', reset);
  render();
}

function writePolicyWidget(container) {
  const CACHE_LINES = 4;
  const MEM_SIZE = 8;
  let policy = 'write-through';
  let cache = new Array(CACHE_LINES).fill(null); // {addr, val, dirty}
  let mem = [];
  let log = [];
  let wbCount = 0;
  let memWrites = 0;

  function reset() {
    cache = new Array(CACHE_LINES).fill(null);
    mem = [];
    for (let i = 0; i < MEM_SIZE; i++) mem.push({ addr: i, val: 0 });
    log = [];
    wbCount = 0;
    memWrites = 0;
    render();
  }

  function mapSet(addr) { return addr % CACHE_LINES; }

  function doWrite(addr, val) {
    const set = mapSet(addr);
    const line = cache[set];

    if (line && line.addr === addr) {
      // Write hit
      line.val = val;
      if (policy === 'write-through') {
        mem[addr].val = val;
        memWrites++;
        log.push(`<span style="color:var(--success)">HIT</span> Write addr ${addr} = ${val}. Cache + memory updated. <span style="color:var(--muted)">(mem write #${memWrites})</span>`);
      } else {
        line.dirty = true;
        log.push(`<span style="color:var(--success)">HIT</span> Write addr ${addr} = ${val}. Cache updated, marked <strong style="color:var(--mant)">dirty</strong>.`);
      }
    } else {
      // Write miss — write-allocate: fetch then write
      if (line && line.dirty) {
        // Evict dirty line: write back
        mem[line.addr].val = line.val;
        memWrites++;
        wbCount++;
        log.push(`<span style="color:var(--mant)">EVICT</span> Dirty line addr ${line.addr} written back to memory. <span style="color:var(--muted)">(mem write #${memWrites})</span>`);
      }
      // Allocate
      cache[set] = { addr, val, dirty: false };
      if (policy === 'write-through') {
        mem[addr].val = val;
        memWrites++;
        log.push(`<span style="color:var(--error)">MISS</span> Write addr ${addr} = ${val}. Allocated + memory updated. <span style="color:var(--muted)">(mem write #${memWrites})</span>`);
      } else {
        cache[set].dirty = true;
        log.push(`<span style="color:var(--error)">MISS</span> Write addr ${addr} = ${val}. Allocated, marked <strong style="color:var(--mant)">dirty</strong>.`);
      }
    }
    render();
  }

  function render() {
    let h = '<div class="widget-label">Try it: Write policies</div>';

    // Policy toggle
    h += '<div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap;align-items:center">';
    h += `<button class="wp-pol btn-t ${policy === 'write-through' ? 'on' : ''}" data-p="write-through">Write-through</button>`;
    h += `<button class="wp-pol btn-t ${policy === 'write-back' ? 'on' : ''}" data-p="write-back">Write-back</button>`;
    h += '<span style="margin-left:auto;font-size:var(--fs-xs);color:var(--muted)">Memory writes: <strong>' + memWrites + '</strong></span>';
    h += '</div>';

    // Input row
    h += '<div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">';
    h += '<label style="font-size:var(--fs-xs);display:flex;align-items:center;gap:4px">Addr <select id="wpAddr" class="w-input">';
    for (let i = 0; i < MEM_SIZE; i++) h += `<option value="${i}">${i}</option>`;
    h += '</select></label>';
    h += '<label style="font-size:var(--fs-xs);display:flex;align-items:center;gap:4px">Value <input id="wpVal" type="number" min="0" max="99" value="1" class="w-input" style="width:56px"></label>';
    h += '<button class="btn-t" id="wpWrite">Write</button>';
    h += '<button class="btn-t" id="wpReset" style="margin-left:auto">Reset</button>';
    h += '</div>';

    // Cache + Memory side by side (stacks on narrow phones)
    h += '<div class="wp-tables">';

    // Cache
    h += '<div class="wp-table-wrap"><div style="font-weight:600;margin-bottom:4px;font-family:inherit;font-size:var(--fs-xs)">Cache <span style="color:var(--muted)">(4 lines, direct-mapped)</span></div>';
    h += '<table style="width:100%;border-collapse:collapse">';
    h += '<tr style="font-size:var(--fs-2xs);color:var(--muted)"><th style="text-align:left;padding:2px 6px">Set</th><th style="text-align:left;padding:2px 6px">Addr</th><th style="text-align:left;padding:2px 6px">Val</th>';
    if (policy === 'write-back') h += '<th style="text-align:left;padding:2px 6px">Dirty</th>';
    h += '</tr>';
    for (let i = 0; i < CACHE_LINES; i++) {
      const line = cache[i];
      const bg = line ? (line.dirty ? 'var(--d6-wash)' : 'var(--success-wash)') : 'transparent';
      h += `<tr style="background:${bg};border-bottom:1px solid var(--border-soft)">`;
      h += `<td style="padding:3px 6px;color:var(--muted)">${i}</td>`;
      if (line) {
        h += `<td style="padding:3px 6px">${line.addr}</td>`;
        h += `<td style="padding:3px 6px;font-weight:600">${line.val}</td>`;
        if (policy === 'write-back') h += `<td style="padding:3px 6px">${line.dirty ? '<span style="color:var(--mant)">1</span>' : '0'}</td>`;
      } else {
        h += '<td style="padding:3px 6px;color:var(--muted)">\u2014</td><td style="padding:3px 6px;color:var(--muted)">\u2014</td>';
        if (policy === 'write-back') h += '<td style="padding:3px 6px;color:var(--muted)">\u2014</td>';
      }
      h += '</tr>';
    }
    h += '</table></div>';

    // Memory
    h += '<div class="wp-table-wrap"><div style="font-weight:600;margin-bottom:4px;font-family:inherit;font-size:var(--fs-xs)">Main Memory</div>';
    h += '<table style="width:100%;border-collapse:collapse">';
    h += '<tr style="font-size:var(--fs-2xs);color:var(--muted)"><th style="text-align:left;padding:2px 6px">Addr</th><th style="text-align:left;padding:2px 6px">Val</th></tr>';
    for (let i = 0; i < MEM_SIZE; i++) {
      // Highlight if cache has a different (dirty) value for this addr
      const set = mapSet(i);
      const line = cache[set];
      const stale = line && line.addr === i && line.dirty && line.val !== mem[i].val;
      const bg = stale ? 'var(--error-wash)' : 'transparent';
      h += `<tr style="background:${bg};border-bottom:1px solid var(--border-soft)">`;
      h += `<td style="padding:3px 6px;color:var(--muted)">${i}</td>`;
      h += `<td style="padding:3px 6px">${mem[i].val}${stale ? ' <span style="color:var(--error);font-size:var(--fs-2xs)">(stale)</span>' : ''}</td>`;
      h += '</tr>';
    }
    h += '</table></div>';

    h += '</div>';

    // Log
    if (log.length > 0) {
      h += '<div style="margin-top:10px;font-size:var(--fs-xs);line-height:1.8;max-height:120px;overflow-y:auto;padding:8px 10px;background:var(--well);border-radius:8px">';
      const recent = log.slice(-6);
      for (let i = recent.length - 1; i >= 0; i--) h += recent[i] + '<br>';
      h += '</div>';
    }

    container.innerHTML = h;

    // Bind events
    container.querySelectorAll('.wp-pol').forEach(btn => {
      btn.addEventListener('click', () => {
        policy = btn.dataset.p;
        // Reset on policy switch to avoid stale dirty state confusion
        reset();
      });
    });
    container.querySelector('#wpWrite').addEventListener('click', () => {
      const addr = parseInt(container.querySelector('#wpAddr').value);
      const val = parseInt(container.querySelector('#wpVal').value) || 0;
      doWrite(addr, val);
    });
    container.querySelector('#wpReset').addEventListener('click', reset);
  }

  reset();
}

function kmapWidget(container) {
  let vars = 2;
  let cells = new Array(4).fill(0); // 0, 1, or 'x'

  function grayOrder(n) {
    if (n === 1) return [0, 1];
    if (n === 2) return [0, 1, 3, 2]; // 00,01,11,10
    return [0, 1, 3, 2];
  }

  function varLabel(idx) { return String.fromCharCode(65 + idx); }

  function cellsForVars(n) { return 1 << n; }

  function reset() {
    cells = new Array(cellsForVars(vars)).fill(0);
    render();
  }

  function getGroups() {
    // Simple grouping for 2-var K-map (4 cells arranged as 2x2)
    // For 3-var: 2x4, For 2-var: 2x2
    // We'll find prime implicants using Quine-McCluskey-like approach for small maps
    const n = cellsForVars(vars);
    const minterms = [];
    const dontcares = [];
    for (let i = 0; i < n; i++) {
      if (cells[i] === 1) minterms.push(i);
      else if (cells[i] === 'x') dontcares.push(i);
    }
    if (minterms.length === 0) return { groups: [], expr: '0' };

    const all = [...minterms, ...dontcares];
    // Find all valid rectangular groups (power-of-2 sized)
    const groups = [];

    function canGroup(indices) {
      // All indices must be 1 or x
      return indices.every(i => cells[i] === 1 || cells[i] === 'x');
    }

    function diffBits(a, b) {
      let d = a ^ b;
      let count = 0;
      while (d) { count += d & 1; d >>= 1; }
      return count;
    }

    // Generate all possible groups: a group is defined by a mask (which bits are fixed)
    // and a value for the fixed bits
    const possibleGroups = [];
    for (let mask = 0; mask < n; mask++) {
      // mask bits = don't care positions within the group
      // Check mask is valid: must have bits only in variable positions
      const fixed = (~mask) & (n - 1);
      const groupSize = 1 << popcount(mask);
      if (groupSize < 1) continue;

      // For each assignment of the fixed bits
      for (let val = 0; val < n; val++) {
        if ((val & mask) !== 0) continue; // fixed bits only
        // Generate all members
        const members = [];
        for (let sub = 0; ; sub = (sub - mask) & mask) {
          members.push(val | sub);
          if (sub === mask) break;
        }
        if (members.length >= 2 && canGroup(members) && members.some(i => cells[i] === 1)) {
          possibleGroups.push({ members: members.sort((a,b) => a-b), mask, val, size: members.length });
        }
      }
    }

    function popcount(x) { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; }

    // Sort by size descending (prefer larger groups)
    possibleGroups.sort((a, b) => b.size - a.size);

    // Greedy cover: pick largest groups that cover uncovered minterms
    const covered = new Set();
    const selected = [];
    for (const g of possibleGroups) {
      const coversNew = g.members.some(m => minterms.includes(m) && !covered.has(m));
      if (coversNew) {
        selected.push(g);
        for (const m of g.members) {
          if (minterms.includes(m)) covered.add(m);
        }
      }
      if (covered.size === minterms.length) break;
    }

    // Also cover any remaining as single cells
    for (const m of minterms) {
      if (!covered.has(m)) {
        selected.push({ members: [m], mask: 0, val: m, size: 1 });
        covered.add(m);
      }
    }

    // Build expression from groups
    const terms = selected.map(g => {
      const term = [];
      for (let i = vars - 1; i >= 0; i--) {
        const bit = 1 << i;
        if (g.mask & bit) continue; // this variable is eliminated
        term.push(g.val & bit ? varLabel(vars - 1 - i) : varLabel(vars - 1 - i) + "'");
      }
      return term.length === 0 ? '1' : term.join('');
    });
    const expr = terms.join(' + ') || '0';

    return { groups: selected, expr };
  }

  function render() {
    let h = '<div class="widget-label">Try it: K-map simplification</div>';

    // Variable count selector
    h += '<div style="display:flex;gap:6px;margin-bottom:10px;align-items:center;flex-wrap:wrap">';
    h += '<span style="font-size:var(--fs-xs);color:var(--muted)">Variables:</span>';
    for (const v of [2, 3]) {
      h += `<button class="btn-t km-vars ${vars === v ? 'on' : ''}" data-v="${v}">${v}</button>`;
    }
    h += '<button class="btn-t" id="kmReset" style="margin-left:auto">Reset</button>';
    h += '</div>';

    const n = cellsForVars(vars);
    const { groups, expr } = getGroups();
    const groupColors = ['var(--d1-wash)', 'var(--d5-wash)', 'var(--d4-wash)', 'var(--d2-wash)'];

    // Build color map for cells
    const cellColors = new Array(n).fill(null).map(() => []);
    groups.forEach((g, gi) => {
      g.members.forEach(m => cellColors[m].push(groupColors[gi % groupColors.length]));
    });

    if (vars === 2) {
      // 2x2 grid: rows = A (0,1), cols = B (0,1)
      h += '<div class="widget-scroll"><table style="border-collapse:collapse;margin:0 auto;font-family:var(--font-mono);font-size:var(--fs-md)">';
      h += `<tr><td style="padding:4px 10px;font-size:var(--fs-2xs);color:var(--muted)"></td><td style="padding:4px 10px;font-size:var(--fs-2xs);color:var(--muted);text-align:center">${varLabel(1)}=0</td><td style="padding:4px 10px;font-size:var(--fs-2xs);color:var(--muted);text-align:center">${varLabel(1)}=1</td></tr>`;
      for (let a = 0; a < 2; a++) {
        h += `<tr><td style="padding:4px 10px;font-size:var(--fs-2xs);color:var(--muted)">${varLabel(0)}=${a}</td>`;
        for (let b = 0; b < 2; b++) {
          const idx = a * 2 + b;
          const val = cells[idx];
          const bg = cellColors[idx].length > 0 ? cellColors[idx][0] : 'transparent';
          const display = val === 'x' ? 'X' : val;
          h += `<td class="km-cell" data-i="${idx}" style="width:48px;height:48px;text-align:center;border:1px solid var(--border);cursor:pointer;font-weight:600;background:${bg};user-select:none">${display}</td>`;
        }
        h += '</tr>';
      }
      h += '</table></div>';
    } else {
      // 3-var: 2 rows (A), 4 cols (BC in Gray code: 00,01,11,10)
      const colOrder = [0, 1, 3, 2];
      const colLabels = ['00', '01', '11', '10'];
      h += '<div class="widget-scroll"><table style="border-collapse:collapse;margin:0 auto;font-family:var(--font-mono);font-size:var(--fs-md)">';
      h += `<tr><td style="padding:4px 8px;font-size:var(--fs-2xs);color:var(--muted)">${varLabel(0)}\\${varLabel(1)}${varLabel(2)}</td>`;
      colLabels.forEach(l => { h += `<td style="padding:4px 10px;font-size:var(--fs-2xs);color:var(--muted);text-align:center">${l}</td>`; });
      h += '</tr>';
      for (let a = 0; a < 2; a++) {
        h += `<tr><td style="padding:4px 10px;font-size:var(--fs-2xs);color:var(--muted)">${a}</td>`;
        for (let ci = 0; ci < 4; ci++) {
          const idx = a * 4 + colOrder[ci];
          const val = cells[idx];
          const bg = cellColors[idx].length > 0 ? cellColors[idx][0] : 'transparent';
          const display = val === 'x' ? 'X' : val;
          h += `<td class="km-cell" data-i="${idx}" style="width:48px;height:48px;text-align:center;border:1px solid var(--border);cursor:pointer;font-weight:600;background:${bg};user-select:none">${display}</td>`;
        }
        h += '</tr>';
      }
      h += '</table></div>';
    }

    h += '<div style="margin-top:10px;font-size:var(--fs-xs);color:var(--muted);text-align:center">Click a cell to cycle it through 0, 1 and X</div>';

    // Result
    h += `<div style="margin-top:10px;font-size:var(--fs-md);font-family:var(--font-mono);text-align:center;padding:8px;border-radius:6px;background:var(--well)"><strong>SOP:</strong> ${expr}</div>`;

    container.innerHTML = h;

    // Bind events
    container.querySelectorAll('.km-cell').forEach(cell => {
      cell.addEventListener('click', () => {
        const i = parseInt(cell.dataset.i);
        if (cells[i] === 0) cells[i] = 1;
        else if (cells[i] === 1) cells[i] = 'x';
        else cells[i] = 0;
        render();
      });
    });
    container.querySelectorAll('.km-vars').forEach(btn => {
      btn.addEventListener('click', () => {
        vars = parseInt(btn.dataset.v);
        cells = new Array(cellsForVars(vars)).fill(0);
        render();
      });
    });
    container.querySelector('#kmReset').addEventListener('click', reset);
  }

  render();
}

function flipFlopWidget(container) {
  let clk = 0;
  let d = 0;
  let q = 0;
  let history = []; // {clk, d, q}
  const MAX_HISTORY = 12;

  function clockTick() {
    clk = 1;
    q = d; // D flip-flop: Q takes D on rising edge
    history.push({ clk: 1, d, q });
    if (history.length > MAX_HISTORY) history.shift();
    render();
  }

  function toggleD() {
    d = d ? 0 : 1;
    history.push({ clk: 0, d, q });
    if (history.length > MAX_HISTORY) history.shift();
    render();
  }

  function reset() {
    clk = 0; d = 0; q = 0;
    history = [{ clk: 0, d: 0, q: 0 }];
    render();
  }

  function render() {
    let h = '<div class="widget-label">Try it: D flip-flop</div>';

    // Current state
    h += '<div style="display:flex;gap:16px;align-items:center;margin-bottom:12px;flex-wrap:wrap">';
    h += `<button class="btn-t" id="ffToggleD">D = ${d} (click to toggle)</button>`;
    h += `<button class="btn-t on" id="ffClk">\u2191 Rising Edge</button>`;
    h += `<span style="font-family:var(--font-mono);font-size:var(--fs-md);font-weight:600">Q = ${q}</span>`;
    h += '<button class="btn-t" id="ffReset" style="margin-left:auto">Reset</button>';
    h += '</div>';

    // Timing diagram
    if (history.length > 1) {
      const stepW = 30;
      const H = 100;
      const rowH = 24;
      const topPad = 4;
      const svgWidth = 32 + history.length * stepW + 8;

      h += `<div class="widget-scroll widget-diagram">`;
      h += `<svg width="${svgWidth}" height="${H}" style="display:block;font-family:var(--font-mono);font-size:11px">`;

      const labels = ['CLK', 'D', 'Q'];
      const keys = ['clk', 'd', 'q'];
      const colors = ['var(--muted)', 'var(--d1)', 'var(--mant)'];

      labels.forEach((label, ri) => {
        const y = topPad + ri * (rowH + 6);
        h += `<text x="0" y="${y + rowH / 2 + 4}" fill="${colors[ri]}" font-size="11">${label}</text>`;

        for (let i = 0; i < history.length; i++) {
          const x = 32 + i * stepW;
          const val = history[i][keys[ri]];
          const highY = y + 2;
          const lowY = y + rowH - 2;
          const curY = val ? highY : lowY;

          // Draw level
          h += `<line x1="${x}" y1="${curY}" x2="${x + stepW}" y2="${curY}" stroke="${colors[ri]}" stroke-width="2"/>`;

          // Draw transition from previous
          if (i > 0) {
            const prevVal = history[i - 1][keys[ri]];
            const prevY = prevVal ? highY : lowY;
            if (prevY !== curY) {
              h += `<line x1="${x}" y1="${prevY}" x2="${x}" y2="${curY}" stroke="${colors[ri]}" stroke-width="2"/>`;
            }
          }

          // Rising edge indicator for CLK
          if (ri === 0 && history[i].clk === 1 && (i === 0 || history[i - 1].clk === 0)) {
            h += `<line x1="${x}" y1="${y - 1}" x2="${x}" y2="${y + rowH + 1}" stroke="var(--error)" stroke-width="1" stroke-dasharray="3,2" opacity="0.5"/>`;
          }
        }
      });

      h += '</svg>';
      h += '</div>';
    }

    h += '<div style="font-size:var(--fs-2xs);color:var(--muted);margin-top:6px">Toggle D freely, then click Rising Edge. Q only updates at the clock edge.</div>';

    container.innerHTML = h;

    container.querySelector('#ffToggleD').addEventListener('click', toggleD);
    container.querySelector('#ffClk').addEventListener('click', clockTick);
    container.querySelector('#ffReset').addEventListener('click', reset);
  }

  history = [{ clk: 0, d: 0, q: 0 }];
  render();
}

function fsmWidget(container) {
  // Sequence detector: detects "101" pattern (overlapping)
  // States: S0 (idle), S1 (seen 1), S10 (seen 10), S101 (detected!)
  const states = ['S0', 'S1', 'S10'];
  const stateLabels = {
    S0: 'Idle',
    S1: 'Seen "1"',
    S10: 'Seen "10"',
  };
  // Transition table: state -> { 0: nextState, 1: nextState }
  const transitions = {
    S0:  { 0: 'S0',  1: 'S1' },
    S1:  { 0: 'S10', 1: 'S1' },
    S10: { 0: 'S0',  1: 'S1' }, // S10 + 1 = detected "101", then back to S1 (overlap)
  };
  // Output: 1 when in S10 and input is 1 (Mealy)
  function getOutput(state, input) {
    return state === 'S10' && input === 1 ? 1 : 0;
  }

  let currentState = 'S0';
  let inputHistory = [];
  let stateHistory = ['S0'];
  let outputHistory = [];

  function feedInput(bit) {
    const out = getOutput(currentState, bit);
    currentState = transitions[currentState][bit];
    inputHistory.push(bit);
    stateHistory.push(currentState);
    outputHistory.push(out);
    render();
  }

  function reset() {
    currentState = 'S0';
    inputHistory = [];
    stateHistory = ['S0'];
    outputHistory = [];
    render();
  }

  function render() {
    let h = '<div class="widget-label">Try it: Sequence detector FSM (detects "101")</div>';

    // State diagram — wide horizontal layout with hardcoded positions
    // All label positions are manually placed to guarantee no overlaps
    const R = 28;
    const svgW = 420;
    const svgH = 220;

    // States in a row with generous spacing, vertically centered
    const cy = 100;
    const S0 = { x: 70, y: cy };
    const S1 = { x: 210, y: cy };
    const S10 = { x: 350, y: cy };

    h += `<div class="widget-scroll widget-diagram"><svg width="${svgW}" height="${svgH}" style="display:block;font-family:inherit">`;
    h += '<defs><marker id="fsmArrow" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="var(--muted)"/></marker></defs>';

    // ── S0 self-loop (input 0) — loops above-left ──
    h += `<path d="M${S0.x - 12},${S0.y - R} C${S0.x - 36},${S0.y - R - 40} ${S0.x + 14},${S0.y - R - 40} ${S0.x + 10},${S0.y - R}" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#fsmArrow)"/>`;
    h += `<text x="${S0.x}" y="${S0.y - R - 34}" text-anchor="middle" font-size="11" fill="var(--muted)">0</text>`;

    // ── S0 → S1 (input 1) — straight line, label above ──
    h += `<line x1="${S0.x + R}" y1="${S0.y}" x2="${S1.x - R}" y2="${S1.y}" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#fsmArrow)"/>`;
    h += `<text x="${(S0.x + S1.x) / 2}" y="${S0.y - 12}" text-anchor="middle" font-size="11" fill="var(--muted)">1</text>`;

    // ── S1 self-loop (input 1) — loops above-right ──
    h += `<path d="M${S1.x - 10},${S1.y - R} C${S1.x - 14},${S1.y - R - 40} ${S1.x + 36},${S1.y - R - 40} ${S1.x + 12},${S1.y - R}" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#fsmArrow)"/>`;
    h += `<text x="${S1.x + 2}" y="${S1.y - R - 34}" text-anchor="middle" font-size="11" fill="var(--muted)">1</text>`;

    // ── S1 → S10 (input 0) — straight line, label above ──
    h += `<line x1="${S1.x + R}" y1="${S1.y}" x2="${S10.x - R}" y2="${S10.y}" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#fsmArrow)"/>`;
    h += `<text x="${(S1.x + S10.x) / 2}" y="${S1.y - 12}" text-anchor="middle" font-size="11" fill="var(--muted)">0</text>`;

    // ── S10 → S1 (input 1, detect!) — curved above ──
    h += `<path d="M${S10.x - R + 4},${S10.y - 10} Q${(S1.x + S10.x) / 2},${S10.y - 70} ${S1.x + R - 4},${S1.y - 10}" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#fsmArrow)"/>`;
    h += `<text x="${(S1.x + S10.x) / 2}" y="${S10.y - 56}" text-anchor="middle" font-size="11" fill="var(--success)" font-weight="600">1 / detect</text>`;

    // ── S10 → S0 (input 0) — curved well below to clear state labels ──
    h += `<path d="M${S10.x - R + 4},${S10.y + 14} Q${(S0.x + S10.x) / 2},${S10.y + 90} ${S0.x + R - 4},${S0.y + 14}" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#fsmArrow)"/>`;
    h += `<text x="${(S0.x + S10.x) / 2}" y="${S10.y + 76}" text-anchor="middle" font-size="11" fill="var(--muted)">0</text>`;

    // ── Draw states (circles on top of arrows) ──
    [[S0, 'S0'], [S1, 'S1'], [S10, 'S10']].forEach(([p, s]) => {
      const isActive = currentState === s;
      const fill = isActive ? 'var(--d1-wash)' : 'var(--surface)';
      const stroke = isActive ? 'var(--d1)' : 'var(--muted)';
      const strokeW = isActive ? 2.5 : 1.5;
      h += `<circle cx="${p.x}" cy="${p.y}" r="${R}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
      h += `<text x="${p.x}" y="${p.y + 1}" text-anchor="middle" dominant-baseline="middle" font-size="12" font-weight="${isActive ? 700 : 400}" fill="${isActive ? 'var(--d1)' : 'var(--muted)'}">${s}</text>`;
      h += `<text x="${p.x}" y="${p.y + R + 16}" text-anchor="middle" font-size="10" fill="var(--muted)">${stateLabels[s]}</text>`;
    });

    h += '</svg></div>';

    // Input buttons
    h += '<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap">';
    h += '<span style="font-size:var(--fs-xs);color:var(--muted)">Feed input:</span>';
    h += '<button class="btn-t" id="fsmIn0" style="font-family:var(--font-mono);font-weight:600">0</button>';
    h += '<button class="btn-t" id="fsmIn1" style="font-family:var(--font-mono);font-weight:600">1</button>';
    h += '<button class="btn-t" id="fsmReset" style="margin-left:auto">Reset</button>';
    h += '</div>';

    // History
    if (inputHistory.length > 0) {
      h += '<div style="font-size:var(--fs-sm);font-family:var(--font-mono);line-height:1.8">';
      h += '<div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center">';
      h += '<span style="color:var(--muted);font-size:var(--fs-2xs);min-width:50px">Input:</span>';
      inputHistory.forEach((b, i) => {
        const detected = outputHistory[i] === 1;
        h += `<span style="display:inline-block;width:22px;text-align:center;${detected ? 'color:var(--success);font-weight:700' : ''}">${b}</span>`;
      });
      h += '</div>';
      h += '<div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center">';
      h += '<span style="color:var(--muted);font-size:var(--fs-2xs);min-width:50px">Output:</span>';
      outputHistory.forEach(o => {
        h += `<span style="display:inline-block;width:22px;text-align:center;${o ? 'color:var(--success);font-weight:700' : 'color:var(--muted)'}">${o}</span>`;
      });
      h += '</div>';
      h += '</div>';

      const detections = outputHistory.filter(o => o === 1).length;
      if (detections > 0) {
        h += `<div style="margin-top:6px;font-size:var(--fs-xs);color:var(--success);font-weight:600">"101" detected ${detections} time${detections > 1 ? 's' : ''}</div>`;
      }
    }

    container.innerHTML = h;

    container.querySelector('#fsmIn0').addEventListener('click', () => feedInput(0));
    container.querySelector('#fsmIn1').addEventListener('click', () => feedInput(1));
    container.querySelector('#fsmReset').addEventListener('click', reset);
  }

  render();
}

function pipelineHazardWidget(container) {
  // 5-stage pipeline: IF, ID, EX, MEM, WB
  const STAGES = ['IF', 'ID', 'EX', 'MEM', 'WB'];
  const presets = [
    {
      name: 'No hazard',
      instructions: [
        { text: 'ADD R1, R2, R3', writes: 'R1', reads: ['R2', 'R3'] },
        { text: 'SUB R4, R5, R6', writes: 'R4', reads: ['R5', 'R6'] },
        { text: 'AND R7, R8, R9', writes: 'R7', reads: ['R8', 'R9'] },
      ],
    },
    {
      name: 'RAW hazard',
      instructions: [
        { text: 'ADD R1, R2, R3', writes: 'R1', reads: ['R2', 'R3'] },
        { text: 'SUB R4, R1, R5', writes: 'R4', reads: ['R1', 'R5'] },
        { text: 'AND R7, R8, R9', writes: 'R7', reads: ['R8', 'R9'] },
      ],
    },
    {
      name: 'Load-use',
      instructions: [
        { text: 'LW  R1, 0(R2)', writes: 'R1', reads: ['R2'], isLoad: true },
        { text: 'ADD R3, R1, R4', writes: 'R3', reads: ['R1', 'R4'] },
        { text: 'SUB R5, R6, R7', writes: 'R5', reads: ['R6', 'R7'] },
      ],
    },
  ];

  let forwarding = true;
  let presetIdx = 1;

  function simulate() {
    const insts = presets[presetIdx].instructions;
    const cycles = [];
    const totalCycles = insts.length + STAGES.length + 2; // extra room for stalls
    const schedule = []; // For each instruction: array of {stage, cycle}
    const stalls = [];   // cycle indices where stalls occur
    const forwards = []; // {fromInst, toInst, fromStage, cycle}

    // Simple pipeline simulation
    let nextStart = 0;
    for (let i = 0; i < insts.length; i++) {
      let startCycle = nextStart;
      let stallCycles = 0;

      // Check for data hazards with previous instructions
      if (i > 0 && forwarding) {
        for (let prev = 0; prev < i; prev++) {
          const prevInst = insts[prev];
          const curInst = insts[i];
          if (curInst.reads.includes(prevInst.writes)) {
            const prevStart = schedule[prev][0].cycle;
            // With forwarding, result available after EX (cycle prevStart+2) or MEM for loads (prevStart+3)
            const availCycle = prevInst.isLoad ? prevStart + 3 : prevStart + 2;
            // Current inst needs it at EX (startCycle + 2)
            const needCycle = startCycle + 2;
            if (needCycle <= availCycle) {
              const needed = availCycle - needCycle + (prevInst.isLoad ? 0 : 0);
              if (prevInst.isLoad && needCycle <= availCycle) {
                stallCycles = Math.max(stallCycles, availCycle - needCycle);
              }
              if (!prevInst.isLoad) {
                // Can forward from EX output
                forwards.push({ fromInst: prev, toInst: i, label: 'FWD', cycle: availCycle });
              }
            }
          }
        }
      } else if (i > 0 && !forwarding) {
        for (let prev = 0; prev < i; prev++) {
          const prevInst = insts[prev];
          const curInst = insts[i];
          if (curInst.reads.includes(prevInst.writes)) {
            const prevStart = schedule[prev][0].cycle;
            // Without forwarding, result available after WB (prevStart + 4)
            const availCycle = prevStart + 4;
            const needCycle = startCycle + 1; // Need at ID
            if (needCycle < availCycle) {
              stallCycles = Math.max(stallCycles, availCycle - needCycle);
            }
          }
        }
      }

      startCycle += stallCycles;
      for (let s = 0; s < stallCycles; s++) stalls.push(nextStart + s);

      const stages = STAGES.map((stage, si) => ({ stage, cycle: startCycle + si }));
      schedule.push(stages);
      nextStart = startCycle + 1;
    }

    return { schedule, stalls, forwards, insts };
  }

  function render() {
    const { schedule, stalls, forwards, insts } = simulate();
    const totalCycles = schedule.length > 0 ? schedule[schedule.length - 1][STAGES.length - 1].cycle + 1 : 5;

    let h = '<div class="widget-label">Try it: Pipeline hazards</div>';

    // Controls
    h += '<div style="display:flex;gap:6px;margin-bottom:10px;align-items:center;flex-wrap:wrap">';
    presets.forEach((p, i) => {
      h += `<button class="btn-t ph-preset ${presetIdx === i ? 'on' : ''}" data-i="${i}">${p.name}</button>`;
    });
    h += `<label style="margin-left:auto;font-size:var(--fs-xs);display:flex;align-items:center;gap:4px;cursor:pointer"><input type="checkbox" id="phFwd" ${forwarding ? 'checked' : ''}> Forwarding</label>`;
    h += '</div>';

    // Pipeline diagram
    const cellW = 44;
    const cellH = 28;
    const labelW = 140;
    const svgW = labelW + totalCycles * cellW + 10;
    const svgH = insts.length * (cellH + 4) + 30;

    h += `<div class="widget-scroll widget-diagram"><svg width="${svgW}" height="${svgH}" style="display:block;font-family:var(--font-mono);font-size:11px">`;

    // Cycle headers
    for (let c = 0; c < totalCycles; c++) {
      h += `<text x="${labelW + c * cellW + cellW / 2}" y="12" text-anchor="middle" fill="var(--muted)" font-size="10">C${c + 1}</text>`;
    }

    const stageColors = {
      IF: 'var(--d1-wash)', ID: 'var(--d5-wash)',
      EX: 'color-mix(in oklab, var(--error) 18%, transparent)', MEM: 'color-mix(in oklab, var(--warn) 18%, transparent)',
      WB: 'var(--d2-wash)',
    };

    schedule.forEach((stages, i) => {
      const y = 20 + i * (cellH + 4);
      // Instruction label
      h += `<text x="2" y="${y + cellH / 2 + 4}" fill="var(--ink-2)" font-size="11">${insts[i].text}</text>`;

      // Stall bubbles
      if (i > 0) {
        const prevEnd = schedule[i - 1][0].cycle;
        const curStart = stages[0].cycle;
        for (let c = prevEnd + 1; c < curStart; c++) {
          const x = labelW + c * cellW;
          h += `<rect x="${x + 1}" y="${y}" width="${cellW - 2}" height="${cellH}" rx="4" fill="var(--error-wash)" stroke="var(--error)" stroke-width="1"/>`;
          h += `<text x="${x + cellW / 2}" y="${y + cellH / 2 + 4}" text-anchor="middle" fill="var(--error)" font-size="10">stall</text>`;
        }
      }

      stages.forEach(({ stage, cycle }) => {
        const x = labelW + cycle * cellW;
        const isHazardStage = forwards.some(f => f.toInst === i && stage === 'EX');
        const strokeColor = isHazardStage ? 'var(--success)' : 'transparent';
        h += `<rect x="${x + 1}" y="${y}" width="${cellW - 2}" height="${cellH}" rx="4" fill="${stageColors[stage]}" stroke="${strokeColor}" stroke-width="${isHazardStage ? 2 : 0}"/>`;
        h += `<text x="${x + cellW / 2}" y="${y + cellH / 2 + 4}" text-anchor="middle" fill="var(--ink-2)" font-size="11" font-weight="600">${stage}</text>`;
      });
    });

    // Forward arrows
    forwards.forEach(f => {
      const fromY = 20 + f.fromInst * (cellH + 4) + cellH;
      const toY = 20 + f.toInst * (cellH + 4);
      const x = labelW + f.cycle * cellW + cellW / 2;
      h += `<line x1="${x}" y1="${fromY}" x2="${x}" y2="${toY}" stroke="var(--success)" stroke-width="2" marker-end="url(#phArrow)"/>`;
      h += `<text x="${x + 6}" y="${(fromY + toY) / 2 + 3}" fill="var(--success)" font-size="9">FWD</text>`;
    });

    h += '<defs><marker id="phArrow" markerWidth="6" markerHeight="5" refX="6" refY="2.5" orient="auto"><path d="M0,0 L6,2.5 L0,5 Z" fill="var(--success)"/></marker></defs>';

    h += '</svg></div>';

    // Summary
    const totalClocks = schedule[schedule.length - 1][STAGES.length - 1].cycle + 1;
    const idealClocks = insts.length + STAGES.length - 1;
    const stallCount = totalClocks - idealClocks;
    h += '<div style="font-size:var(--fs-xs);color:var(--muted);margin-top:6px">';
    h += `Total: ${totalClocks} cycles (ideal: ${idealClocks}${stallCount > 0 ? `, <span style="color:var(--error)">${stallCount} stall${stallCount > 1 ? 's' : ''}</span>` : ', no stalls'})`;
    if (forwards.length > 0) h += `: <span style="color:var(--success)">${forwards.length} forward${forwards.length > 1 ? 's' : ''}</span>`;
    h += '</div>';

    container.innerHTML = h;

    container.querySelectorAll('.ph-preset').forEach(btn => {
      btn.addEventListener('click', () => { presetIdx = parseInt(btn.dataset.i); render(); });
    });
    container.querySelector('#phFwd').addEventListener('change', (e) => { forwarding = e.target.checked; render(); });
  }

  render();
}

function endiannessWidget(container) {
  let hexVal = '44332211';
  let bits = 32;

  function getBytes() {
    const val = parseInt(hexVal, 16) || 0;
    const numBytes = bits / 8;
    const bytes = [];
    for (let i = numBytes - 1; i >= 0; i--) {
      bytes.push((val >>> (i * 8)) & 0xFF);
    }
    return bytes;
  }

  function renderBytes() {
    const bytes = getBytes();
    const beContainer = container.querySelector('#enBE');
    const leContainer = container.querySelector('#enLE');
    if (!beContainer || !leContainer) return;

    let beH = '';
    bytes.forEach((b, i) => {
      const isMSB = i === 0;
      const isLSB = i === bytes.length - 1;
      const bg = isMSB ? 'var(--d1-wash)' : isLSB ? 'var(--d6-wash)' : 'var(--well)';
      beH += `<div style="text-align:center;flex:1;border-radius:6px;padding:6px 4px;background:${bg};font-family:var(--font-mono)">`;
      beH += `<div style="font-size:var(--fs-2xs);color:var(--muted)">0x${i.toString(16).padStart(2, '0')}</div>`;
      beH += `<div style="font-size:var(--fs-md);font-weight:600">0x${b.toString(16).toUpperCase().padStart(2, '0')}</div>`;
      beH += '</div>';
    });
    beContainer.innerHTML = beH;

    let leH = '';
    const leBytes = [...bytes].reverse();
    leBytes.forEach((b, i) => {
      const isMSB = b === bytes[0];
      const isLSB = b === bytes[bytes.length - 1];
      const bg = isLSB ? 'var(--d6-wash)' : isMSB ? 'var(--d1-wash)' : 'var(--well)';
      leH += `<div style="text-align:center;flex:1;border-radius:6px;padding:6px 4px;background:${bg};font-family:var(--font-mono)">`;
      leH += `<div style="font-size:var(--fs-2xs);color:var(--muted)">0x${i.toString(16).padStart(2, '0')}</div>`;
      leH += `<div style="font-size:var(--fs-md);font-weight:600">0x${b.toString(16).toUpperCase().padStart(2, '0')}</div>`;
      leH += '</div>';
    });
    leContainer.innerHTML = leH;
  }

  function render() {
    let h = '<div class="widget-label">Try it: Endianness</div>';

    // Input
    h += '<div style="display:flex;gap:8px;align-items:center;margin-bottom:12px;flex-wrap:wrap">';
    h += '<span style="font-size:var(--fs-xs);color:var(--muted)">Width:</span>';
    for (const b of [16, 32]) {
      h += `<button class="btn-t en-bits ${bits === b ? 'on' : ''}" data-b="${b}">${b}-bit</button>`;
    }
    h += `<label style="font-size:12px;display:flex;align-items:center;gap:4px">0x<input id="enHex" type="text" value="${hexVal}" maxlength="${bits / 4}" class="w-input" style="width:${bits / 4 + 2}ch"></label>`;
    h += '</div>';

    // Big-endian
    h += '<div style="font-size:var(--fs-xs);font-weight:600;margin-bottom:4px">Big-endian <span style="font-weight:400;color:var(--muted)">(MSB first)</span></div>';
    h += '<div id="enBE" style="display:flex;gap:2px;margin-bottom:12px"></div>';

    // Little-endian
    h += '<div style="font-size:var(--fs-xs);font-weight:600;margin-bottom:4px">Little-endian <span style="font-weight:400;color:var(--muted)">(LSB first)</span></div>';
    h += '<div id="enLE" style="display:flex;gap:2px;margin-bottom:8px"></div>';

    h += '<div style="font-size:var(--fs-2xs);color:var(--muted)"><span style="color:var(--d1)">\u25a0</span> MSB &nbsp; <span style="color:var(--mant)">\u25a0</span> LSB &nbsp; Address increases left to right</div>';

    container.innerHTML = h;
    renderBytes();

    container.querySelector('#enHex').addEventListener('input', (e) => {
      hexVal = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, bits / 4);
      renderBytes();
    });
    container.querySelectorAll('.en-bits').forEach(btn => {
      btn.addEventListener('click', () => {
        bits = parseInt(btn.dataset.b);
        hexVal = hexVal.slice(0, bits / 4).padStart(bits / 4, '0');
        render();
      });
    });
  }

  render();
}

function replacementPolicyWidget(container) {
  const WAYS = 4;
  // Hot working set (0,2,4) re-accessed often + cold addresses (6,8,10) disrupt.
  // LRU keeps hot data; FIFO evicts it because it was loaded earliest.
  const ADDRESSES = [0, 2, 4, 6, 0, 2, 8, 0, 2, 4, 10, 0, 2, 4, 8, 0];
  let policy = 'lru';
  let step = 0;
  let randSeed = 0x5EED1234;

  function simulate(pol, maxStep) {
    const cache = []; // array of {addr, age, insertOrder}
    let hits = 0;
    let misses = 0;
    const log = [];
    let insertCounter = 0;
    let rngState = randSeed;
    function nextRand() {
      rngState = (rngState + 0x6D2B79F5) | 0;
      let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * WAYS);
    }

    for (let i = 0; i < maxStep; i++) {
      const addr = ADDRESSES[i];
      const hitIdx = cache.findIndex(c => c.addr === addr);

      if (hitIdx >= 0) {
        hits++;
        // Update LRU age
        if (pol === 'lru') {
          const hitAge = cache[hitIdx].age;
          cache.forEach(c => { if (c.age < hitAge) c.age++; });
          cache[hitIdx].age = 0;
        }
        log.push({ addr, hit: true, evicted: null });
      } else {
        misses++;
        let evicted = null;
        if (cache.length < WAYS) {
          cache.push({ addr, age: 0, insertOrder: insertCounter++ });
          // Age others for LRU
          cache.forEach((c, ci) => { if (ci < cache.length - 1) c.age++; });
        } else {
          let victimIdx;
          if (pol === 'lru') {
            victimIdx = cache.reduce((max, c, ci) => c.age > cache[max].age ? ci : max, 0);
          } else if (pol === 'fifo') {
            victimIdx = cache.reduce((min, c, ci) => c.insertOrder < cache[min].insertOrder ? ci : min, 0);
          } else {
            victimIdx = nextRand();
          }
          evicted = cache[victimIdx].addr;
          cache.forEach(c => { if (pol === 'lru') c.age++; });
          cache[victimIdx] = { addr, age: 0, insertOrder: insertCounter++ };
        }
        log.push({ addr, hit: false, evicted });
      }
    }

    return { cache: [...cache], hits, misses, log };
  }

  function render() {
    const maxStep = Math.min(step, ADDRESSES.length);
    const result = simulate(policy, maxStep);

    let h = '<div class="widget-label">Try it: Replacement policies</div>';

    // Policy toggle
    h += '<div style="display:flex;gap:6px;margin-bottom:10px;align-items:center;flex-wrap:wrap">';
    for (const [key, label] of [['lru', 'LRU'], ['fifo', 'FIFO'], ['random', 'Random']]) {
      h += `<button class="btn-t rp-pol ${policy === key ? 'on' : ''}" data-p="${key}">${label}</button>`;
    }
    h += `<span style="margin-left:auto;font-size:var(--fs-xs);color:var(--muted)">Hits: <strong style="color:var(--success)">${result.hits}</strong> Misses: <strong style="color:var(--error)">${result.misses}</strong></span>`;
    h += '</div>';

    // Access sequence with current position
    h += '<div style="font-size:var(--fs-xs);color:var(--muted);margin-bottom:4px">Access sequence:</div>';
    h += '<div style="display:flex;gap:3px;margin-bottom:10px;flex-wrap:wrap">';
    ADDRESSES.forEach((addr, i) => {
      let bg = 'var(--well)';
      let color = 'var(--muted)';
      let fw = '400';
      if (i < maxStep) {
        bg = result.log[i].hit ? 'var(--success-wash)' : 'var(--error-wash)';
        color = result.log[i].hit ? 'var(--success)' : 'var(--error)';
        fw = '600';
      }
      if (i === maxStep) {
        bg = 'var(--d1-wash)';
        color = 'var(--d1)';
        fw = '700';
      }
      h += `<span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:4px;background:${bg};color:${color};font-weight:${fw};font-family:var(--font-mono);font-size:var(--fs-sm)">${addr}</span>`;
    });
    h += '</div>';

    // Cache state
    h += '<div style="font-size:var(--fs-xs);font-weight:600;margin-bottom:4px">Cache (' + WAYS + '-way set):</div>';
    h += '<div style="display:flex;gap:4px;margin-bottom:10px">';
    for (let i = 0; i < WAYS; i++) {
      const line = result.cache[i];
      const bg = line ? 'var(--well-2)' : 'var(--well)';
      h += `<div style="flex:1;text-align:center;padding:8px 4px;border-radius:6px;font-family:var(--font-mono);background:${bg}">`;
      h += line ? `<span style="font-weight:600">${line.addr}</span>` : '<span style="color:var(--muted)">\u2014</span>';
      h += '</div>';
    }
    h += '</div>';

    // Step controls
    h += '<div style="display:flex;gap:8px;align-items:center">';
    h += `<button class="btn-t" id="rpPrev" ${step <= 0 ? 'disabled' : ''}>Previous</button>`;
    h += `<button class="btn-t" id="rpNext" ${step >= ADDRESSES.length ? 'disabled' : ''}>Next</button>`;
    h += '<button class="btn-t" id="rpReset">Reset</button>';
    h += `<span style="font-size:var(--fs-xs);color:var(--muted);margin-left:auto">Step ${maxStep}/${ADDRESSES.length}</span>`;
    h += '</div>';

    // Log
    if (result.log.length > 0) {
      const last = result.log[result.log.length - 1];
      h += '<div style="margin-top:8px;font-size:var(--fs-xs);line-height:1.6;padding:8px 10px;background:var(--well);border-radius:8px">';
      if (last.hit) {
        h += `<span style="color:var(--success)">HIT</span>: Address ${last.addr} found in cache.`;
      } else {
        h += `<span style="color:var(--error)">MISS</span>: Address ${last.addr} loaded.`;
        if (last.evicted !== null) h += ` Evicted address ${last.evicted}.`;
      }
      h += '</div>';
    }

    container.innerHTML = h;

    container.querySelectorAll('.rp-pol').forEach(btn => {
      btn.addEventListener('click', () => { policy = btn.dataset.p; step = 0; render(); });
    });
    container.querySelector('#rpPrev').addEventListener('click', () => { if (step > 0) { step--; render(); } });
    container.querySelector('#rpNext').addEventListener('click', () => { if (step < ADDRESSES.length) { step++; render(); } });
    container.querySelector('#rpReset').addEventListener('click', () => { step = 0; render(); });
  }

  render();
}

/* ═══════════════════════ Rendering ═══════════════════════ */

const TYPE_LABELS = { tool: 'Tool topic', concept: 'Concept', breakdown: 'Breakdown' };
const TOOL_NAMES = { adders: 'Adders', bits: 'Bits', cache: 'Cache', circuitgen: 'CircuitGen', float: 'Float', fsm: 'State machines', kmap: 'K-Map', multipliers: 'Multipliers', orderbook: 'Order Book' };
// The tool tag (lists, article header) and the Open the tool button come from either field, so neither can be missing alone
TOPICS.forEach(t => {
  if (!t.tool && t.tryItLink) t.tool = t.tryItLink.split('/')[1];
  if (t.tool && !t.tryItLink) t.tryItLink = `/${t.tool}/`;
});

function topicById(id) { return TOPICS.find(t => t.id === id); }
function topicUrl(id) { return '/learn/' + id + '/'; }
function sortedCategories() { return Object.entries(CATEGORIES).sort((a, b) => a[1].order - b[1].order); }
function topicsIn(key) { return TOPICS.filter(t => t.category === key).sort((a, b) => a.order - b.order); }
function slug(s) { return String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

/* Phosphor (regular) paths for the few icons Learn draws itself */
const ICONS = (() => {
  const svg = d => `<svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
  return {
    out: svg('M200,64V168a8,8,0,0,1-16,0V83.31L69.66,197.66a8,8,0,0,1-11.32-11.32L172.69,72H88a8,8,0,0,1,0-16H192A8,8,0,0,1,200,64Z'),
    // Two pages; with reading mode off the left page lies folded over the right (closed), on it opens (see learn.css)
    book: '<svg class="book-ic" viewBox="0 0 256 256" aria-hidden="true"><g class="book-g" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="16"><path d="M128 80C152 64 192 64 224 72V200C192 192 152 192 128 208Z"/><path class="book-left" d="M128 80C104 64 64 64 32 72V200C64 192 104 192 128 208Z"/></g></svg>',
    share: svg('M176,160a39.89,39.89,0,0,0-28.62,12.09l-46.1-29.63a39.8,39.8,0,0,0,0-28.92l46.1-29.63a40,40,0,1,0-8.66-13.45l-46.1,29.63a40,40,0,1,0,0,55.82l46.1,29.63A40,40,0,1,0,176,160Zm0-128a24,24,0,1,1-24,24A24,24,0,0,1,176,32ZM64,152a24,24,0,1,1,24-24A24,24,0,0,1,64,152Zm112,72a24,24,0,1,1,24-24A24,24,0,0,1,176,224Z'),
    caret: svg('M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z'),
    up: svg('M205.66,117.66a8,8,0,0,1-11.32,0L136,59.31V216a8,8,0,0,1-16,0V59.31L61.66,117.66a8,8,0,0,1-11.32-11.32l72-72a8,8,0,0,1,11.32,0l72,72A8,8,0,0,1,205.66,117.66Z'),
    down: svg('M205.66,149.66l-72,72a8,8,0,0,1-11.32,0l-72-72a8,8,0,0,1,11.32-11.32L120,196.69V40a8,8,0,0,1,16,0V196.69l58.34-58.35a8,8,0,0,1,11.32,11.32Z'),
    x: svg('M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z'),
  };
})();

function topicTags(topic) {
  let h = `<span class="tag">${TYPE_LABELS[topic.type] || topic.type}</span>`;
  if (topic.tool && TOOL_NAMES[topic.tool]) h += `<a class="tag tag-link" href="/${topic.tool}/" aria-label="Open the ${TOOL_NAMES[topic.tool]} tool">${TOOL_NAMES[topic.tool]}${ICONS.out}</a>`;
  return h;
}

/* Landing: category rail + rows. The rail links jump to each group and
   highlights the group being read (scrollspy, see initSpy below). */
const LANDING_ROWS = 10;
function landingHTML() {
  const cats = sortedCategories();
  let html = '<div class="learn-landing">';
  html += '<nav class="learn-cats" aria-label="Categories"><ul>';
  for (const [key, cat] of cats) {
    if (!topicsIn(key).length) continue;
    html += `<li><a href="#cat-${key}">${cat.name} <span class="learn-count">${topicsIn(key).length}</span></a></li>`;
  }
  html += '</ul></nav>';
  html += '<div class="learn-groups">';
  for (const [key, cat] of cats) {
    const catTopics = topicsIn(key);
    if (!catTopics.length) continue;
    html += `<section class="learn-group" aria-labelledby="cat-${key}">`;
    html += `<h2 id="cat-${key}">${cat.name}</h2>`;
    if (cat.intro) html += `<p class="learn-intro">${cat.intro}</p>`;
    const row = (topic) => '<li class="learn-row">' +
      `<a class="learn-title" href="${topicUrl(topic.id)}">${topic.title}</a>` +
      `<p>${topic.shortDescription}</p>` +
      `<span class="learn-tags">${topicTags(topic)}</span>` +
      '</li>';
    html += '<ul class="learn-rows">' + catTopics.slice(0, LANDING_ROWS).map(row).join('') + '</ul>';
    // Past the first ten, the rest wait behind a button. They stay in the page for search engines,
    // and hidden="until-found" lets the browser's find open them.
    const extra = catTopics.slice(LANDING_ROWS);
    if (extra.length) {
      html += `<ul class="learn-rows learn-rows-more" id="more-${key}" hidden="until-found">` + extra.map(row).join('') + '</ul>';
      html += `<button class="learn-more" type="button" aria-expanded="false" aria-controls="more-${key}" data-count="${extra.length}">` +
        `<span>Show ${extra.length} more</span>${ICONS.caret}</button>`;
    }
    html += '</section>';
  }
  html += '</div></div>';
  return html;
}

/* Topic body markup shared by the static generator and mountTopic. */
/* Worked examples: one per topic, at the end of How it works, opening the tool with that case loaded */
const EXAMPLES = {
  'logic-gates': ['A·B + C′ drawn as gates', '/circuitgen/?expr=A*B%2BC%27'],
  'circuit-diagrams': ['(A + B)·C′ as a circuit', '/circuitgen/?expr=(A%2BB)*C%27'],
  'karnaugh-maps': ['Σm(0, 2, 5, 7, 8, 10, 13, 15), where the four corners form one group', '/kmap/?vars=A,B,C,D&m=0,2,5,7,8,10,13,15'],
  'twos-complement': ['−5 in 8 bits', '/bits/?a=-5&bits=8'],
  'full-adder': ['7 + 9 through four full adders', '/adders/?a=7&b=9&bits=4'],
  'partial-products': ['1011 × 1101 (11 × 13)', '/multipliers/?a=11&b=13&bits=4'],
  'shift-and-add': ['13 × 11, one shift and add per bit', '/multipliers/?a=13&b=11&bits=4'],
  'booth-algorithm': ['7 × 30, where 30 is 00011110: one run of 1s that Booth turns into a subtract and an add', '/multipliers/?a=7&b=30&bits=8'],
  'array-multiplier': ['9 × 6 in 4 bits', '/multipliers/?a=9&b=6&bits=4'],
  'wallace-tree': ['255 × 255, every partial-product row full', '/multipliers/?a=255&b=255&bits=8'],
  'rca': ['255 + 1, where the carry ripples through all 8 bits', '/adders/?a=255&b=1&bits=8'],
  'critical-path': ['255 + 1, the longest carry chain in 8 bits', '/adders/?a=255&b=1&bits=8'],
  'gate-delay': ['65535 + 1 in 16 bits', '/adders/?a=65535&b=1&bits=16'],
  'cla': ['65535 + 1, which ripples 16 bits but looks ahead in groups', '/adders/?a=65535&b=1&bits=16'],
  'carry-select': ['65535 + 1 in 16 bits', '/adders/?a=65535&b=1&bits=16'],
  'area-vs-speed': ['the same 16-bit sum across every adder', '/adders/?a=65535&b=1&bits=16'],
  'ieee754': ['−0.15625 in half precision', '/float/?v=-0.15625&w=16'],
  'cache-fundamentals': ['a sequential scan, where each miss brings in the next few bytes', '/cache/?preset=sequential'],
  'replacement-policies': ['a thrashing pattern, two addresses evicting each other', '/cache/?preset=thrashing'],
};

function renderTopicHTML(topic) {
  const c = topic.content || {};
  const cat = CATEGORIES[topic.category];
  const onPage = [];
  let html = '<article class="learn-article">';
  html += '<div class="page-head">';
  html += '<nav class="crumbs" aria-label="Breadcrumb"><a href="/learn/">Learn</a>' +
    (cat ? `<span aria-hidden="true">/</span><a href="/learn/#cat-${topic.category}">${cat.name}</a>` : '') + '</nav>';
  html += `<h1>${topic.title}</h1>`;
  html += `<p class="lede">${topic.shortDescription}</p>`;
  html += '</div>';
  html += '<div class="topic-meta">' + topicTags(topic);
  html += '<span class="topic-btns">' +
    `<button class="topic-icon share-btn" type="button" aria-label="Share this topic" title="Share">${ICONS.share}</button>` +
    `<button class="topic-icon reading-toggle" type="button" aria-pressed="false" aria-label="Reading mode" title="Reading mode" hidden>${ICONS.book}</button>` +
    '<span class="share-note" role="status"></span></span>';
  html += '</div>';

  function section(id, heading, body) {
    onPage.push([id, heading]);
    return `<section class="topic-section" id="${id}"><h2>${heading}</h2><div class="topic-body">${body}</div></section>`;
  }
  if (c.problem) html += section('problem', 'Problem', c.problem);
  const ex = EXAMPLES[topic.id];
  const exLine = ex ? `<p class="topic-try">See it worked: <a href="${ex[1]}">${ex[0]}</a>.</p>` : '';
  if (c.howItWorks) html += section('how-it-works', 'How it works', c.howItWorks + exLine);
  else if (exLine) html += exLine;
  if (c.keyInsight) {
    onPage.push(['key-insight', 'Key insight']);
    html += `<div class="insight" id="key-insight"><strong>Key insight</strong>${c.keyInsight}</div>`;
  }
  if (topic.interactive) {
    onPage.push(['try-it', 'Try it']);
    html += `<div class="section workbench widget" id="try-it" data-widget="${topic.id}"></div>`;
  }
  if (c.context) html += section('context', 'Context', c.context);
  if (c.structure) html += section('architecture', 'Architecture', c.structure);
  if (c.sections) {
    for (const sec of c.sections) html += section(slug(sec.heading), sec.heading, sec.body);
  }
  if (c.tradeoffs) {
    onPage.push(['tradeoffs', 'Tradeoffs']);
    html += '<section class="topic-section" id="tradeoffs"><h2>Tradeoffs</h2><dl class="tradeoffs">';
    // Each metric: [unit, rows]; a row is [case, operator, formula, what it means].
    // Formulas sit in their own mono column so signed and unsigned line up, and the
    // explanation stays a sentence beside them (DESIGN.md, "Worked math").
    for (const [k, v] of Object.entries(c.tradeoffs)) {
      if (k === 'bestWhen') continue;
      const [unit, rows] = v;
      html += `<dt>${k} <span class="tr-unit">(${unit})</span></dt><dd class="tr-rows">`;
      for (const [cs, op, f, note] of rows) {
        html += `<span class="tr-case">${cs}</span><span class="tr-op">${op}</span>` + (f ? `<span class="tr-f">${f}</span>` : '');
        if (note) html += `<span class="tr-note">${note}</span>`;
      }
      html += '</dd>';
    }
    if (c.tradeoffs.bestWhen) html += `<dd class="tradeoff-best"><strong>Best when:</strong> ${c.tradeoffs.bestWhen}</dd>`;
    html += '</dl></section>';
  }
  if (topic.tryItLink || topic.sourceUrl) {
    html += '<div class="topic-actions">';
    if (topic.tryItLink) html += `<a class="btn-go" href="${topic.tryItLink}">Open the tool</a>`;
    if (topic.sourceUrl) html += `<a class="btn-t" href="${topic.sourceUrl}" target="_blank" rel="noopener">View source</a>`;
    html += '</div>';
  }
  html += `<div class="feedback-box" data-topic="${topic.id}" data-label="Was this useful?"></div>`;
  html += '</article>';

  // Right rail
  html += '<aside class="learn-rail" aria-label="Topic navigation">';
  html += '<p><a class="rail-back" href="/learn/">All topics</a></p>';
  if (onPage.length > 1) {
    html += '<div class="rail-onpage"><h2>On this page</h2><ul>';
    for (const [id, heading] of onPage) html += `<li><a href="#${id}">${heading}</a></li>`;
    html += '</ul></div>';
  }
  const related = (topic.relatedTopics || []).map(topicById).filter(Boolean);
  if (related.length) {
    html += '<h2>Related</h2><ul>';
    for (const rel of related) html += `<li><a href="${topicUrl(rel.id)}">${rel.title}</a></li>`;
    html += '</ul>';
  }
  if (cat) {
    const siblings = topicsIn(topic.category).filter(t => t.id !== topic.id && !related.includes(t)).slice(0, 6);
    if (siblings.length) {
      html += `<h2>More in ${cat.name}</h2><ul>`;
      for (const s of siblings) html += `<li><a href="${topicUrl(s.id)}">${s.title}</a></li>`;
      html += '</ul>';
    }
  }
  html += '</aside>';
  return html;
}

/* Mount the interactive widget on a page that already carries the topic markup. */
function mountTopic(id) {
  const topic = topicById(id);
  if (!topic || !topic.interactive) return;
  const mount = document.querySelector('[data-widget="' + id + '"]');
  if (mount && !mount.dataset.mounted) {
    mount.dataset.mounted = '1';
    topic.interactive(mount);
  }
}

global.P14M_LEARN = { CATEGORIES, TOPICS, renderTopicHTML, landingHTML, mountTopic, topicById };

/* ═══════════════════════ Browser: landing, router, reading aids ═══════════════════════ */
if (typeof document !== 'undefined') {
  /* Scrollspy: marks the link whose section is being read with aria-current.
     The current section is the last one whose top has passed a reading line
     near the top of the viewport (120px, or 30% on short screens); at the
     very bottom of the page it is the last section (a short final section
     can never reach the line). IntersectionObserver
     reports sections crossing the viewport; a passive scroll listener covers
     the bottom edge. A clicked link stays current until the reader scrolls. */
  function initSpy(nav, onActive) {
    if (!nav) return function () {};
    const links = [], targets = [];
    nav.querySelectorAll('a[href^="#"]').forEach(a => {
      const t = document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)));
      if (t) { links.push(a); targets.push(t); }
    });
    if (!links.length) return function () {};
    let current = -1, pinned = -1, raf = 0;
    function set(i) {
      if (i === current) return;
      current = i;
      links.forEach((a, j) => { if (j === i) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
      if (onActive) onActive(links[i]);
    }
    function compute() {
      raf = 0;
      if (pinned >= 0) { set(pinned); return; }
      const root = document.documentElement;
      const line = Math.min(innerHeight * 0.3, 120);
      let i = 0;
      if (scrollY > 0 && scrollY + innerHeight >= root.scrollHeight - 2) i = targets.length - 1;
      else for (let j = 0; j < targets.length; j++) { if (targets[j].getBoundingClientRect().top <= line) i = j; }
      set(i);
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(compute); }
    function unpin() { if (pinned >= 0) { pinned = -1; schedule(); } }
    function onClick(e) {
      const a = e.target.closest('a');
      const i = links.indexOf(a);
      if (i >= 0) { pinned = i; set(i); }
    }
    let io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(schedule, { threshold: [0, 0.25, 0.5, 0.75, 1] });
      targets.forEach(t => io.observe(t));
    }
    nav.addEventListener('click', onClick);
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    ['wheel', 'touchstart', 'keydown'].forEach(ev => addEventListener(ev, unpin, { passive: true }));
    compute();
    return function destroy() {
      if (io) io.disconnect();
      nav.removeEventListener('click', onClick);
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
      ['wheel', 'touchstart', 'keydown'].forEach(ev => removeEventListener(ev, unpin));
    };
  }

  // A horizontal rail (narrow screens) keeps its current link in view without moving the page
  function keepInRail(nav) {
    return function (a) {
      const strip = nav.querySelector('ul');
      if (!strip || strip.scrollWidth <= strip.clientWidth) return;
      const left = a.offsetLeft - strip.offsetLeft, right = left + a.offsetWidth;
      if (left < strip.scrollLeft) strip.scrollLeft = left - 16;
      else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth + 16;
    };
  }

  let spying = false;
  function renderLanding() {
    const content = document.getElementById('content');
    if (!content) return;
    if (!content.querySelector('.learn-landing')) content.innerHTML = landingHTML();
    if (spying) return;
    spying = true;
    // "Show N more" under a long group
    const setMore = (btn, open) => {
      const list = document.getElementById(btn.getAttribute('aria-controls'));
      if (!list) return;
      if (open) list.removeAttribute('hidden'); else list.setAttribute('hidden', 'until-found');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.querySelector('span').textContent = open ? 'Show fewer' : `Show ${btn.dataset.count} more`;
    };
    content.querySelectorAll('.learn-more').forEach((btn) => {
      btn.addEventListener('click', () => {
        const open = btn.getAttribute('aria-expanded') !== 'true';
        setMore(btn, open);
        if (!open) btn.closest('.learn-group').querySelector('h2').scrollIntoView({ block: 'nearest' });
      });
      const list = document.getElementById(btn.getAttribute('aria-controls'));
      if (list) list.addEventListener('beforematch', () => setMore(btn, true));
    });
    const nav = content.querySelector('.learn-cats');
    initSpy(nav, keepInRail(nav));
    // The strip draws its bottom line only while it is pinned under the top bar
    let raf = 0;
    const pin = () => { raf = 0; nav.classList.toggle('stuck', scrollY > 0 && nav.getBoundingClientRect().top <= parseFloat(getComputedStyle(nav).top) + 0.5); };
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(pin); }, { passive: true });
    pin();
  }

  /* Reading mode: one Source Serif 4 column, rails hidden, remembered per browser.
     The class is applied before first paint by an inline snippet on topic pages. */
  const READ_KEY = 'learn-reading';
  function initReading() {
    const btn = document.querySelector('.reading-toggle');
    if (!btn) return;
    btn.hidden = false;
    function sync() {
      const on = document.body.classList.contains('reading');
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    btn.addEventListener('click', () => {
      const on = !document.body.classList.contains('reading');
      document.body.classList.toggle('reading', on);
      try { localStorage.setItem(READ_KEY, on ? '1' : '0'); } catch (e) {}
      if (window.P14M && P14M.track) P14M.track('ui_toggle', { what: 'reading_mode', value: on ? 'on' : 'off' });
      sync();
    });
    sync();
  }

  /* Share: the phone's own share sheet where there is one, otherwise copy the link */
  function initShare() {
    const btn = document.querySelector('.share-btn');
    if (!btn) return;
    const note = document.querySelector('.share-note');
    let t = 0;
    btn.addEventListener('click', () => {
      if (window.P14M && P14M.track) P14M.track('copy_result', { tool: 'learn', what: 'link' });
      const url = location.origin + location.pathname;
      const title = document.title;
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        navigator.share({ title, url }).catch(() => {});
        return;
      }
      (window.p14mCopy ? window.p14mCopy(url) : Promise.resolve(false)).then(ok => {
        note.textContent = ok ? 'Link copied' : 'Copy failed';
        if (ok && window.p14mCheckIcon) btn.innerHTML = window.p14mCheckIcon;
        clearTimeout(t);
        t = setTimeout(() => { note.textContent = ''; btn.innerHTML = ICONS.share; }, 2000);
      });
    });
  }

  /* Back to top: appears once the reader is well down a long page */
  function initTop() {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'to-top';
    b.setAttribute('aria-label', 'Back to top');
    b.title = 'Back to top';
    b.innerHTML = ICONS.up;
    b.hidden = true;
    document.body.appendChild(b);
    let raf = 0;
    const sync = () => { raf = 0; b.hidden = scrollY < innerHeight * 1.5; };
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(sync); }, { passive: true });
    b.addEventListener('click', (e) => {
      const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      const h1 = document.querySelector('h1');
      // Keyboard use only (a tap reports detail 1): the title takes focus so Tab continues from the top
      if (h1 && e.detail === 0) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
      else b.blur();
    });
    sync();
  }

  /* Read progress: a thin line at the top of the viewport that tracks how far
     the reader is through the article. It follows scroll only, no transition. */
  function initProgress() {
    const article = document.querySelector('.learn-article');
    if (!article) return;
    const bar = document.createElement('div');
    bar.className = 'read-progress';
    bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML = '<span></span>';
    document.body.appendChild(bar);
    const fill = bar.firstChild;
    let raf = 0;
    function update() {
      raf = 0;
      const r = article.getBoundingClientRect();
      const span = r.height - innerHeight + r.top + scrollY;   // scroll distance until the article's end reaches the viewport bottom
      if (span <= 0) { bar.hidden = true; return; }
      bar.hidden = false;
      const p = Math.min(1, Math.max(0, scrollY / span));
      fill.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(update); }
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    update();
  }

  /* Where you stopped: the section at the top of the screen and how far into it, kept per article.
     Coming back to an article from the top offers a jump back there; finishing it forgets the place. */
  function initResume() {
    const article = document.querySelector('.learn-article');
    if (!article) return;
    const key = 'p14m.read.' + location.pathname;
    const marks = () => [...article.querySelectorAll('[id]')].filter(el => el.matches('.topic-section, .insight, h2[id], h3[id]'));
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
    let t = 0;
    addEventListener('scroll', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const r = article.getBoundingClientRect();
        const end = r.bottom - innerHeight < 80;
        try {
          if (end) { localStorage.removeItem(key); return; }   // read to the end: nothing to come back to
          if (scrollY < innerHeight * 0.6) return;
          let at = null;
          for (const el of marks()) { if (el.getBoundingClientRect().top <= 96) at = el; else break; }
          if (at) localStorage.setItem(key, JSON.stringify({ id: at.id, off: Math.round(96 - at.getBoundingClientRect().top) }));
        } catch (e) {}
      }, 400);
    }, { passive: true });
    if (!saved || location.hash || scrollY > 40) return;
    const target = document.getElementById(saved.id);
    if (!target || target === marks()[0] && saved.off < innerHeight * 0.5) return;
    const name = (target.querySelector('h2, h3, strong') || target).textContent.trim();
    const bar = document.createElement('div');
    bar.className = 'resume-read';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Continue reading');
    bar.innerHTML = '<button type="button" class="resume-go">' + ICONS.down + '<span>Continue at <strong></strong></span></button>' +
      '<button type="button" class="resume-x" aria-label="Dismiss" title="Dismiss">' + ICONS.x + '</button>';
    bar.querySelector('strong').textContent = name;
    document.body.appendChild(bar);
    const close = () => { bar.classList.add('out'); setTimeout(() => bar.remove(), 200); removeEventListener('scroll', onScroll); };
    const onScroll = () => { if (scrollY > innerHeight * 0.5) close(); };
    addEventListener('scroll', onScroll, { passive: true });
    bar.querySelector('.resume-x').addEventListener('click', close);
    bar.querySelector('.resume-go').addEventListener('click', () => {
      const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      removeEventListener('scroll', onScroll);
      scrollTo({ top: target.getBoundingClientRect().top + scrollY - 96 + (saved.off || 0), behavior: smooth ? 'smooth' : 'auto' });
      close();
    });
  }

  function route() {
    const hash = decodeURIComponent(location.hash.slice(1));
    if (document.getElementById('content')) {
      if (hash.startsWith('category/')) {   // legacy filter links: show the group instead
        renderLanding();
        const target = document.getElementById('cat-' + hash.slice(9));
        history.replaceState(null, '', target ? '#cat-' + hash.slice(9) : location.pathname);
        if (target) window.scrollTo({ top: target.getBoundingClientRect().top + scrollY - 16, behavior: 'instant' });
        return;
      }
      if (topicById(hash)) { location.replace(topicUrl(hash)); return; }   // legacy #topic links
      renderLanding();
      return;
    }
  }

  function init() {
    route();
    const mount = document.querySelector('[data-widget]');
    if (mount) mountTopic(mount.dataset.widget);
    const onPage = document.querySelector('.rail-onpage');
    if (onPage) initSpy(onPage);
    initReading();
    initShare();
    initTop();
    if (document.querySelector('.learn-topic')) initProgress();
    initResume();
  }
  window.addEventListener('hashchange', route);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
})(typeof globalThis !== 'undefined' ? globalThis : this);
