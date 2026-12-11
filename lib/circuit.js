/* ================================================================
   Shared Circuit Rendering Engine — /lib/circuit.js
   Used by /circuitgen/ and /kmap/
   
   v2 — Improved layout & wire routing
   - Multi-column wire routing with per-gap track allocation
   - Increased spacing to reduce visual clutter
   - Smarter barycenter + overlap resolution
   - Wire crossing minimization via track sorting
   ================================================================ */
(function() {
  'use strict';

  /* ── Inject CSS ── */
  const css = `
.cg-gate-body{fill:transparent;stroke-width:2;stroke-linejoin:round;pointer-events:all}
.cg-gate-and .cg-gate-body,.cg-gate-and .cg-bubble{stroke:var(--d1,#2F63C9)}
.cg-gate-nand .cg-gate-body,.cg-gate-nand .cg-bubble{stroke:var(--d2,#7A4FBF)}
.cg-gate-or .cg-gate-body,.cg-gate-or .cg-bubble{stroke:var(--d5,#357A27)}
.cg-gate-nor .cg-gate-body,.cg-gate-nor .cg-bubble{stroke:var(--d4,#C0416E)}
.cg-gate-not .cg-gate-body,.cg-gate-not .cg-bubble{stroke:var(--d6,#9A5A2C)}
.cg-gate-xor .cg-gate-body,.cg-gate-xor .cg-bubble{stroke:var(--d3,#17786F)}
.cg-gate-xnor .cg-gate-body,.cg-gate-xnor .cg-bubble{stroke:var(--d2,#7A4FBF);stroke-dasharray:none}
.cg-bubble{fill:var(--well,#EAECEF);stroke-width:2}
.cg-wire{fill:none;stroke:var(--border-strong,#9AA1AB);stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.cg-wire-hit{fill:none;stroke:transparent;pointer-events:stroke;cursor:pointer}
.cg-wire-hl{stroke:var(--ink,#16181C) !important;stroke-width:2.75 !important}
.cg-highlight .cg-gate-body,.cg-highlight .cg-bubble{stroke-width:3 !important}
.cg-connected .cg-gate-body,.cg-connected .cg-bubble{stroke-width:2.4}
.cg-label{font-family:var(--font-sans,system-ui,sans-serif);fill:var(--ink-2,#3D424A);pointer-events:none}
.cg-input-label{font-size:14px;font-weight:600;font-family:var(--font-mono,ui-monospace,monospace);fill:var(--ink,#16181C);pointer-events:auto;cursor:pointer}
.cg-output-label{font-size:14px;font-weight:600;fill:var(--ink,#16181C)}
.cg-gate-text{font-size:10px;font-weight:600;pointer-events:none}
.cg-junction{fill:var(--border-strong,#9AA1AB);pointer-events:none}
.cg-junction.cg-junc-hl{fill:var(--ink,#16181C);stroke:var(--ink,#16181C);stroke-width:1.5}
svg .cg-wire,svg .cg-gate,svg .cg-junction,svg .cg-label{transition:opacity 120ms ease-out}
svg.cg-focus:not(.cg-critview) .cg-wire:not(.cg-wire-hl){opacity:.22}
svg.cg-focus:not(.cg-critview) .cg-gate:not(.cg-highlight):not(.cg-connected){opacity:.26}
svg.cg-focus:not(.cg-critview) .cg-junction:not(.cg-junc-hl){opacity:.2}
svg.cg-focus:not(.cg-critview) .cg-label:not(.cg-label-hl){opacity:.28}
svg.cg-focus:not(.cg-critview) .cg-gate.cg-highlight .cg-gate-text,svg.cg-focus:not(.cg-critview) .cg-gate.cg-connected .cg-gate-text{opacity:1}
@media (prefers-reduced-motion:reduce){svg .cg-wire,svg .cg-gate,svg .cg-junction,svg .cg-label{transition:none}}
.cg-tooltip{position:absolute;background:var(--ink,#16181C);color:var(--bg,#F4F5F7);border:0;border-radius:8px;padding:8px 12px;font-size:12px;line-height:1.5;font-family:var(--font-sans,system-ui,sans-serif);pointer-events:none;z-index:10;max-width:280px}
.cg-tooltip strong{display:block;margin-bottom:2px}
`;
  const styleEl = document.createElement('style');
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  /* ── SVG helper ── */
  const NS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, children) {
    const el = document.createElementNS(NS, tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (typeof children === 'string') el.textContent = children;
    else if (children) children.forEach(c => { if (c) el.appendChild(c); });
    return el;
  }

  /* ── Constants ── */
  const GW = 50;          // gate body width
  const PIN_SP = 18;      // vertical spacing per pin
  const GH_MIN = 40;      // minimum gate height
  const BUBBLE_R = 5;     // NOT bubble radius
  const COL_GAP = 180;    // horizontal gap between columns
  const ROW_GAP = 55;     // vertical gap between gates
  const MARGIN_X = 80;    // left/right margin (was 70)
  const MARGIN_Y = 40;    // top/bottom margin (was 30)
  const PIN_LEN = 25;     // input/output stub length (was 20)
  const TRACK_SP = 16;    // spacing between wire tracks in routing channel
  const ROUTE_MARGIN = 20; // min distance from gate edge to first track

  /* ═══════════════════════════════════════════════════════
     Gate Shape Generators
     ═══════════════════════════════════════════════════════ */

  function gateH(n) { return Math.max(GH_MIN, n * PIN_SP + 4); }

  function andShape(n) {
    const h = gateH(n), hh = h / 2;
    const path = `M -25,${-hh} L 5,${-hh} A 20,${hh} 0 0,1 5,${hh} L -25,${hh} Z`;
    const pins = [];
    for (let i = 0; i < n; i++) pins.push({ x: -25, y: -hh + h * (i + 0.5) / n });
    return { paths: [path], w: GW, h, inputPins: pins, outputPin: { x: 25, y: 0 }, bubble: null };
  }

  function orShape(n) {
    const h = gateH(n), hh = h / 2;
    const path = `M -20,${-hh} `
      + `C 5,${-hh} 18,${-hh * 0.3} 25,0 `
      + `C 18,${hh * 0.3} 5,${hh} -20,${hh} `
      + `Q -5,0 -20,${-hh} Z`;
    const pins = [];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const px = -20 + 30 * t - 30 * t * t;
      const py = hh * (2 * t - 1);
      pins.push({ x: px, y: py });
    }
    return { paths: [path], w: GW, h, inputPins: pins, outputPin: { x: 25, y: 0 }, bubble: null };
  }

  function xorShape(n) {
    const base = orShape(n);
    const hh = base.h / 2;
    base.paths.push(`M -28,${-hh} Q -13,0 -28,${hh}`);
    base.inputPins = base.inputPins.map(p => ({ x: p.x - 4, y: p.y }));
    return base;
  }

  function notShape() {
    const path = `M -15,-15 L 15,0 L -15,15 Z`;
    return {
      paths: [path], w: 30, h: 30,
      inputPins: [{ x: -15, y: 0 }],
      outputPin: { x: 15 + BUBBLE_R * 2, y: 0 },
      bubble: { x: 15 + BUBBLE_R, y: 0 },
    };
  }

  function getShape(type, n) {
    if (type === 'NOT') return notShape();
    const hasNeg = type === 'NAND' || type === 'NOR' || type === 'XNOR';
    const base = { NAND: 'AND', NOR: 'OR', XNOR: 'XOR' }[type] || type;
    let shape;
    if (base === 'AND') shape = andShape(n);
    else if (base === 'OR') shape = orShape(n);
    else if (base === 'XOR') shape = xorShape(n);
    else shape = andShape(n);
    if (hasNeg) {
      shape.bubble = { x: shape.outputPin.x + BUBBLE_R, y: 0 };
      shape.outputPin = { x: shape.outputPin.x + BUBBLE_R * 2, y: 0 };
    }
    return shape;
  }

  /* ═══════════════════════════════════════════════════════
     AST → Circuit Graph  (unchanged from v1)
     ═══════════════════════════════════════════════════════ */

  const BINARY_OPS = new Set(['AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR']);
  // XNOR is left out: a multi-input XNOR gate is NOT(a ^ b ^ c), but a @ b @ c equals a ^ b ^ c
  const ASSOC_OPS = new Set(['AND', 'OR', 'XOR']);

  function flattenAssoc(node, op) {
    const items = [];
    (function walk(n) {
      if (n.op === op) { walk(n.left); walk(n.right); }
      else items.push(n);
    })(node);
    return items;
  }

  function astToExpr(node) {
    if (node.op === 'VAR') return node.name;
    if (node.op === 'LITERAL') return String(node.value);
    if (node.op === 'NOT') {
      const inner = astToExpr(node.operand);
      return (node.operand.op === 'VAR' || node.operand.op === 'LITERAL') ? inner + "'" : '(' + inner + ")'";
    }
    const sym = { AND: '\u00B7', OR: '+', NAND: '\u22BC', NOR: '\u22BD', XOR: '\u2295', XNOR: '\u2299' };
    return '(' + astToExpr(node.left) + ' ' + (sym[node.op] || node.op) + ' ' + astToExpr(node.right) + ')';
  }

  function build(ast, mode) {
    let nextId = 0;
    const nodes = [];
    const edges = [];
    // No prototype, so a variable named __proto__ is just a name; constants key as #0/#1,
    // which no variable name can collide with
    const inputMap = Object.create(null);
    const invertMap = Object.create(null);

    function getInput(name) {
      if (!inputMap[name]) {
        inputMap[name] = { id: nextId++, type: 'INPUT', name: name, inputs: [], depth: 0 };
        nodes.push(inputMap[name]);
      }
      return inputMap[name];
    }

    function makeGate(type, inputNodes, expr) {
      const depth = Math.max(0, ...inputNodes.map(n => n.depth)) + 1;
      const node = { id: nextId++, type: type, inputs: inputNodes.map(n => n.id), depth: depth, expr: expr };
      nodes.push(node);
      inputNodes.forEach(n => edges.push({ from: n.id, to: node.id }));
      return node;
    }

    function buildTree2(type, items) {
      if (items.length === 1) return items[0];
      if (items.length === 2) return makeGate(type, items, null);
      const mid = Math.ceil(items.length / 2);
      return makeGate(type, [buildTree2(type, items.slice(0, mid)), buildTree2(type, items.slice(mid))], null);
    }

    function process(node) {
      if (node.op === 'VAR') return getInput(node.name);
      if (node.op === 'LITERAL') {
        const key = '#' + node.value;
        if (!inputMap[key]) {
          inputMap[key] = { id: nextId++, type: 'INPUT', name: String(node.value), inputs: [], depth: 0 };
          nodes.push(inputMap[key]);
        }
        return inputMap[key];
      }
      if (node.op === 'NOT') {
        const child = process(node.operand);
        // Deduplicate: if inverting a simple variable or constant, reuse the same NOT gate
        if (node.operand.op === 'VAR' || node.operand.op === 'LITERAL') {
          const key = node.operand.op === 'VAR' ? node.operand.name : '#' + node.operand.value;
          if (invertMap[key]) return invertMap[key];
          const gate = makeGate('NOT', [child], astToExpr(node));
          invertMap[key] = gate;
          return gate;
        }
        return makeGate('NOT', [child], astToExpr(node));
      }

      if (BINARY_OPS.has(node.op)) {
        if (mode === 'natural' && ASSOC_OPS.has(node.op)) {
          const items = flattenAssoc(node, node.op).map(process);
          if (items.length <= 5) return makeGate(node.op, items, astToExpr(node));
          function cascade(list) {
            if (list.length <= 5) return makeGate(node.op, list, null);
            const chunks = [];
            for (let i = 0; i < list.length; i += 5) chunks.push(list.slice(i, i + 5));
            return cascade(chunks.map(ch => ch.length === 1 ? ch[0] : makeGate(node.op, ch, null)));
          }
          const g = cascade(items);
          g.expr = astToExpr(node);
          return g;
        }
        if (mode !== 'natural' && ASSOC_OPS.has(node.op)) {
          const items = flattenAssoc(node, node.op).map(process);
          const g = buildTree2(node.op, items);
          g.expr = astToExpr(node);
          return g;
        }
        return makeGate(node.op, [process(node.left), process(node.right)], astToExpr(node));
      }
      throw new Error('Unknown op: ' + node.op);
    }

    const outNode = process(ast);
    outNode.isOutput = true;

    return {
      nodes: nodes,
      edges: edges,
      inputIds: nodes.filter(n => n.type === 'INPUT').map(n => n.id),
      outputId: outNode.id,
      gateCount: nodes.filter(n => n.type !== 'INPUT').length,
      varCount: nodes.filter(n => n.type === 'INPUT').length,
    };
  }

  /* ═══════════════════════════════════════════════════════
     Layout Engine  (v2 — improved spacing & positioning)
     ═══════════════════════════════════════════════════════ */

  function layout(circuit) {
    const { nodes, edges } = circuit;
    const nodeMap = {};
    nodes.forEach(n => nodeMap[n.id] = n);
    const maxDepth = Math.max(0, ...nodes.map(n => n.depth));

    // ── Dynamic column spacing ──
    // Count unique SOURCES per gap (trunk routing shares one track
    // per source, so we size gaps by source count, not edge count).
    // Count tracks the way routeWires assigns them: a fanned-out source takes one
    // trunk in the gap after it plus one track in the last gap of each long edge;
    // a single edge takes one track in every gap it crosses. Sizing by unique
    // sources undercounted and squeezed tracks closer than TRACK_SP.
    const fanOut = {};
    edges.forEach(e => { fanOut[e.from] = (fanOut[e.from] || 0) + 1; });
    const gapTracks = {};
    const addTrack = g => { gapTracks[g] = (gapTracks[g] || 0) + 1; };
    const trunkSeen = new Set();
    edges.forEach(e => {
      const dS = nodeMap[e.from].depth, dT = nodeMap[e.to].depth;
      if (fanOut[e.from] > 1) {
        if (!trunkSeen.has(e.from)) { trunkSeen.add(e.from); addTrack(dS + 1); }
        if (dT - dS > 1) addTrack(dT);
      } else {
        for (let g = dS + 1; g <= dT; g++) addTrack(g);
      }
    });
    const colX = [MARGIN_X];
    for (let d = 1; d <= maxDepth; d++) {
      const count = gapTracks[d] || 0;
      // 80 accounts for gate-body dead-zones on both sides of the gap
      const needed = count * TRACK_SP + 80;
      colX[d] = colX[d - 1] + Math.max(COL_GAP, needed);
    }

    // Group by depth
    const columns = {};
    nodes.forEach(n => {
      const d = n.depth;
      if (!columns[d]) columns[d] = [];
      columns[d].push(n);
    });

    // Sort inputs alphabetically
    if (columns[0]) columns[0].sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    // Barycenter ordering for non-input columns
    for (let d = 1; d <= maxDepth; d++) {
      if (!columns[d]) continue;
      columns[d].forEach(n => {
        const inputIdxs = n.inputs.map(id => {
          const inputNode = nodeMap[id];
          const col = columns[inputNode.depth];
          return col ? col.indexOf(inputNode) : 0;
        });
        n._bary = inputIdxs.length ? inputIdxs.reduce((a, b) => a + b, 0) / inputIdxs.length : 0;
      });
      columns[d].sort((a, b) => a._bary - b._bary);
    }

    // Compute per-node sizes
    const nodeSizes = {};
    nodes.forEach(n => {
      if (n.type === 'INPUT') {
        nodeSizes[n.id] = { w: 0, h: 20 };
      } else {
        const shape = getShape(n.type, n.inputs.length);
        nodeSizes[n.id] = { w: shape.w, h: shape.h };
      }
    });

    // Compute column heights
    const colHeights = {};
    let maxColH = 0;
    for (const d in columns) {
      let h = 0;
      columns[d].forEach((n, i) => {
        h += nodeSizes[n.id].h;
        if (i > 0) h += ROW_GAP;
      });
      colHeights[d] = h;
      if (h > maxColH) maxColH = h;
    }

    let totalH = Math.max(maxColH + MARGIN_Y * 2, 200);

    const positions = {};

    // Position input nodes (depth 0) evenly spaced, centered
    if (columns[0]) {
      const colH = colHeights[0];
      let y = (totalH - colH) / 2;
      columns[0].forEach(n => {
        const size = nodeSizes[n.id];
        y += size.h / 2;
        positions[n.id] = { x: MARGIN_X, y: y };
        y += size.h / 2 + ROW_GAP;
      });
    }

    // Position gate columns — use median of input positions for better centering
    for (let d = 1; d <= maxDepth; d++) {
      if (!columns[d]) continue;
      const x = colX[d];
      const col = columns[d];

      // Compute ideal Y: median of input positions (more robust than mean)
      col.forEach(n => {
        const inputYs = n.inputs
          .map(id => positions[id] ? positions[id].y : null)
          .filter(y => y !== null);
        if (inputYs.length === 0) {
          n._idealY = totalH / 2;
        } else if (inputYs.length <= 2) {
          // For 1-2 inputs, use the mean (puts gate between its inputs)
          n._idealY = inputYs.reduce((a, b) => a + b, 0) / inputYs.length;
        } else {
          // For 3+ inputs, use median to resist outlier pull
          inputYs.sort((a, b) => a - b);
          const mid = Math.floor(inputYs.length / 2);
          n._idealY = inputYs.length % 2 !== 0
            ? inputYs[mid]
            : (inputYs[mid - 1] + inputYs[mid]) / 2;
        }
      });

      // Initial placement at ideal Y
      col.forEach(n => {
        positions[n.id] = { x: x, y: n._idealY };
      });

      // Resolve overlaps top-to-bottom
      for (let i = 1; i < col.length; i++) {
        const prev = col[i - 1], curr = col[i];
        const minY = positions[prev.id].y + nodeSizes[prev.id].h / 2
          + ROW_GAP + nodeSizes[curr.id].h / 2;
        if (positions[curr.id].y < minY) {
          positions[curr.id].y = minY;
        }
      }

      // Ensure top margin
      const firstNode = col[0];
      const minFirstY = MARGIN_Y + nodeSizes[firstNode.id].h / 2;
      if (positions[firstNode.id].y < minFirstY) {
        const shift = minFirstY - positions[firstNode.id].y;
        col.forEach(n => { positions[n.id].y += shift; });
      }

      // Settle passes: pull each node toward its ideal Y without violating spacing
      for (let pass = 0; pass < 4; pass++) {
        // Alternate top-down and bottom-up passes
        const order = pass % 2 === 0
          ? col.slice().reverse() // bottom-up
          : col.slice();          // top-down
        order.forEach((n, _) => {
          const i = col.indexOf(n);
          const target = n._idealY;
          let lo = MARGIN_Y + nodeSizes[n.id].h / 2;
          let hi = totalH * 2; // generous upper bound, will be clamped later

          if (i > 0) {
            const prev = col[i - 1];
            lo = Math.max(lo, positions[prev.id].y + nodeSizes[prev.id].h / 2
              + ROW_GAP + nodeSizes[n.id].h / 2);
          }
          if (i < col.length - 1) {
            const next = col[i + 1];
            hi = Math.min(hi, positions[next.id].y - nodeSizes[next.id].h / 2
              - ROW_GAP - nodeSizes[n.id].h / 2);
          }
          if (lo <= hi) {
            positions[n.id].y = Math.max(lo, Math.min(hi, target));
          }
        });
      }
    }

    // Recompute totalH
    let maxBottomY = 0;
    for (const d in columns) {
      const col = columns[d];
      const last = col[col.length - 1];
      const bottomY = positions[last.id].y + nodeSizes[last.id].h / 2 + MARGIN_Y;
      if (bottomY > maxBottomY) maxBottomY = bottomY;
    }
    if (maxBottomY > totalH) totalH = maxBottomY;

    const totalW = colX[maxDepth] + COL_GAP + MARGIN_X;

    return { positions, width: totalW, height: totalH, nodeMap, maxDepth, columns, nodeSizes, colX };
  }

  /* ═══════════════════════════════════════════════════════
     Wire Router (v2)
     
     Key improvements:
     1. Wires spanning multiple columns route through
        intermediate gaps rather than one long diagonal.
     2. Each gap (between adjacent columns) has independent
        track allocation — wires in the same gap get
        distinct x-offsets to avoid overlap.
     3. Tracks are sorted by destination-Y to minimise
        visual crossings.
     4. Fan-out taps happen on the source's horizontal
        trunk, not at the gate output pin, so multiple
        wires from the same source don't stack on one point.
     ═══════════════════════════════════════════════════════ */

  function routeWires(circuit, lay, pins) {
    const { edges, nodes } = circuit;
    const { positions, nodeMap, maxDepth, colX, columns, nodeSizes } = lay;

    // ── 1. Gate obstacle map ──
    const gateObstacles = {};
    for (let d = 0; d <= maxDepth; d++) {
      if (!columns[d]) continue;
      gateObstacles[d] = [];
      columns[d].forEach(n => {
        if (n.type === 'INPUT') return;
        const pos = positions[n.id];
        const sz = nodeSizes[n.id];
        gateObstacles[d].push({
          y: pos.y, hh: sz.h / 2 + 5,
          x: pos.x, hw: sz.w / 2 + 5,
        });
      });
    }

    function isBlockedAt(y, col) {
      const obs = gateObstacles[col];
      if (!obs) return false;
      return obs.some(g => y > g.y - g.hh && y < g.y + g.hh);
    }

    function findClearY(targetY, intermediateCols) {
      let ok = true;
      for (const d of intermediateCols)
        if (isBlockedAt(targetY, d)) { ok = false; break; }
      if (ok) return targetY;
      for (let off = 6; off < 500; off += 4) {
        let upOK = true, downOK = true;
        for (const d of intermediateCols) {
          if (isBlockedAt(targetY - off, d)) upOK = false;
          if (isBlockedAt(targetY + off, d)) downOK = false;
        }
        if (upOK) return targetY - off;
        if (downOK) return targetY + off;
      }
      return targetY;
    }

    // ── 2. Per-gap routing bounds ──
    const gapBounds = {};
    for (let g = 1; g <= maxDepth; g++) {
      let left = colX[g - 1] + ROUTE_MARGIN;
      let right = colX[g] - ROUTE_MARGIN;
      if (columns[g - 1]) {
        columns[g - 1].forEach(n => {
          const p = pins[n.id];
          if (p && p.outputPin)
            left = Math.max(left, p.outputPin.x + 8);
        });
      }
      if (columns[g]) {
        columns[g].forEach(n => {
          const p = pins[n.id];
          if (p && p.inputPins)
            p.inputPins.forEach(ip => {
              right = Math.min(right, ip.x - 8);
            });
        });
      }
      if (left >= right) {
        const c = (colX[g - 1] + colX[g]) / 2;
        left = c - 10; right = c + 10;
      }
      gapBounds[g] = { left, right };
    }

    // ── 3. Classify edges: fan-out vs single ──
    const edgeInfo = [];
    const fanOutCount = {};
    edges.forEach(e => {
      fanOutCount[e.from] = (fanOutCount[e.from] || 0) + 1;
    });

    // A gate can take the same signal more than once (a ^ a): the nth edge goes to the nth matching pin
    const seen = {};
    edges.forEach(e => {
      const key = `${e.from}-${e.to}`;
      const nth = seen[key] = (seen[key] || 0) + 1;
      const fromNode = nodeMap[e.from], toNode = nodeMap[e.to];
      if (!fromNode || !toNode) return;
      const fp = pins[e.from], tp = pins[e.to];
      if (!fp || !tp) return;
      let pinIdx = -1;
      for (let i = 0, count = 0; i < toNode.inputs.length; i++) {
        if (toNode.inputs[i] === e.from && ++count === nth) { pinIdx = i; break; }
      }
      if (pinIdx < 0 || pinIdx >= tp.inputPins.length) return;
      const fromP = fp.outputPin, toP = tp.inputPins[pinIdx];
      edgeInfo.push({
        edge: e, fromP, toP,
        dS: fromNode.depth, dT: toNode.depth,
        isFanOut: fanOutCount[e.from] > 1,
      });
    });

    // ── 4. Trunk-and-tap: assign ONE trunk X per source per gap ──
    // Collect unique sources that need a trunk in each gap
    const gapSources = {};  // gap → [{ sourceId, sourceY }]
    edgeInfo.forEach(ei => {
      if (!ei.isFanOut) return;
      // The trunk lives in the first gap after the source column
      const g = ei.dS + 1;
      if (!gapSources[g]) gapSources[g] = {};
      if (!gapSources[g][ei.edge.from]) {
        gapSources[g][ei.edge.from] = { sourceId: ei.edge.from, sourceY: ei.fromP.y };
      }
    });

    // Also collect single-fan edges for track assignment,
    // plus long-span fan-out edges in their non-trunk gaps
    const gapSingles = {};
    edgeInfo.forEach(ei => {
      if (ei.isFanOut) {
        // Long-span fan-out: needs track in last gap (dT) for final vertical
        if (ei.dT - ei.dS > 1) {
          const g = ei.dT;
          if (!gapSingles[g]) gapSingles[g] = [];
          gapSingles[g].push(ei);
        }
        return;
      }
      for (let g = ei.dS + 1; g <= ei.dT; g++) {
        if (!gapSingles[g]) gapSingles[g] = [];
        gapSingles[g].push(ei);
      }
    });

    // ── Vertical segment obstacle check ──
    // Check if a vertical segment at x sweeping from y0 to y1 would
    // clip any gate body in the given column.
    function isVertBlocked(x, y0, y1, col) {
      const obs = gateObstacles[col];
      if (!obs) return false;
      const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
      return obs.some(g =>
        x > g.x - g.hw && x < g.x + g.hw &&
        hi > g.y - g.hh && lo < g.y + g.hh
      );
    }

    // Assign trunk X positions with crossing-minimized ordering
    const trunkX = {};  // `sourceId-gap` → X
    for (let g = 1; g <= maxDepth; g++) {
      const { left: lb, right: rb } = gapBounds[g];
      const trunks = gapSources[g] ? Object.values(gapSources[g]) : [];
      const singles = gapSingles[g] || [];

      // Combine: trunks + singles all need track space in this gap
      // For crossing minimization, compute a destY for sorting:
      // - trunks: median of all destination Ys
      // - singles: the destination Y
      const allTracks = [];
      trunks.forEach(t => {
        const fanEdges = edgeInfo.filter(ei => ei.edge.from === t.sourceId && ei.isFanOut);
        const destYs = fanEdges.map(ei => ei.toP.y).sort((a, b) => a - b);
        const medianY = destYs.length ? destYs[Math.floor(destYs.length / 2)] : t.sourceY;
        allTracks.push({ type: 'trunk', id: t.sourceId, srcY: t.sourceY, destY: medianY });
      });
      singles.forEach(si => {
        allTracks.push({ type: 'single', ei: si, srcY: si.fromP.y, destY: si.toP.y });
      });

      // Sort by destination Y to minimize crossings on the output side,
      // then by source Y as tiebreaker for the input side
      allTracks.sort((a, b) => {
        const dDest = a.destY - b.destY;
        if (Math.abs(dDest) > 1) return dDest;
        return a.srcY - b.srcY;
      });

      const n = allTracks.length;
      if (n === 0) continue;
      const availW = rb - lb;
      const totalW = (n - 1) * TRACK_SP;
      let sx, sp;
      if (n <= 1) {
        sx = (lb + rb) / 2; sp = 0;
      } else if (totalW <= availW) {
        sx = (lb + rb) / 2 - totalW / 2; sp = TRACK_SP;
      } else {
        sx = lb; sp = availW / (n - 1);
      }

      allTracks.forEach((t, i) => {
        let x = n <= 1 ? sx : sx + i * sp;

        // Check if vertical segment at x clips gate bodies in
        // adjacent columns; nudge if needed
        const minY = Math.min(t.srcY, t.destY);
        const maxY = Math.max(t.srcY, t.destY);
        if (isVertBlocked(x, minY, maxY, g) || isVertBlocked(x, minY, maxY, g - 1)) {
          // Try nudging left or right by small increments
          for (let nudge = 4; nudge <= 20; nudge += 4) {
            if (x - nudge >= lb &&
                !isVertBlocked(x - nudge, minY, maxY, g) &&
                !isVertBlocked(x - nudge, minY, maxY, g - 1)) {
              x = x - nudge; break;
            }
            if (x + nudge <= rb &&
                !isVertBlocked(x + nudge, minY, maxY, g) &&
                !isVertBlocked(x + nudge, minY, maxY, g - 1)) {
              x = x + nudge; break;
            }
          }
        }

        if (t.type === 'trunk') {
          trunkX[`${t.id}-${g}`] = x;
        } else {
          const ei = t.ei;
          trunkX[`${ei.edge.from}-${ei.edge.to}-${g}`] = x;
        }
      });
    }

    // ── 5. Generate wire paths ──
    const wirePaths = [];
    const junctions = [];  // { x, y } for tap points on trunks

    // Group fan-out edges by source
    const fanOutEdges = {};
    edgeInfo.forEach(ei => {
      if (!ei.isFanOut) return;
      if (!fanOutEdges[ei.edge.from]) fanOutEdges[ei.edge.from] = [];
      fanOutEdges[ei.edge.from].push(ei);
    });

    // ── 5a. Fan-out sources: trunk + taps ──
    for (const srcId in fanOutEdges) {
      const group = fanOutEdges[srcId];
      if (group.length === 0) continue;

      const fromP = group[0].fromP;
      const dS = group[0].dS;
      const g = dS + 1;
      const tx = trunkX[`${srcId}-${g}`];
      if (tx === undefined) continue;

      // Sort taps by destination Y
      group.sort((a, b) => a.toP.y - b.toP.y);

      // Compute trunk vertical extent: from source Y to farthest tap Y
      // Include all destinations in this gap or further
      let trunkMinY = fromP.y;
      let trunkMaxY = fromP.y;
      group.forEach(ei => {
        // For single-gap edges, the tap Y is the destination pin Y
        // For long-span edges, the tap leaves at the clearY
        if (ei.dT - ei.dS === 1) {
          trunkMinY = Math.min(trunkMinY, ei.toP.y);
          trunkMaxY = Math.max(trunkMaxY, ei.toP.y);
        } else {
          // Long-span: tap leaves trunk at whatever Y the horizontal will run
          const interCols = [];
          for (let d = dS + 1; d < ei.dT; d++) interCols.push(d);
          const clearY = findClearY(ei.toP.y, interCols);
          trunkMinY = Math.min(trunkMinY, clearY);
          trunkMaxY = Math.max(trunkMaxY, clearY);
        }
      });

      // Draw the trunk: H from output pin → trunk X, then V spanning all taps
      // Split into up-trunk and down-trunk from the source arrival point
      // The trunk's d is built after the overlap pass, which may move taps along it
      const trunk = { isTrunk: true, edge: group[0].edge, tx, fromP, minY: trunkMinY, maxY: trunkMaxY };
      wirePaths.push(trunk);

      // Draw tap for each destination
      group.forEach(ei => {
        const toP = ei.toP;

        if (ei.dT - ei.dS === 1) {
          // Single-gap: horizontal tap from trunk to destination pin
          const tapY = toP.y;
          wirePaths.push({ pts: [{ x: tx, y: tapY }, { x: toP.x, y: toP.y }], edge: ei.edge, trunk });
        } else {
          // Long-span: tap from trunk, route through intermediate gaps
          const interCols = [];
          for (let d = dS + 1; d < ei.dT; d++) interCols.push(d);
          const clearY = findClearY(toP.y, interCols);


          // Need a track X in the last gap for the final vertical
          const lastGap = ei.dT;
          const lastKey = `${ei.edge.from}-${ei.edge.to}-${lastGap}`;
          const lastX = trunkX[lastKey]
            ?? ((colX[ei.dT - 1] + colX[ei.dT]) / 2);

          const pts = [{ x: tx, y: clearY }];
          pts.push({ x: lastX, y: clearY });
          if (Math.abs(clearY - toP.y) > 0.5)
            pts.push({ x: lastX, y: toP.y });
          pts.push({ x: toP.x, y: toP.y });

          wirePaths.push({ pts, edge: ei.edge, trunk });
        }
      });
    }

    // ── Path cleanup: remove duplicates and collinear points ──
    function cleanPath(pts) {
      // Remove duplicate consecutive points
      const clean = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const p = clean[clean.length - 1], c = pts[i];
        if (Math.abs(p.x - c.x) < 0.5 && Math.abs(p.y - c.y) < 0.5) continue;
        clean.push(c);
      }
      // Remove collinear middle points (same X or same Y as neighbours)
      const final = [clean[0]];
      for (let i = 1; i < clean.length - 1; i++) {
        const prev = final[final.length - 1], curr = clean[i], next = clean[i + 1];
        if ((Math.abs(prev.x - curr.x) < 0.5 && Math.abs(curr.x - next.x) < 0.5) ||
            (Math.abs(prev.y - curr.y) < 0.5 && Math.abs(curr.y - next.y) < 0.5)) continue;
        final.push(curr);
      }
      if (clean.length > 1) final.push(clean[clean.length - 1]);
      return final;
    }

    function ptsToD(pts) {
      let d = `M ${pts[0].x},${pts[0].y}`;
      for (let i = 1; i < pts.length; i++)
        d += ` L ${pts[i].x},${pts[i].y}`;
      return d;
    }

    // ── 5b. Single-fan-out edges: normal routing ──
    edgeInfo.forEach(ei => {
      if (ei.isFanOut) return;
      const { edge: e, fromP, toP, dS, dT } = ei;

      // Straight horizontal — no routing needed
      if (Math.abs(fromP.y - toP.y) < 1 && dT - dS === 1) {
        wirePaths.push({ pts: [{ x: fromP.x, y: fromP.y }, { x: toP.x, y: toP.y }], edge: e });
        return;
      }

      const pts = [{ x: fromP.x, y: fromP.y }];

      if (dT - dS > 1) {
        // Long-span: multi-gap routing
        const firstKey = `${e.from}-${e.to}-${dS + 1}`;
        const lastKey  = `${e.from}-${e.to}-${dT}`;
        const firstTrackX = trunkX[firstKey]
          ?? ((colX[dS] + colX[dS + 1]) / 2);
        const lastTrackX  = trunkX[lastKey]
          ?? ((colX[dT - 1] + colX[dT]) / 2);

        const interCols = [];
        for (let d = dS + 1; d < dT; d++) interCols.push(d);
        const clearY = findClearY(toP.y, interCols);

        pts.push({ x: firstTrackX, y: fromP.y });
        pts.push({ x: firstTrackX, y: clearY });
        pts.push({ x: lastTrackX,  y: clearY });
        if (Math.abs(clearY - toP.y) > 0.5)
          pts.push({ x: lastTrackX, y: toP.y });
        pts.push({ x: toP.x, y: toP.y });
      } else if (Math.abs(fromP.y - toP.y) < 20) {
        // Adjacent columns, small Y difference — L-bend
        // Single right-angle: horizontal then vertical jog near destination
        const bendX = toP.x - 8;
        pts.push({ x: bendX, y: fromP.y });
        pts.push({ x: bendX, y: toP.y });
        pts.push({ x: toP.x, y: toP.y });
      } else {
        // Single-span Z-bend
        const bendKey = `${e.from}-${e.to}-${dT}`;
        const bendX = trunkX[bendKey];
        if (bendX !== undefined) {
          pts.push({ x: bendX, y: fromP.y });
          pts.push({ x: bendX, y: toP.y });
          pts.push({ x: toP.x, y: toP.y });
        } else {
          const midX = (fromP.x + toP.x) / 2;
          pts.push({ x: midX, y: fromP.y });
          pts.push({ x: midX, y: toP.y });
          pts.push({ x: toP.x, y: toP.y });
        }
      }

      wirePaths.push({ pts: cleanPath(pts), edge: e });
    });

    separateOverlaps(wirePaths);

    // Final d strings and junction dots
    wirePaths.forEach(w => {
      if (w.isTrunk) {
        const { tx, fromP } = w;
        let d = `M ${fromP.x},${fromP.y} L ${tx},${fromP.y}`;
        if (w.minY < fromP.y) d += ` M ${tx},${fromP.y} L ${tx},${w.minY}`;
        if (w.maxY > fromP.y) d += ` M ${tx},${fromP.y} L ${tx},${w.maxY}`;
        if (Math.abs(w.minY - fromP.y) < 0.5 && Math.abs(w.maxY - fromP.y) < 0.5)
          d += ` L ${tx},${fromP.y}`; // degenerate: single tap at same Y
        w.d = d;
      } else {
        w.pts = cleanPath(w.pts);
        w.d = ptsToD(w.pts);
        if (w.trunk) junctions.push({ x: w.pts[0].x, y: w.pts[0].y, node: w.edge.from, to: w.edge.to });
      }
    });

    return { wirePaths, junctions };

    // ── Overlap pass ──
    // Wires of different signals must not run along the same line, or separate
    // inputs look joined. Find collinear overlaps and move a middle segment of one
    // wire sideways (a vertical left or right, a horizontal up or down) to a free
    // track, keeping each move only if it lowers the overlap count and clips no gate.
    // A tap's first segment may move too: its trunk grows to meet it.
    function separateOverlaps(wires) {
      // Collinear wires closer than this end to end also read as one wire
      const GAP = 10;
      const fixedSegs = [];
      // Input stubs are wires too
      nodes.forEach(n => {
        if (n.type !== 'INPUT' || !pins[n.id]) return;
        const op = pins[n.id].outputPin;
        fixedSegs.push({ net: n.id, a: { x: op.x - PIN_LEN, y: op.y }, b: { x: op.x, y: op.y } });
      });
      function segsOf(w) {
        if (w.isTrunk) {
          const out = [{ net: w.edge.from, a: w.fromP, b: { x: w.tx, y: w.fromP.y }, trunk: w }];
          if (w.maxY - w.minY > 0.5) out.push({ net: w.edge.from, a: { x: w.tx, y: w.minY }, b: { x: w.tx, y: w.maxY }, trunk: w });
          return out;
        }
        const out = [];
        for (let i = 1; i < w.pts.length; i++) out.push({ net: w.edge.from, a: w.pts[i - 1], b: w.pts[i], w, i: i - 1, trunk: w.trunk });
        return out;
      }
      function overlaps(s1, s2) {
        if (s1.net === s2.net) return false;
        const h1 = Math.abs(s1.a.y - s1.b.y) < 0.5, h2 = Math.abs(s2.a.y - s2.b.y) < 0.5;
        const v1 = Math.abs(s1.a.x - s1.b.x) < 0.5, v2 = Math.abs(s2.a.x - s2.b.x) < 0.5;
        if (h1 && h2 && Math.abs(s1.a.y - s2.a.y) < 2) {
          const lo = Math.max(Math.min(s1.a.x, s1.b.x), Math.min(s2.a.x, s2.b.x));
          const hi = Math.min(Math.max(s1.a.x, s1.b.x), Math.max(s2.a.x, s2.b.x));
          return hi - lo > -GAP;
        }
        if (v1 && v2 && Math.abs(s1.a.x - s2.a.x) < 2) {
          const lo = Math.max(Math.min(s1.a.y, s1.b.y), Math.min(s2.a.y, s2.b.y));
          const hi = Math.min(Math.max(s1.a.y, s1.b.y), Math.max(s2.a.y, s2.b.y));
          return hi - lo > -GAP;
        }
        return false;
      }
      function allSegs() {
        const out = fixedSegs.slice();
        wires.forEach(w => { segsOf(w).forEach(sg => out.push(sg)); });
        return out;
      }
      function conflicts(segs) {
        const list = [];
        for (let i = 0; i < segs.length; i++)
          for (let j = i + 1; j < segs.length; j++)
            if (overlaps(segs[i], segs[j])) list.push([segs[i], segs[j]]);
        return list;
      }
      function clipsGate(a, b) {
        const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
        const y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
        for (const col in gateObstacles) {
          for (const g of gateObstacles[col]) {
            if (x1 > g.x - g.hw && x0 < g.x + g.hw && y1 > g.y - g.hh && y0 < g.y + g.hh) return true;
          }
        }
        return false;
      }
      // Middle segments, and a tap's first segment when horizontal
      function movable(sg) {
        if (!sg.w || sg.w.isTrunk) return false;
        const n = sg.w.pts.length - 1;
        if (sg.i > 0 && sg.i < n - 1) return true;
        return sg.i === 0 && n > 1 && !!sg.w.trunk && Math.abs(sg.a.y - sg.b.y) < 0.5;
      }
      function tryMove(sg, current) {
        const w = sg.w, i = sg.i, P = w.pts;
        const horiz = Math.abs(P[i].y - P[i + 1].y) < 0.5;
        const saved = P.map(p => ({ x: p.x, y: p.y }));
        const savedTrunk = w.trunk ? { minY: w.trunk.minY, maxY: w.trunk.maxY } : null;
        const restore = () => {
          saved.forEach((p, k) => { P[k].x = p.x; P[k].y = p.y; });
          if (savedTrunk) { w.trunk.minY = savedTrunk.minY; w.trunk.maxY = savedTrunk.maxY; }
        };
        for (let step = 1; step <= 40; step++) {
          for (const sign of [1, -1]) {
            const off = sign * step * 4;
            if (horiz) {
              P[i].y = saved[i].y + off; P[i + 1].y = saved[i + 1].y + off;
              if (i === 0 && w.trunk) {
                w.trunk.minY = Math.min(savedTrunk.minY, P[0].y);
                w.trunk.maxY = Math.max(savedTrunk.maxY, P[0].y);
              }
            } else {
              const nx = saved[i].x + off;
              // Stay between the neighbouring bends so the wire keeps its shape
              const lo = Math.min(saved[i - 1].x, saved[i + 2].x), hi = Math.max(saved[i - 1].x, saved[i + 2].x);
              if (nx <= lo + 2 || nx >= hi - 2) { restore(); continue; }
              P[i].x = nx; P[i + 1].x = nx;
            }
            let ok = !clipsGate(P[i], P[i + 1]);
            // The segments either side change length; they must not clip a gate either
            if (ok && i > 0 && i - 1 > 0) ok = !clipsGate(P[i - 1], P[i]);
            if (ok && i + 2 < P.length - 1) ok = !clipsGate(P[i + 1], P[i + 2]);
            if (ok && conflicts(allSegs()).length < current) return true;
            restore();
          }
        }
        return false;
      }
      function tryMoveTrunk(t, current) {
        const taps = wires.filter(w => w.trunk === t);
        const tx0 = t.tx;
        // Stay right of the source pin and left of every tap's next bend
        const hi = Math.min(...taps.map(w => w.pts[1].x)) - 4, lo = t.fromP.x + 4;
        for (let step = 1; step <= 40; step++) {
          for (const sign of [1, -1]) {
            const nx = tx0 + sign * step * 4;
            if (nx <= lo || nx >= hi) continue;
            t.tx = nx; taps.forEach(w => { w.pts[0].x = nx; });
            const ok = !clipsGate({ x: nx, y: t.minY }, { x: nx, y: t.maxY }) && !clipsGate(t.fromP, { x: nx, y: t.fromP.y });
            if (ok && conflicts(allSegs()).length < current) return true;
          }
        }
        t.tx = tx0; taps.forEach(w => { w.pts[0].x = tx0; });
        return false;
      }
      const stuck = new Set();
      for (let iter = 0; iter < 60; iter++) {
        const list = conflicts(allSegs());
        const pair = list.find(([s1, s2]) => !stuck.has(s1.w && s1.w.edge.to + ':' + s1.i + '|' + (s2.w && s2.w.edge.to) + ':' + s2.i));
        if (!pair) break;
        const [s1, s2] = pair;
        // Move one of the two segments, or a bend next to one, which shortens it off the shared line
        const cands = [];
        [s2, s1].forEach(sg => {
          if (!sg.w) return;
          [sg.i, sg.i - 1, sg.i + 1].forEach(k => {
            if (k < 0 || k >= sg.w.pts.length - 1) return;
            const c = { w: sg.w, i: k, a: sg.w.pts[k], b: sg.w.pts[k + 1] };
            if (movable(c)) cands.push(c);
          });
        });
        // Failing that, slide a trunk sideways, taking its taps with it
        const trunks = [s2.trunk, s1.trunk].filter(Boolean);
        const moved = cands.some(c => tryMove(c, list.length)) || trunks.some(t => tryMoveTrunk(t, list.length));
        if (!moved) stuck.add(s1.w && s1.w.edge.to + ':' + s1.i + '|' + (s2.w && s2.w.edge.to) + ':' + s2.i);
      }
    }
  }

  /* ═══════════════════════════════════════════════════════
     SVG Renderer
     ═══════════════════════════════════════════════════════ */

  function addWireHit(hitLayer, wireEl, netId, toId) {
    const attrs = {
      'class': 'cg-wire-hit',
      fill: 'none',
      stroke: 'transparent',
      'stroke-width': 11,
      'data-net': netId,
    };
    if (toId !== undefined && toId !== null) attrs['data-to'] = toId;
    if (wireEl.tagName.toLowerCase() === 'line') {
      attrs.x1 = wireEl.getAttribute('x1');
      attrs.y1 = wireEl.getAttribute('y1');
      attrs.x2 = wireEl.getAttribute('x2');
      attrs.y2 = wireEl.getAttribute('y2');
      hitLayer.appendChild(s('line', attrs));
    } else {
      attrs.d = wireEl.getAttribute('d');
      hitLayer.appendChild(s('path', attrs));
    }
  }

  function render(circuit, options) {
    if (isSOP(circuit)) return renderSOP(circuit, options);

    options = options || {};
    const { nodes, edges, outputId } = circuit;
    const lay = layout(circuit);
    const { positions, width, height, nodeMap } = lay;

    const root = s('svg', {
      viewBox: '0 0 ' + width + ' ' + height,
      width: width, height: height,
      xmlns: NS,
    });

    const wireLayer = s('g', { 'class': 'cg-wires' });
    const hitLayer = s('g', { 'class': 'cg-hits' });
    const gateLayer = s('g', { 'class': 'cg-gates' });
    const labelLayer = s('g', { 'class': 'cg-labels' });
    const juncLayer = s('g', { 'class': 'cg-junctions' });
    root.appendChild(wireLayer);
    root.appendChild(hitLayer);
    root.appendChild(gateLayer);
    root.appendChild(labelLayer);
    root.appendChild(juncLayer);

    // Pin world positions
    const pins = {};

    // ── Draw input nodes ──
    nodes.filter(n => n.type === 'INPUT').forEach(n => {
      const pos = positions[n.id];
      const outX = pos.x + PIN_LEN;

      labelLayer.appendChild(s('text', {
        x: pos.x - 10, y: pos.y + 5,
        'class': 'cg-label cg-input-label',
        'text-anchor': 'end',
        'data-node': n.id,
      }, n.name));

      const stub = s('line', {
        x1: pos.x, y1: pos.y, x2: outX, y2: pos.y,
        'class': 'cg-wire', 'data-node': n.id, 'data-stub': n.id,
      });
      wireLayer.appendChild(stub);
      addWireHit(hitLayer, stub, n.id);

      pins[n.id] = { inputPins: [], outputPin: { x: outX, y: pos.y } };
    });

    // ── Draw gate nodes ──
    nodes.filter(n => n.type !== 'INPUT').forEach(n => {
      const pos = positions[n.id];
      const shape = getShape(n.type, n.inputs.length);
      const cls = 'cg-gate cg-gate-' + n.type.toLowerCase();

      const group = s('g', {
        'class': cls,
        transform: 'translate(' + pos.x + ',' + pos.y + ')',
        'data-node': n.id,
        style: 'cursor:pointer',
      });

      shape.paths.forEach(p => {
        group.appendChild(s('path', { d: p, 'class': 'cg-gate-body' }));
      });

      if (shape.bubble) {
        group.appendChild(s('circle', {
          cx: shape.bubble.x, cy: shape.bubble.y, r: BUBBLE_R,
          'class': 'cg-bubble',
        }));
      }

      var labelMap = { AND: 'AND', OR: 'OR', NAND: 'NAND', NOR: 'NOR', XOR: 'XOR', XNOR: 'XNOR' };
      if (labelMap[n.type]) {
        var fontSize = n.type.length > 3 ? '9' : '10';
        group.appendChild(s('text', {
          x: /OR$/.test(n.type) ? 4 : -2, y: 4,
          'class': 'cg-label cg-gate-text',
          'text-anchor': 'middle',
          'font-size': fontSize,
        }, labelMap[n.type]));
      }

      gateLayer.appendChild(group);

      var wIn = shape.inputPins.map(p => ({ x: pos.x + p.x, y: pos.y + p.y }));
      var wOut = { x: pos.x + shape.outputPin.x, y: pos.y + shape.outputPin.y };
      pins[n.id] = { inputPins: wIn, outputPin: wOut };
    });

    // ── Output label ──
    var outPins = pins[outputId];
    if (outPins) {
      var outP = outPins.outputPin;
      var outStub = s('line', {
        x1: outP.x, y1: outP.y, x2: outP.x + PIN_LEN, y2: outP.y,
        'class': 'cg-wire',
      });
      wireLayer.appendChild(outStub);
      addWireHit(hitLayer, outStub, outputId);
      labelLayer.appendChild(s('text', {
        x: outP.x + PIN_LEN + 8, y: outP.y + 5,
        'class': 'cg-label cg-output-label',
        'data-output': '1',
      }, 'Out'));
    }

    // ── Route and draw wires ──
    const routed = routeWires(circuit, lay, pins);
    const { wirePaths, junctions } = routed;

    wirePaths.forEach(wp => {
      const attrs = wp.isTrunk
        ? { d: wp.d, 'class': 'cg-wire', 'data-node': wp.edge.from, 'data-from': wp.edge.from, 'data-trunk': wp.edge.from }
        : { d: wp.d, 'class': 'cg-wire', 'data-from': wp.edge.from, 'data-to': wp.edge.to };
      const wire = s('path', attrs);
      wireLayer.appendChild(wire);
      addWireHit(hitLayer, wire, wp.edge.from, wp.isTrunk ? null : wp.edge.to);
    });

    // Junction dots at trunk tap points
    const junctionsDone = {};
    junctions.forEach(j => {
      const jKey = j.x.toFixed(1) + ',' + j.y.toFixed(1);
      if (!junctionsDone[jKey]) {
        const dot = s('circle', {
          cx: j.x, cy: j.y, r: 3, 'class': 'cg-junction',
          'data-node': j.node,
          'data-to': j.to != null ? String(j.to) : '',
        });
        junctionsDone[jKey] = dot;
        juncLayer.appendChild(dot);
      } else if (j.to != null) {
        const prev = junctionsDone[jKey].getAttribute('data-to');
        junctionsDone[jKey].setAttribute('data-to', prev ? prev + ' ' + j.to : String(j.to));
      }
    });

    root._circuit = circuit;
    root._pins = pins;
    return root;
  }

  /* ═══════════════════════════════════════════════════════
     Interaction (hover highlight, click-to-pin, tooltip)
     ═══════════════════════════════════════════════════════ */

  function interact(svgEl, circuit, container) {
    var byId = {};
    circuit.nodes.forEach(function(n) { byId[n.id] = n; });
    var pinned = null;

    function clearFocus() {
      svgEl.classList.remove('cg-focus');
      svgEl.querySelectorAll('.cg-highlight, .cg-connected, .cg-wire-hl, .cg-junc-hl, .cg-label-hl').forEach(function(el) {
        el.classList.remove('cg-highlight', 'cg-connected', 'cg-wire-hl', 'cg-junc-hl', 'cg-label-hl');
      });
    }

    function lightJunctions(nodeId, toId) {
      svgEl.querySelectorAll('.cg-junction[data-node="' + nodeId + '"]').forEach(function(j) {
        if (toId == null) {
          j.classList.add('cg-junc-hl');
        } else {
          var tos = (j.getAttribute('data-to') || '').split(' ');
          if (tos.indexOf(String(toId)) !== -1) j.classList.add('cg-junc-hl');
        }
      });
    }

    function traceSimpleInverter(nodeId) {
      var n = byId[nodeId];
      if (!n || n.type !== 'NOT' || n.inputs.length !== 1) return;
      var src = byId[n.inputs[0]];
      if (!src || src.type !== 'INPUT') return;
      var lbl = svgEl.querySelector('.cg-input-label[data-node="' + src.id + '"]');
      if (lbl) lbl.classList.add('cg-label-hl');
      svgEl.querySelectorAll('.cg-wire[data-stub="' + src.id + '"], .cg-wire[data-from="' + src.id + '"][data-to="' + n.id + '"]').forEach(function(w) {
        w.classList.add('cg-wire-hl');
      });
      lightJunctions(src.id, n.id);
    }

    function applyNet(srcId) {
      clearFocus();
      if (byId[srcId] === undefined) return;
      svgEl.classList.add('cg-focus');
      wiresOf(svgEl, circuit, srcId).forEach(function(w) { w.classList.add('cg-wire-hl'); });
      lightJunctions(srcId, null);
      var srcGate = svgEl.querySelector('.cg-gate[data-node="' + srcId + '"]');
      if (srcGate) srcGate.classList.add('cg-highlight');
      var srcLabel = svgEl.querySelector('.cg-input-label[data-node="' + srcId + '"]');
      if (srcLabel) srcLabel.classList.add('cg-label-hl');
      traceSimpleInverter(srcId);
      circuit.nodes.forEach(function(n) {
        if (n.inputs && n.inputs.indexOf(srcId) !== -1) {
          var g = svgEl.querySelector('.cg-gate[data-node="' + n.id + '"]');
          if (g) g.classList.add('cg-connected');
        }
      });
      if (srcId === circuit.outputId) {
        var outLbl = svgEl.querySelector('.cg-output-label');
        if (outLbl) outLbl.classList.add('cg-label-hl');
      }
    }

    function applyGate(gateId) {
      clearFocus();
      var node = byId[gateId];
      if (!node || node.type === 'INPUT') { applyNet(gateId); return; }
      svgEl.classList.add('cg-focus');
      var gate = svgEl.querySelector('.cg-gate[data-node="' + gateId + '"]');
      if (gate) gate.classList.add('cg-highlight');

      wiresOf(svgEl, circuit, gateId).forEach(function(w) { w.classList.add('cg-wire-hl'); });
      lightJunctions(gateId, null);
      circuit.nodes.forEach(function(n) {
        if (n.inputs && n.inputs.indexOf(gateId) !== -1) {
          var g = svgEl.querySelector('.cg-gate[data-node="' + n.id + '"]');
          if (g) g.classList.add('cg-connected');
        }
      });
      if (gateId === circuit.outputId) {
        var outLbl = svgEl.querySelector('.cg-output-label');
        if (outLbl) outLbl.classList.add('cg-label-hl');
      }

      node.inputs.forEach(function(inId) {
        var sel = '.cg-wire[data-from="' + inId + '"][data-to="' + gateId + '"], .cg-wire[data-stub="' + inId + '"], .cg-wire[data-trunk="' + inId + '"]';
        if (node.type !== 'NOT') sel += ', .cg-wire[data-bus="' + inId + '"]';
        svgEl.querySelectorAll(sel).forEach(function(w) { w.classList.add('cg-wire-hl'); });
        lightJunctions(inId, gateId);
        var inGate = svgEl.querySelector('.cg-gate[data-node="' + inId + '"]');
        if (inGate) inGate.classList.add('cg-connected');
        var inLabel = svgEl.querySelector('.cg-input-label[data-node="' + inId + '"]');
        if (inLabel) inLabel.classList.add('cg-label-hl');
        traceSimpleInverter(inId);
      });
    }

    function applyTarget(t) {
      if (!t) { clearFocus(); return; }
      if (t.kind === 'gate') applyGate(t.id);
      else applyNet(t.id);
    }

    function targetFrom(el) {
      if (!el || !el.closest) return null;
      var gate = el.closest('.cg-gate[data-node]');
      if (gate) return { kind: 'gate', id: parseInt(gate.dataset.node, 10) };
      var hit = el.closest('.cg-wire-hit[data-net]');
      if (hit) return { kind: 'net', id: parseInt(hit.dataset.net, 10) };
      var wire = el.closest('.cg-wire[data-from], .cg-wire[data-node]');
      if (wire) {
        var wid = wire.dataset.from !== undefined ? wire.dataset.from : wire.dataset.node;
        return { kind: 'net', id: parseInt(wid, 10) };
      }
      var lbl = el.closest('.cg-input-label[data-node]');
      if (lbl) return { kind: 'net', id: parseInt(lbl.dataset.node, 10) };
      return null;
    }

    svgEl.addEventListener('mouseover', function(e) {
      var t = targetFrom(e.target);
      applyTarget(t || pinned);
    });

    svgEl.addEventListener('mouseleave', function() {
      applyTarget(pinned);
    });

    svgEl.addEventListener('click', function(e) {
      _hideTooltip(container);
      // In Simulate mode, clicking an input label flips its value rather than pinning
      if (svgEl.classList.contains('cg-sim') && e.target.closest && e.target.closest('.cg-input-label')) return;
      var t = targetFrom(e.target);
      if (!t) {
        pinned = null;
        clearFocus();
        return;
      }
      var same = pinned && pinned.kind === t.kind && pinned.id === t.id;
      pinned = same ? null : t;
      applyTarget(pinned);
      if (!pinned) return;

      var node = byId[t.id];
      if (!node) return;
      var names = { AND: 'AND gate', OR: 'OR gate', NOT: 'Inverter', NAND: 'NAND gate', NOR: 'NOR gate', XOR: 'XOR gate', XNOR: 'XNOR gate' };
      function trimParens(str) {
        if (!str) return str;
        while (str[0] === '(' && str[str.length - 1] === ')') {
          var d = 0, match = true;
          for (var i = 0; i < str.length - 1; i++) {
            if (str[i] === '(') d++;
            else if (str[i] === ')') { d--; if (d === 0) { match = false; break; } }
          }
          if (!match) break;
          str = str.slice(1, -1);
        }
        return str;
      }
      if (t.kind === 'gate' && node.type !== 'INPUT') {
        var inputLabels = node.inputs.map(function(iid) {
          var n = byId[iid];
          return n ? (n.name || trimParens(n.expr) || 'node ' + n.id) : '?';
        });
        _showTooltip(container, e, names[node.type] || node.type, 'Inputs: ' + inputLabels.join(', '), trimParens(node.expr));
      } else {
        var sigName = node.name || trimParens(node.expr) || (names[node.type] || node.type);
        var feeds = circuit.nodes.filter(function(n) { return n.inputs && n.inputs.indexOf(t.id) !== -1; });
        var dests = feeds.map(function(n) { return n.expr ? (n.type + ' (' + trimParens(n.expr) + ')') : n.type; });
        if (t.id === circuit.outputId) dests.push('Out');
        _showTooltip(container, e, 'Signal ' + sigName, dests.length ? 'Feeds: ' + dests.join(', ') : '', null);
      }
    });
  }

  function _showTooltip(container, event, title, subtitle, expr) {
    var tip = container.querySelector('.cg-tooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'cg-tooltip';
      container.style.position = 'relative';
      container.appendChild(tip);
    }
    tip.innerHTML = '<strong>' + title + '</strong>'
      + (subtitle || '')
      + (expr ? '<br>Output: <code>' + expr + '</code>' : '');
    tip.style.display = '';
    var rect = container.getBoundingClientRect();
    var left = event.clientX - rect.left + container.scrollLeft + 10;
    var top = event.clientY - rect.top + container.scrollTop - 44;
    if (top < 6) top = event.clientY - rect.top + container.scrollTop + 14;
    var maxLeft = container.scrollWidth - tip.offsetWidth - 8;
    if (maxLeft > 6 && left > maxLeft) left = maxLeft;
    tip.style.left = Math.max(6, left) + 'px';
    tip.style.top = top + 'px';
  }

  function _hideTooltip(container) {
    var tip = container.querySelector('.cg-tooltip');
    if (tip) tip.style.display = 'none';
  }

  /* ═══════════════════════════════════════════════════════
     SOP-Aware Layout & Rendering

     Detects sum-of-products circuits and renders them in
     textbook style: horizontal signal buses, vertical taps,
     zero crossings.
     ═══════════════════════════════════════════════════════ */

  function isSOP(circuit) {
    const nodeMap = {};
    circuit.nodes.forEach(n => nodeMap[n.id] = n);
    const outNode = circuit.nodes.find(n => n.isOutput);
    if (!outNode) return false;

    function isSimpleProduct(gate) {
      return gate.inputs.every(id => {
        const n = nodeMap[id];
        if (!n) return false;
        if (n.type === 'INPUT') return true;
        if (n.type === 'NOT') {
          const ni = nodeMap[n.inputs[0]];
          return ni && ni.type === 'INPUT';
        }
        return false;
      });
    }

    // Standard SOP: OR of ANDs
    if (outNode.type === 'OR') {
      return outNode.inputs.every(id => {
        const n = nodeMap[id];
        return n && n.type === 'AND' && isSimpleProduct(n);
      });
    }

    // Degenerate SOP: single AND/NAND with simple inputs
    if (outNode.type === 'AND' || outNode.type === 'NAND') {
      return isSimpleProduct(outNode);
    }

    return false;
  }

  function renderSOP(circuit, options) {
    options = options || {};
    const { nodes, edges, outputId } = circuit;
    const nodeMap = {};
    nodes.forEach(n => nodeMap[n.id] = n);

    const outNode = nodes.find(n => n.isOutput);
    // Standard SOP: OR collector with AND product gates
    // Degenerate SOP: single AND/NAND gate is both the product and the output
    const isStandard = outNode.type === 'OR';
    const productGates = isStandard
      ? outNode.inputs.map(id => nodeMap[id])
      : [outNode];
    const inputs = nodes.filter(n => n.type === 'INPUT')
      .sort((a, b) => a.name.localeCompare(b.name));
    const inverters = nodes.filter(n => n.type === 'NOT');

    // ── Collect signal info per variable ──
    const variables = [];
    inputs.forEach(inp => {
      const inv = inverters.find(n => n.inputs[0] === inp.id);
      variables.push({
        name: inp.name,
        inputId: inp.id,
        inverterId: inv ? inv.id : null,
        needsDirect: productGates.some(g => g.inputs.includes(inp.id)),
        needsInverted: inv ? productGates.some(g => g.inputs.includes(inv.id)) : false,
      });
    });

    // ── Sizing constants ──
    const TRACK_H = 30;
    const GROUP_GAP = 14;
    const LABEL_X = MARGIN_X;
    const INV_X = LABEL_X + PIN_LEN + 50;
    const BUS_START_X = INV_X + 40;
    const numProd = productGates.length;
    // A gate's taps step 12 apart inside its own column, so the column must hold its widest gate
    const TAP_GAP = 12;
    const maxFanIn = Math.max(1, ...productGates.map(g => g.inputs.length));
    const MIN_STAGGER = Math.max(22, (maxFanIn - 1) * TAP_GAP + 16);
    const TAP_ZONE = Math.max(numProd * MIN_STAGGER + 44, 110);
    const PROD_COL_X = BUS_START_X + TAP_ZONE + 40;
    const COLL_COL_X = PROD_COL_X + 100;
    // Compute actual stagger: evenly distribute tap columns across the zone
    const TAP_LEFT = BUS_START_X + 10;
    const TAP_RIGHT = BUS_START_X + TAP_ZONE - 10;
    const STAGGER = numProd > 1
      ? Math.max(MIN_STAGGER, (TAP_RIGHT - TAP_LEFT) / (numProd - 1))
      : 0;

    // ── Assign Y tracks to signals ──
    const signalY = {};
    let y = MARGIN_Y + 20;

    variables.forEach(v => {
      if (v.needsDirect) {
        signalY[v.inputId] = y;
        y += TRACK_H;
      }
      if (v.needsInverted && v.inverterId) {
        signalY[v.inverterId] = y;
        y += TRACK_H;
      }
      if (!v.needsDirect && !v.needsInverted) {
        signalY[v.inputId] = y;
        y += TRACK_H;
      }
      y += GROUP_GAP;
    });
    y -= GROUP_GAP;

    // ── Crossing-minimized product gate ordering ──
    // For ≤8 gates try all permutations (8!=40320, instant).
    // Cost = tap crossings + output-wire crossings.
    function crossingCost(ordering) {
      let cost = 0;
      for (let i = 0; i < ordering.length; i++) {
        for (let j = i + 1; j < ordering.length; j++) {
          const gA = ordering[i], gB = ordering[j];
          // Tap crossings: upper gate taps lower bus than lower gate
          for (const sA of gA.inputs) {
            for (const sB of gB.inputs) {
              if (sA === sB) continue;
              if ((signalY[sA] || 0) > (signalY[sB] || 0)) cost++;
            }
          }
        }
      }
      return cost;
    }

    if (numProd <= 8 && numProd > 1) {
      let bestOrder = productGates.slice();
      let bestCost = crossingCost(bestOrder);
      (function permute(arr, l) {
        if (l >= arr.length - 1) {
          const c = crossingCost(arr);
          if (c < bestCost) { bestCost = c; bestOrder = arr.slice(); }
          return;
        }
        for (let i = l; i < arr.length; i++) {
          const t = arr[l]; arr[l] = arr[i]; arr[i] = t;
          permute(arr, l + 1);
          arr[i] = arr[l]; arr[l] = t;
        }
      })(productGates.slice(), 0);
      productGates.length = 0;
      bestOrder.forEach(g => productGates.push(g));
    } else {
      productGates.forEach(g => {
        const ys = g.inputs.map(id => signalY[id] || 0);
        g._comY = ys.reduce((a, b) => a + b, 0) / ys.length;
      });
      productGates.sort((a, b) => a._comY - b._comY);
    }

    // ── Place product gates ──
    const AND_ROW_GAP = 12;
    const positions = {};
    const gateType = productGates[0].type; // AND or NAND

    productGates.forEach((g, i) => {
      const shape = getShape(g.type, g.inputs.length);
      const ys = g.inputs.map(id => signalY[id] || 0);
      const idealY = ys.reduce((a, b) => a + b, 0) / ys.length;
      const minY = i === 0
        ? MARGIN_Y + shape.h / 2
        : positions[productGates[i - 1].id].y
          + getShape(productGates[i - 1].type, productGates[i - 1].inputs.length).h / 2
          + AND_ROW_GAP
          + shape.h / 2;
      positions[g.id] = { x: PROD_COL_X, y: Math.max(idealY, minY) };
    });

    // ── Place collector gate (OR) if standard SOP ──
    if (isStandard) {
      const prodYs = productGates.map(g => positions[g.id].y);
      const collY = (Math.min(...prodYs) + Math.max(...prodYs)) / 2;
      positions[outNode.id] = { x: COLL_COL_X, y: collY };
    }

    // ── Place inputs & inverters ──
    inputs.forEach(n => {
      const sy = signalY[n.id];
      if (sy !== undefined) {
        positions[n.id] = { x: LABEL_X, y: sy };
      } else {
        const v = variables.find(vv => vv.inputId === n.id);
        positions[n.id] = { x: LABEL_X, y: signalY[v.inverterId] };
      }
    });
    inverters.forEach(n => {
      const sy = signalY[n.id];
      if (sy !== undefined) {
        positions[n.id] = { x: INV_X, y: sy };
      }
    });

    // ── Compute dimensions ──
    const lastProd = productGates[productGates.length - 1];
    const lastProdShape = getShape(lastProd.type, lastProd.inputs.length);
    let rightEdge = PROD_COL_X + 100;
    let bottomY = Math.max(
      y + MARGIN_Y,
      positions[lastProd.id].y + lastProdShape.h / 2 + MARGIN_Y
    );
    if (isStandard) {
      const collShape = getShape('OR', productGates.length);
      bottomY = Math.max(bottomY, positions[outNode.id].y + collShape.h / 2 + MARGIN_Y);
      rightEdge = COLL_COL_X + 100;
    }
    const totalW = rightEdge;
    const totalH = Math.max(bottomY, 200);

    // ── Create SVG ──
    const root = s('svg', {
      viewBox: '0 0 ' + totalW + ' ' + totalH,
      width: totalW, height: totalH, xmlns: NS,
    });
    const wireLayer = s('g', { 'class': 'cg-wires' });
    const hitLayer = s('g', { 'class': 'cg-hits' });
    const gateLayer = s('g', { 'class': 'cg-gates' });
    const labelLayer = s('g', { 'class': 'cg-labels' });
    const juncLayer = s('g', { 'class': 'cg-junctions' });
    root.appendChild(wireLayer);
    root.appendChild(hitLayer);
    root.appendChild(gateLayer);
    root.appendChild(labelLayer);
    root.appendChild(juncLayer);

    const pins = {};

    // ── Draw input labels & stubs ──
    inputs.forEach(n => {
      const pos = positions[n.id];
      labelLayer.appendChild(s('text', {
        x: pos.x - 10, y: pos.y + 5,
        'class': 'cg-label cg-input-label',
        'text-anchor': 'end',
        'data-node': n.id,
      }, n.name));
      const outX = pos.x + PIN_LEN;
      const stub = s('line', {
        x1: pos.x, y1: pos.y, x2: outX, y2: pos.y,
        'class': 'cg-wire', 'data-node': n.id, 'data-stub': n.id,
      });
      wireLayer.appendChild(stub);
      addWireHit(hitLayer, stub, n.id);
      pins[n.id] = { inputPins: [], outputPin: { x: outX, y: pos.y } };
    });

    // ── Draw gates ──
    nodes.filter(n => n.type !== 'INPUT').forEach(n => {
      const pos = positions[n.id];
      if (!pos) return;
      const shape = getShape(n.type, n.inputs.length);
      const cls = 'cg-gate cg-gate-' + n.type.toLowerCase();
      const group = s('g', {
        'class': cls,
        transform: 'translate(' + pos.x + ',' + pos.y + ')',
        'data-node': n.id, style: 'cursor:pointer',
      });
      shape.paths.forEach(p => {
        group.appendChild(s('path', { d: p, 'class': 'cg-gate-body' }));
      });
      if (shape.bubble) {
        group.appendChild(s('circle', {
          cx: shape.bubble.x, cy: shape.bubble.y, r: BUBBLE_R,
          'class': 'cg-bubble',
        }));
      }
      var labelMap = { AND: 'AND', OR: 'OR', NAND: 'NAND', NOR: 'NOR', XOR: 'XOR', XNOR: 'XNOR' };
      if (labelMap[n.type]) {
        var fontSize = n.type.length > 3 ? '9' : '10';
        group.appendChild(s('text', {
          x: /OR$/.test(n.type) ? 4 : -2, y: 4,
          'class': 'cg-label cg-gate-text',
          'text-anchor': 'middle', 'font-size': fontSize,
        }, labelMap[n.type]));
      }
      gateLayer.appendChild(group);
      var wIn = shape.inputPins.map(p => ({ x: pos.x + p.x, y: pos.y + p.y }));
      var wOut = { x: pos.x + shape.outputPin.x, y: pos.y + shape.outputPin.y };
      pins[n.id] = { inputPins: wIn, outputPin: wOut };
    });

    // ── Output label ──
    const outPins = pins[outputId];
    if (outPins) {
      const outP = outPins.outputPin;
      const outStub = s('line', {
        x1: outP.x, y1: outP.y, x2: outP.x + PIN_LEN, y2: outP.y,
        'class': 'cg-wire',
      });
      wireLayer.appendChild(outStub);
      addWireHit(hitLayer, outStub, outputId);
      labelLayer.appendChild(s('text', {
        x: outP.x + PIN_LEN + 8, y: outP.y + 5,
        'class': 'cg-label cg-output-label',
        'data-output': '1',
      }, 'Out'));
    }

    // ═══ SOP WIRING ═══

    // ── Compute per-signal fan-out (how many product gates tap each signal) ──
    const signalFanOut = {};
    productGates.forEach(g => {
      g.inputs.forEach(id => {
        signalFanOut[id] = (signalFanOut[id] || 0) + 1;
      });
    });

    const jDone = {};
    function addJunction(x, yy, nodeId, toId) {
      const k = x.toFixed(1) + ',' + yy.toFixed(1);
      if (!jDone[k]) {
        const dot = s('circle', {
          cx: x, cy: yy, r: 3, 'class': 'cg-junction',
          'data-node': nodeId,
          'data-to': toId != null ? String(toId) : '',
        });
        jDone[k] = dot;
        juncLayer.appendChild(dot);
      } else if (toId != null) {
        const prev = jDone[k].getAttribute('data-to');
        jDone[k].setAttribute('data-to', prev ? prev + ' ' + toId : String(toId));
      }
    }

    // ── Wire: input → inverter ──
    inverters.forEach(inv => {
      const invPins = pins[inv.id];
      const srcNode = nodeMap[inv.inputs[0]];
      const srcPins = pins[srcNode.id];
      if (!invPins || !srcPins) return;
      const srcOut = srcPins.outputPin;
      const invIn = invPins.inputPins[0];
      // Check if the direct signal also has a bus (real fan-out at this point)
      const v = variables.find(vv => vv.inputId === srcNode.id);
      const hasFanOut = v && v.needsDirect;
      if (Math.abs(srcOut.y - invIn.y) < 1) {
        const w = s('path', {
          d: `M ${srcOut.x},${srcOut.y} L ${invIn.x},${invIn.y}`,
          'class': 'cg-wire',
          'data-from': srcNode.id, 'data-to': inv.id,
        });
        wireLayer.appendChild(w);
        addWireHit(hitLayer, w, srcNode.id, inv.id);
      } else {
        const dropX = invIn.x - 10;
        const w = s('path', {
          d: `M ${srcOut.x},${srcOut.y} L ${dropX},${srcOut.y} L ${dropX},${invIn.y} L ${invIn.x},${invIn.y}`,
          'class': 'cg-wire',
          'data-from': srcNode.id, 'data-to': inv.id,
        });
        wireLayer.appendChild(w);
        addWireHit(hitLayer, w, srcNode.id, inv.id);
        if (hasFanOut) {
          addJunction(dropX, srcOut.y, srcNode.id, inv.id);
        }
      }
    });

    // ── Sort each gate's inputs by bus Y so top pin → topmost bus ──
    // This prevents tap crossings WITHIN a single gate's column.
    productGates.forEach(g => {
      g.inputs.sort((a, b) => (signalY[a] || 0) - (signalY[b] || 0));
    });

    // ── Compute tap X positions and rightmost tap per signal ──
    // Each product gate gi gets a tap column at TAP_LEFT + gi * STAGGER. Within a column,
    // taps whose vertical runs would share the line get their own x: taps running down
    // step left from the column the lower they start, taps running up step right the
    // lower they start, which keeps them from crossing each other.
    let maxSameDir = 1;
    const tapXOf = {};  // `${gateId}:${pinIndex}` → x
    productGates.forEach((gate, gi) => {
      const baseX = numProd <= 1 ? (TAP_LEFT + TAP_RIGHT) / 2 : TAP_LEFT + gi * STAGGER;
      const gPins = pins[gate.id];
      const down = [], up = [];
      gate.inputs.forEach((inputId, pi) => {
        const pin = gPins && gPins.inputPins[pi];
        const busY = signalY[inputId];
        if (!pin || busY === undefined) return;
        if (pin.y > busY + 0.5) down.push(pi);
        else if (pin.y < busY - 0.5) up.push(pi);
      });
      maxSameDir = Math.max(maxSameDir, down.length, up.length);
      gate._tapBase = baseX; gate._down = down; gate._up = up;
    });
    const TAP_DX = numProd > 1 ? Math.min(TAP_GAP, (STAGGER - 10) / Math.max(1, maxSameDir - 1)) : TAP_GAP;
    productGates.forEach(gate => {
      gate.inputs.forEach((_, pi) => { tapXOf[gate.id + ':' + pi] = gate._tapBase; });
      gate._down.forEach((pi, r) => { tapXOf[gate.id + ':' + pi] = gate._tapBase - (gate._down.length - 1 - r) * TAP_DX + (gate._down.length - 1) * TAP_DX; });
      gate._up.forEach((pi, r) => { tapXOf[gate.id + ':' + pi] = gate._tapBase + r * TAP_DX; });
    });
    const signalMaxTapX = {};  // signalId → max tap X
    productGates.forEach(gate => {
      gate.inputs.forEach((inputId, pi) => {
        const tapX = tapXOf[gate.id + ':' + pi];
        const prev = signalMaxTapX[inputId] || 0;
        if (tapX > prev) signalMaxTapX[inputId] = tapX;
      });
    });

    // ── Horizontal signal buses (end at rightmost tap, not fixed width) ──
    const busLines = {};

    variables.forEach(v => {
      if (v.needsDirect) {
        const srcPins = pins[v.inputId];
        const busY = signalY[v.inputId];
        const startX = srcPins.outputPin.x;
        const endX = signalMaxTapX[v.inputId] || startX;
        const bus = s('line', {
          x1: startX, y1: busY, x2: endX, y2: busY,
          'class': 'cg-wire', 'data-node': v.inputId, 'data-bus': v.inputId,
        });
        wireLayer.appendChild(bus);
        addWireHit(hitLayer, bus, v.inputId);
        busLines[v.inputId] = { y: busY, startX, endX };
      }
      if (v.needsInverted && v.inverterId) {
        const invPins = pins[v.inverterId];
        if (!invPins) return;
        const busY = signalY[v.inverterId];
        const startX = invPins.outputPin.x;
        const endX = signalMaxTapX[v.inverterId] || startX;
        const bus = s('line', {
          x1: startX, y1: busY, x2: endX, y2: busY,
          'class': 'cg-wire', 'data-node': v.inverterId, 'data-bus': v.inverterId,
        });
        wireLayer.appendChild(bus);
        addWireHit(hitLayer, bus, v.inverterId);
        busLines[v.inverterId] = { y: busY, startX, endX };
      }
    });

    // ── Vertical taps: bus → product gate input pins ──
    productGates.forEach((gate, gi) => {
      const gPins = pins[gate.id];
      if (!gPins) return;

      gate.inputs.forEach((inputId, pi) => {
        const bus = busLines[inputId];
        if (!bus) return;
        const inputPin = gPins.inputPins[pi];
        if (!inputPin) return;
        const tapX = tapXOf[gate.id + ':' + pi];

        const busY = bus.y;

        let d = `M ${tapX},${busY} L ${tapX},${inputPin.y} L ${inputPin.x},${inputPin.y}`;
        const tap = s('path', {
          d, 'class': 'cg-wire',
          'data-from': inputId, 'data-to': gate.id,
        });
        wireLayer.appendChild(tap);
        addWireHit(hitLayer, tap, inputId, gate.id);

        if (signalFanOut[inputId] >= 2) {
          addJunction(tapX, busY, inputId, gate.id);
        }
      });
    });

    // ── Product → collector connections (standard SOP only) ──
    // Assign OR pins by vertical position: topmost AND → top OR pin.
    // This eliminates output wire crossings.
    if (isStandard) {
      const collPins = pins[outNode.id];
      if (collPins) {
        // Each bend gets its own x so no two run along the same line: wires running
        // down step right the higher they start, wires running up step right the lower
        // they start, so they do not cross either
        const bendX = {};
        const downs = [], ups = [];
        productGates.forEach((gate, gi) => {
          const gp = pins[gate.id], tp = collPins.inputPins[gi];
          if (!gp || !tp) return;
          if (tp.y > gp.outputPin.y + 0.5) downs.push(gi); else if (tp.y < gp.outputPin.y - 0.5) ups.push(gi);
        });
        const fx = pins[productGates[0].id].outputPin.x, cx = collPins.inputPins[0].x;
        const span = Math.max(downs.length, ups.length);
        const dx = span > 1 ? Math.min(8, (cx - fx - 16) / (span - 1)) : 0;
        const x0 = (fx + cx) / 2 - (span - 1) * dx / 2;
        downs.forEach((gi, r) => { bendX[gi] = x0 + (downs.length - 1 - r) * dx; });
        ups.forEach((gi, r) => { bendX[gi] = x0 + r * dx; });
        productGates.forEach((gate, gi) => {
          const gPins = pins[gate.id];
          if (!gPins) return;
          const fromP = gPins.outputPin;
          // gi-th product gate (sorted top-to-bottom) → gi-th OR pin (top-to-bottom)
          const toP = collPins.inputPins[gi];
          if (!toP) return;

          if (Math.abs(fromP.y - toP.y) < 1) {
            const w = s('path', {
              d: `M ${fromP.x},${fromP.y} L ${toP.x},${toP.y}`,
              'class': 'cg-wire',
              'data-from': gate.id, 'data-to': outNode.id,
            });
            wireLayer.appendChild(w);
            addWireHit(hitLayer, w, gate.id, outNode.id);
          } else {
            const midX = bendX[gi] !== undefined ? bendX[gi] : (fromP.x + toP.x) / 2;
            const w = s('path', {
              d: `M ${fromP.x},${fromP.y} L ${midX},${fromP.y} L ${midX},${toP.y} L ${toP.x},${toP.y}`,
              'class': 'cg-wire',
              'data-from': gate.id, 'data-to': outNode.id,
            });
            wireLayer.appendChild(w);
            addWireHit(hitLayer, w, gate.id, outNode.id);
          }
        });
      }
    }

    root._circuit = circuit;
    root._pins = pins;
    return root;
  }

  /* ═══════════════════════════════════════════════════════
     Signals: node values and the longest path
     ═══════════════════════════════════════════════════════ */

  // Value of every node for one input assignment. env maps an input name to 0 or 1;
  // the constant inputs "0" and "1" carry their own value.
  function evaluateNodes(circuit, env) {
    const val = {}, byId = {};
    circuit.nodes.forEach(n => { byId[n.id] = n; });
    function v(id) {
      if (id in val) return val[id];
      const n = byId[id];
      let out;
      if (n.type === 'INPUT') out = (n.name === '0' || n.name === '1') ? +n.name : (env[n.name] ? 1 : 0);
      else {
        const ins = n.inputs.map(v);
        const and = ins.every(x => x), or = ins.some(x => x), par = ins.reduce((a, x) => a ^ x, 0);
        out = { NOT: ins[0] ? 0 : 1, AND: +and, NAND: +!and, OR: +or, NOR: +!or, XOR: par, XNOR: par ^ 1 }[n.type];
      }
      return (val[id] = out);
    }
    circuit.nodes.forEach(n => v(n.id));
    return val;
  }

  // The longest input-to-output path, counted in gates (unit delay: every gate, inverters
  // included, is one delay). Returns { ids: [input, gate, ..., output], delays, paths }
  // where paths counts how many input-to-output paths share that length.
  function criticalPath(circuit) {
    const byId = {};
    circuit.nodes.forEach(n => { byId[n.id] = n; });
    const count = {};
    function paths(id) {
      if (id in count) return count[id];
      const n = byId[id];
      if (n.type === 'INPUT') return (count[id] = 1);
      return (count[id] = n.inputs.filter(i => byId[i].depth === n.depth - 1).reduce((s, i) => s + paths(i), 0));
    }
    const ids = [];
    let cur = byId[circuit.outputId];
    while (cur) {
      ids.unshift(cur.id);
      if (cur.type === 'INPUT') break;
      cur = byId[cur.inputs.find(i => byId[i].depth === cur.depth - 1)];
    }
    return { ids, delays: byId[circuit.outputId].depth, paths: paths(circuit.outputId) };
  }

  // The wires in a rendered diagram that carry node id's signal. The output stub has
  // no data attributes; it carries the output node's signal.
  function wiresOf(svgEl, circuit, id) {
    const list = Array.from(svgEl.querySelectorAll('.cg-wire[data-from="' + id + '"], .cg-wire[data-node="' + id + '"]'));
    if (id === circuit.outputId) {
      svgEl.querySelectorAll('.cg-wire:not([data-from]):not([data-node])').forEach(w => list.push(w));
    }
    return list;
  }

  function fitDiagram(svg, onFit) {
    if (!svg) return;
    const w = +svg.getAttribute('width');
    if (!w) return;
    const maxScale = w < 360 ? 1.45 : 1.25;
    svg.style.width = '100%';
    svg.style.height = 'auto';
    svg.style.maxWidth = Math.round(w * maxScale) + 'px';
    svg.style.minWidth = Math.round(w * 0.75) + 'px';
    if (typeof onFit === 'function') onFit();
  }

  /* ── Export (reads live CSS tokens and preserves active overlays) ── */
  function getExportStyles() {
    var cs = getComputedStyle(document.body);
    var tok = function (name, fb) { return (cs.getPropertyValue(name) || '').trim() || fb; };
    var d1 = tok('--d1', '#2B5CBD'), d2 = tok('--d2', '#744ABA'), d3 = tok('--d3', '#1F6E68');
    var d4 = tok('--d4', '#A9395F'), d5 = tok('--d5', '#356F26'), d6 = tok('--d6', '#8E5228');
    var well = tok('--well', '#F0EBE1'), borderStrong = tok('--border-strong', '#8A8070'), ink = tok('--ink', '#1E1B17');
    return '<style>'
      + '.cg-gate-body{fill:none;stroke-width:2;stroke-linejoin:round}'
      + '.cg-gate-and .cg-gate-body,.cg-gate-and .cg-bubble{stroke:' + d1 + '}'
      + '.cg-gate-nand .cg-gate-body,.cg-gate-nand .cg-bubble{stroke:' + d2 + '}'
      + '.cg-gate-or .cg-gate-body,.cg-gate-or .cg-bubble{stroke:' + d5 + '}'
      + '.cg-gate-nor .cg-gate-body,.cg-gate-nor .cg-bubble{stroke:' + d4 + '}'
      + '.cg-gate-not .cg-gate-body,.cg-gate-not .cg-bubble{stroke:' + d6 + '}'
      + '.cg-gate-xor .cg-gate-body,.cg-gate-xor .cg-bubble{stroke:' + d3 + '}'
      + '.cg-gate-xnor .cg-gate-body,.cg-gate-xnor .cg-bubble{stroke:' + d2 + '}'
      + '.cg-bubble{fill:' + well + ';stroke-width:2}'
      + '.cg-wire{fill:none;stroke:' + borderStrong + ';stroke-width:2;stroke-linecap:round}'
      + '.cg-junction{fill:' + borderStrong + '}'
      + '.cg-label{font-family:system-ui,sans-serif;fill:' + ink + '}'
      + '.cg-input-label{font-size:14px;font-weight:600;font-family:monospace;fill:' + ink + '}'
      + '.cg-output-label{font-size:14px;font-weight:600;fill:' + ink + '}'
      + '.cg-gate-text{font-size:10px;font-weight:600}'
      + '.cg-sim .cg-wire.cg-hi{stroke:' + d1 + ';stroke-width:2.5}'
      + '.cg-sim .cg-input-label.cg-hi{fill:' + d1 + '}'
      + '.cg-critview .cg-gate:not(.cg-crit),.cg-critview .cg-wire:not(.cg-crit),.cg-critview .cg-junction,.cg-critview .cg-label:not(.cg-crit){opacity:.25}'
      + '.cg-critview .cg-wire.cg-crit{stroke:' + ink + ';stroke-width:2.5}'
      + '.cg-critview .cg-gate.cg-crit .cg-gate-body{stroke-width:3}'
      + '.cg-sim.cg-critview .cg-wire.cg-hi.cg-crit{stroke:' + d1 + ';stroke-width:2.75}'
      + 'svg{background:' + well + '}'
      + '</style>';
  }

  function exportSVG(svg) {
    if (!svg) return;
    var clone = svg.cloneNode(true);
    clone.insertAdjacentHTML('afterbegin', getExportStyles());
    var blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'circuit.svg'; a.click(); URL.revokeObjectURL(a.href);
  }

  function exportPNG(svg) {
    if (!svg) return;
    var clone = svg.cloneNode(true);
    clone.insertAdjacentHTML('afterbegin', getExportStyles());
    var svgStr = new XMLSerializer().serializeToString(clone);
    var img = new Image();
    img.onload = function() {
      var c = document.createElement('canvas'); c.width = img.width * 2; c.height = img.height * 2;
      var ctx = c.getContext('2d'); ctx.scale(2, 2); ctx.drawImage(img, 0, 0);
      c.toBlob(function(blob) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'circuit.png'; a.click(); URL.revokeObjectURL(a.href); });
    };
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgStr)));
  }

  /* ── Public API ── */
  window.Circuit = {
    build: build,
    render: render,
    interact: interact,
    astToExpr: astToExpr,
    hideTooltip: _hideTooltip,
    evaluateNodes: evaluateNodes,
    criticalPath: criticalPath,
    wiresOf: wiresOf,
    fitDiagram: fitDiagram,
    exportSVG: exportSVG,
    exportPNG: exportPNG,
  };
})();