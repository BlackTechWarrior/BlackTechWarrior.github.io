# Future work

Ideas worth doing later, with enough detail to pick up cold. Not commitments.

## Floating point tool: AI number formats

**Why:** HPC and machine learning are interests in the bio. Low-precision formats are what AI hardware runs on, and the tool already covers IEEE 754, so it extends naturally. Do it if the bio interests turn into projects or if analytics show people searching for these formats ("bfloat16 converter", "fp8 e4m3").

**Shape:** a two-way switch at the top of `/float/`, **IEEE 754 | AI formats**, in the same place as Encode / Decode.

- IEEE 754: unchanged (half, single, double). Nothing new appears when the page first opens.
- AI formats: the same value side by side as FP32, FP16, bfloat16, FP8 E4M3 and FP8 E5M2, so you can see precision fall away as the format shrinks. Bits are clickable as in the IEEE cards.
- The quizzes (Exponent quiz, Build a float) stay on the IEEE side.

**Formats:**

| Format | Sign / exponent / mantissa | Bias | Notes |
|---|---|---|---|
| bfloat16 | 1 / 8 / 7 | 127 | FP32 with the low 16 mantissa bits dropped; same range as FP32 |
| FP8 E5M2 | 1 / 5 / 2 | 15 | IEEE-like: infinities and NaNs as usual; FP16 with the low byte dropped |
| FP8 E4M3 | 1 / 4 / 3 | 7 | Not IEEE-like: no infinities; the only NaN is S.1111.111; the largest normal is 448 (S.1111.110) |

**Details to get right:**
- Round to nearest, ties to even, as for the IEEE formats.
- E4M3 overflow: the OCP FP8 spec allows both saturating to ±448 and returning NaN. Pick one, say which in the card, and explain it.
- Subnormals exist in all three formats.
- Reference: the OCP 8-bit Floating Point Specification (OFP8), and the NVIDIA H100 / Hopper FP8 documentation.

**Learn topic to go with it:** "Low-precision arithmetic: why AI uses 16- and 8-bit formats", linked from the switch.

## Learn topics tying the existing material to AI and HPC hardware

- MAC units and systolic arrays (how a TPU multiplies matrices), building on the multiplier and adder topics.
- The roofline model (compute-bound vs memory-bound), building on the cache topics.
