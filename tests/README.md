# Math test suite

Plain Node scripts (no build step, no npm dependencies) that load each tool's
**live** code directly from the HTML/JS files via `vm` and check it against an
independent reference. Excluded from GitHub Pages via `_config.yml`.

## Running

```bash
node tests/run.mjs          # quick mode: edge cases + seeded samples (~15s)
node tests/run.mjs --full   # exhaustive sweeps across small widths and large fuzz counts
node tests/run.mjs float    # run a single suite (matches filename substring)
```

Exits non-zero on any failure. Run `node tests/run.mjs` before pushing changes
to any tool's logic, and **add a regression case whenever a bug is fixed**.

## Coverage

| File | Live code tested | Independent reference checks |
|---|---|---|
| `kmap.test.mjs` | `lib/logicmin.js`, `lib/boolalg.js` | Prime implicants, essential primes, minimal cover vs brute force, QM columns, algebraic derivation steps |
| `float.test.mjs` | `float/index.html` | 16/32/64-bit IEEE 754 encode/decode/format, decimal & binary string parsing, double-rounding and positive-gap quiz regressions |
| `bits.test.mjs` | `bits/index.html` | Bitwise/arithmetic ops, overflow flags, literals past 2^53, shift/rotate `move` records, formatting, sprint generator |
| `cache.test.mjs` | `cache/index.html` | Address tag/index/offset split, hits/misses/evictions vs reference LRU/FIFO tag-list model across all configs & presets |
| `orderbook.test.mjs` | `orderbook/index.html` | Price-time FIFO priority, partial fills, cancels, iceberg refills, timeline replay vs instant matching, uncrossed `seedBook` |
| `fsm.test.mjs` | `fsm/index.html`, `lib/logicmin.js` | Next-state & output equations (Moore/Mealy, binary/Gray/one-hot/custom, D/T/JK), simulation, `minimizeSparse` primality, edge grouping |
| `circuitgen.test.mjs` | `circuitgen/index.html`, `lib/circuit.js` | Parser, precedence, truth tables, natural & 2-input circuits, critical path, unit-delay hazards, `_lit_1 ^ 1` and `__proto__` regressions |
| `adders.test.mjs` | `adders/index.html` | Gate-level netlist reference for RCA, CLA, Carry-Select, and Carry-Save (+RCA/+CLA): values, settling times, unit states, area (FA-eq) |
| `multipliers.test.mjs` | `multipliers/index.html` | Shift-and-Add, Booth radix-2, Array (Baugh-Wooley), and Wallace Tree (+CLA/+RCA), unsigned & signed, verifying lanes never call `multiply()` |
| `learn.test.mjs` | `learn/app.js` | Interactive widget math: Fixed-Point Q-format round-to-even/saturation, Booth recoding weighted sum, signed overflow `C_in ^ C_out` |
