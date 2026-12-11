/* Site search: Ctrl/Cmd+K or / anywhere, or the search button in the menu.
   It reads notation first (Σm(...), boolean expressions, Verilog and hex literals, "11 * 13") and offers to
   open the right tool with that input loaded; then matches tools, Learn topics and pages, forgiving typos
   (one or two letters off, swapped letters) and plain-language intent ("simplify boolean", "half precision").
   lib/site.js loads this file the first time search opens. */
(function () {
  'use strict';

  var TOOLS = [
    { t: 'K-Map generator', u: '/kmap/', d: 'Karnaugh map solver for 2 to 6 variables',
      k: 'kmap karnaugh map solver simplify minimize minimise boolean algebra sop pos sum of products product of sums minterm maxterm truth table dont care' },
    { t: 'CircuitGen', u: '/circuitgen/', d: 'Boolean expression to gate-level circuit',
      k: 'circuit gate gates schematic diagram draw logic and or not nand nor xor netlist' },
    { t: 'State machines', u: '/fsm/', d: 'Moore and Mealy state machine designer',
      k: 'fsm finite state machine moore mealy sequence detector transition encoding one hot gray flip flop' },
    { t: 'Adders', u: '/adders/', d: 'Ripple carry, carry lookahead, carry select, carry save',
      k: 'adder add addition sum carry ripple rca lookahead cla select save csa critical path gate delay' },
    { t: 'Multipliers', u: '/multipliers/', d: 'Shift-and-add, Booth, array and Wallace tree',
      k: 'multiplier multiply multiplication product booth wallace tree array shift add partial products' },
    { t: 'Bits', u: '/bits/', d: 'Bit manipulation and base conversion',
      k: 'bits bit manipulation bitwise convert conversion hex hexadecimal binary decimal octal mask shift twos complement signed unsigned and or xor not' },
    { t: 'Floating point', u: '/float/', d: 'IEEE 754 encode and decode in 16, 32 and 64 bits',
      k: 'float floating point ieee 754 half single double precision fp16 fp32 fp64 mantissa significand exponent bias subnormal nan infinity' },
    { t: 'Cache simulator', u: '/cache/', d: 'Direct-mapped, set-associative and fully associative caches',
      k: 'cache memory hit miss rate lru fifo replacement direct mapped set associative tag index offset thrashing locality' },
    { t: 'Order book', u: '/orderbook/', d: 'Limit order book and matching engine',
      k: 'order book limit market bid ask spread matching engine exchange trading iceberg price time priority' },
  ];
  var PAGES = [
    { t: 'Home', u: '/', d: 'Peter Moses', k: 'home about peter moses contact' },
    { t: 'All tools', u: '/tools/', d: 'Every tool on the site', k: 'tools list all' },
    { t: 'Learn', u: '/learn/', d: 'Articles on digital design and architecture', k: 'learn articles topics guide tutorial' },
    { t: 'Resume', u: '/resume/', d: 'Resume and PDF', k: 'resume cv pdf experience' },
    // Projects, as listed on the home page
    { t: 'Breadmaxxer', kind: 'Project', u: 'https://breadmaxxer.com/', d: 'Money tracker for people who work for tips', k: 'project projects app money tips tracker budget shifts spending goals bank sync bread' },
    { t: 'Vokun', kind: 'Project', u: '/vokun/', d: 'Package bundle manager for Arch Linux', k: 'project projects arch linux package bundle manager pacman toml dotfiles install' },
    { t: 'Calscript', kind: 'Project', u: 'https://github.com/BlackTechWarrior/cpparser', d: 'C++17 command-line calculator', k: 'project projects calculator c++ cpp cli parser shunting yard cpparser' },
    // Email: the address is never in the page; choosing this copies it (site.js joins it on demand)
    { t: 'Email', kind: 'Copy', u: 'copy:email', d: 'Copy my email address', k: 'email mail contact address reach message hire talk' },
    { t: 'GitHub', kind: 'Link', u: 'https://github.com/BlackTechWarrior', d: 'Code and projects', k: 'github code source repos repositories' },
    { t: 'LinkedIn', kind: 'Link', u: 'https://linkedin.com/in/petamos', d: 'Profile', k: 'linkedin profile' },
  ];
  var STOP = ' a an the to of in on for and or how do does i is it what whats a my me with into from can you please show open use using want need get make find ';

  var learn = null;
  function loadLearn() {
    if (learn) return Promise.resolve(learn);
    return fetch('/lib/search-index.json').then(function (r) { return r.json(); })
      .then(function (j) { learn = j; return j; }, function () { learn = []; return learn; });
  }

  /* ── Matching ── */
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function words(s) { return norm(s).split(' ').filter(Boolean); }
  // Damerau-Levenshtein (optimal string alignment): a swap of two letters counts as one edit
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) {
      var best = Infinity;
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        if (d[i][j] < best) best = d[i][j];
      }
      if (best > max) return max + 1;
    }
    return d[a.length][b.length];
  }
  function wordScore(q, w) {
    if (q === w) return 1;
    if (q.length >= 2 && w.indexOf(q) === 0) return 0.9 - Math.min(0.2, (w.length - q.length) * 0.02);
    if (q.length >= 3 && w.indexOf(q) > 0) return 0.55;
    if (q.length >= 4) {
      var max = q.length >= 7 ? 2 : 1;
      var e = dist(q, w, max);
      if (e <= max) return e === 1 ? 0.75 : 0.55;
      // a typo in a word that's still being typed: compare against the start of the word
      if (w.length > q.length) { e = dist(q, w.slice(0, q.length), max); if (e <= max) return 0.6; }
    }
    return 0;
  }
  function prep(item) {
    if (!item._w) item._w = [[words(item.t), 3], [words(item.k || ''), 2], [words(item.d || ''), 1]];
    return item._w;
  }
  function score(item, qw, qn) {
    var fields = prep(item), total = 0, missed = 0;
    for (var i = 0; i < qw.length; i++) {
      var best = 0;
      for (var f = 0; f < fields.length; f++) {
        var ws = fields[f][0], wt = fields[f][1];
        for (var k = 0; k < ws.length; k++) { var s = wordScore(qw[i], ws[k]) * wt; if (s > best) best = s; }
      }
      if (best === 0) missed++;
      total += best;
    }
    if (total === 0) return 0;
    var t = norm(item.t);
    if (t === qn) total += 4; else if (t.indexOf(qn) === 0) total += 2;
    return total * (missed ? Math.pow(0.45, missed) : 1);
  }

  /* ── Notation: what the input already is ── */
  function verilog(t) { return window.P14M && P14M.normalizeLiteral ? P14M.normalizeLiteral(t) : t; }
  function widthFor(n) { n = Math.abs(n); return n < 256 ? 8 : n < 65536 ? 16 : 32; }
  function actions(raw) {
    var t = raw.trim(), out = [];
    if (!t) return out;
    // Σm / ΠM notation
    var tn = t.replace(/\\(sum|prod)/g, '$1').replace(/\s+/g, ' ');
    var fn = /^(?:\w+\s*\(([^)]*)\)\s*=\s*)?/.exec(tn), rest = tn.slice(fn[0].length);
    var m = /^(Σ|∑|sum|Π|∏|prod)?\s*(m|M)?\s*\(([\d,\s\-]*)\)\s*(?:\+\s*(?:d|dc|D|DC|X)\s*\(([\d,\s\-]*)\))?\s*$/.exec(rest);
    if (m && (m[1] || m[2])) {
      var maxt = /^(Π|∏|prod)$/.test(m[1] || '') || (!m[1] && m[2] === 'M');
      var nums = ((m[3] || '') + ',' + (m[4] || '')).match(/\d+/g) || ['0'];
      var top = Math.max.apply(null, nums.map(Number)), n = 2;
      while ((1 << n) <= top && n < 6) n++;
      var vars = fn[1] ? fn[1].replace(/\s/g, '') : 'ABCDEF'.slice(0, n).split('').join(',');
      var q = 'vars=' + vars + (maxt ? '&max=' : '&m=') + encodeURIComponent(m[3].replace(/\s/g, '')) + (m[4] ? '&d=' + encodeURIComponent(m[4].replace(/\s/g, '')) : '');
      out.push({ t: 'Open ' + t + ' in K-Map', d: 'Map, groups and minimized form', u: '/kmap/?' + q, a: 1 });
      return out;
    }
    var lit = verilog(t);
    // Two numbers added or multiplied
    var op = /^(-?(?:0x[0-9a-f]+|0b[01]+|\d+))\s*([+*×x])\s*(-?(?:0x[0-9a-f]+|0b[01]+|\d+))$/i.exec(lit);
    if (op) {
      var A = Number(op[1]), B = Number(op[3]), w = widthFor(Math.max(Math.abs(A), Math.abs(B)));
      if (op[2] === '+') out.push({ t: 'Add ' + op[1] + ' + ' + op[3] + ' in Adders', d: 'Every adder, carry by carry', u: '/adders/?a=' + A + '&b=' + B + '&bits=' + w, a: 1 });
      else out.push({ t: 'Multiply ' + op[1] + ' × ' + op[3] + ' in Multipliers', d: 'Partial products and each architecture', u: '/multipliers/?a=' + A + '&b=' + B + '&bits=' + Math.min(w, 16), a: 1 });
      out.push({ t: 'Evaluate ' + lit + ' in Bits', d: 'Result in every base', u: '/bits/?expr=' + encodeURIComponent(lit.replace(/[×x]/g, '*')), a: 1 });
      return out;
    }
    // A single number
    if (/^-?(0x[0-9a-f]+|0b[01]+|0o[0-7]+|\d+)$/i.test(lit)) {
      var v = Number(lit.replace(/^-?0o/i, function (p) { return p[0] === '-' ? '-0o' : '0o'; }));
      var neg = lit[0] === '-';
      if (neg) v = -Number(lit.slice(1));
      out.push({ t: 'Open ' + lit + ' in Bits', d: 'Binary, hex, signed and unsigned', u: '/bits/?a=' + encodeURIComponent(lit) + '&bits=' + widthFor(v), a: 1 });
      var hx = /^0x([0-9a-f]+)$/i.exec(lit);
      if (hx && (hx[1].length === 4 || hx[1].length === 8)) {
        var fw = hx[1].length === 4 ? 16 : 32;
        out.push({ t: 'Decode ' + lit + ' as a ' + (fw === 16 ? 'half' : 'single') + '-precision float', d: 'Sign, exponent and mantissa', u: '/float/?mode=decode&hex=' + lit + '&w=' + fw, a: 1 });
      } else if (!hx && !/^-?0[bo]/i.test(lit)) {
        out.push({ t: 'Encode ' + lit + ' as a float', d: 'IEEE 754 bits', u: '/float/?v=' + encodeURIComponent(lit), a: 1 });
      }
      return out;
    }
    // A decimal or scientific number
    if (/^-?(\d+\.\d*|\.\d+|\d+(\.\d*)?e-?\d+)$/i.test(t)) {
      out.push({ t: 'Encode ' + t + ' as a float', d: 'IEEE 754 bits in 16, 32 and 64', u: '/float/?v=' + encodeURIComponent(t), a: 1 });
      return out;
    }
    // A bitwise expression with numbers or the variables A and B
    if (/(<<|>>|&|\||\^|~)/.test(lit) && /^[\sA-Ba-b0-9xXa-fA-F()<>&|^~+\-*\/%]+$/.test(lit) && /\d/.test(lit)) {
      out.push({ t: 'Evaluate ' + lit + ' in Bits', d: 'Result in every base', u: '/bits/?expr=' + encodeURIComponent(lit), a: 1 });
      return out;
    }
    // A boolean expression in single-letter variables
    // single-letter variables with operators, and no ordinary words (two lowercase letters in a row)
    if (/^[A-Za-z\s'’!~¬()+*·&|^⊕01]+$/.test(t) && /[+*·&|^'’!~¬⊕]/.test(t) && !/[a-z]{2}/.test(t) && !/[A-Z]{2,}[a-z]/.test(t)) {
      var letters = (t.match(/[A-Za-z]/g) || []).map(function (c) { return c.toUpperCase(); });
      letters = letters.filter(function (c, i) { return letters.indexOf(c) === i; }).sort();
      if (letters.length >= 1 && letters.length <= 6) {
        var e = t.replace(/’/g, "'");
        out.push({ t: 'Simplify ' + e + ' in K-Map', d: 'Minimized SOP and POS with steps', u: '/kmap/?vars=' + letters.join(',') + '&expr=' + encodeURIComponent(e), a: 1 });
        out.push({ t: 'Draw ' + e + ' in CircuitGen', d: 'Gate-level circuit', u: '/circuitgen/?expr=' + encodeURIComponent(e), a: 1 });
      }
    }
    return out;
  }

  function search(raw) {
    var acts = actions(raw);
    var qw = words(raw).filter(function (w) { return STOP.indexOf(' ' + w + ' ') < 0; });
    if (!qw.length) qw = words(raw);
    var qn = norm(raw);
    var found = [];
    if (qw.length && !acts.length) {   // notation already says where to go; word matches on it are noise
      [[TOOLS, 'Tool'], [PAGES, 'Page'], [learn || [], 'Learn']].forEach(function (g) {
        g[0].forEach(function (it) {
          var s = score(it, qw, qn);
          if (s > 0) found.push({ it: it, s: s * (g[1] === 'Tool' ? 1.15 : 1), kind: it.kind || g[1] });
        });
      });
      found.sort(function (a, b) { return b.s - a.s; });
      if (found.length) { var cut = found[0].s * 0.3; found = found.filter(function (f) { return f.s >= cut; }); }
    }
    return { acts: acts, found: found.slice(0, 8) };
  }

  /* ── The box ── */
  var dlg, input, list, items = [], active = 0, zeroTimer = 0, lastZero = '';
  var ICON = '<svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"/></svg>';
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'search-dlg';
    dlg.setAttribute('aria-label', 'Search');
    dlg.innerHTML =
      '<div class="search-field">' + ICON +
      '<input type="text" role="combobox" aria-expanded="true" aria-controls="search-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" ' +
      'placeholder="Search, or type a problem">' +
      '<kbd>Esc</kbd></div><ul class="search-list" id="search-list" role="listbox" aria-label="Results"></ul>' +
      '<p class="search-hint"><span>Type a tool or topic, or a number, expression or minterm list to open it in the right tool. For example:</span> <button type="button">simplify boolean</button> <button type="button">Σm(0,2,5,7)</button> <button type="button">8\'hA5</button> <button type="button">11 * 13</button> <button type="button">half precision</button></p>';
    document.body.appendChild(dlg);
    input = dlg.querySelector('input');
    list = dlg.querySelector('.search-list');
    input.addEventListener('input', render);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!items.length) return;
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        mark();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (items[active]) go(items[active].u, e.metaKey || e.ctrlKey);
      }
    });
    list.addEventListener('click', function (e) {
      var li = e.target.closest('[data-i]');
      if (li) { e.preventDefault(); active = +li.getAttribute('data-i'); mark(); go(items[active].u, e.metaKey || e.ctrlKey); }
    });
    list.addEventListener('mousemove', function (e) {
      var li = e.target.closest('[data-i]');
      if (li && +li.getAttribute('data-i') !== active) { active = +li.getAttribute('data-i'); mark(); }
    });
    dlg.querySelector('.search-hint').addEventListener('click', function (e) {
      if (e.target.tagName !== 'BUTTON') return;
      input.value = e.target.textContent; render(); input.focus();
    });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });   // a click outside the box
  }
  function searchKind(it) {
    if (!it) return 'none';
    if (it.a) return 'expression';
    if (it._kind === 'Tool') return 'tool';
    if (it._kind === 'Learn') return 'topic';
    return 'page';
  }
  function go(u, newTab) {
    clearTimeout(zeroTimer);
    var q = input && input.value ? input.value.trim() : '';
    if (q && window.P14M && P14M.track) {
      var it = items[active];
      var payload = { kind: searchKind(it), results_count: items.length, target: u.split('?')[0] };
      if (!it || !it.a) payload.search_term = q.slice(0, 60);
      P14M.track('search', payload);
    }
    if (u === 'copy:email') {
      if (window.P14M && P14M.track) P14M.track('contact_click', { target: 'email_copy' });
      var li = list.querySelector('[aria-selected="true"] .sr-d');
      window.p14mCopy(window.P14M.mailAddress()).then(function (ok) {
        if (li) li.textContent = ok ? 'Copied to your clipboard' : "Couldn't copy. Use the Contact link on the home page.";
        if (ok) setTimeout(function () { dlg.close(); }, 900);
      });
      return;
    }
    if (newTab) { window.open(u, '_blank', 'noopener'); return; }
    dlg.close();
    location.href = u;
  }
  function mark() {
    Array.prototype.forEach.call(list.children, function (li) {
      var on = +li.getAttribute('data-i') === active;
      li.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) { input.setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' }); }
    });
  }
  function render() {
    var raw = input.value, r = search(raw), html = '', i = 0;
    items = [];
    dlg.classList.toggle('has-query', !!raw.trim());
    function row(it, kind) {
      it._kind = kind;
      items.push(it);
      html += '<li role="option" id="sr-' + i + '" data-i="' + i + '"' + (it.a ? ' class="is-action"' : '') + '><span class="sr-t">' + esc(it.t) + '</span>' +
        (it.d ? '<span class="sr-d">' + esc(it.d) + '</span>' : '') + '<span class="sr-k">' + kind + '</span></li>';
      i++;
    }
    r.acts.forEach(function (a) { row(a, 'Open'); });
    r.found.forEach(function (f) { row(f.it, f.kind); });
    if (raw.trim() && !items.length) html = '<li class="sr-none" role="presentation">Nothing matches. Try a tool name, a topic, or notation like Σm(1,3,5).</li>';
    clearTimeout(zeroTimer);
    var trimmed = raw.trim();
    if (trimmed.length >= 2 && !items.length) {
      zeroTimer = setTimeout(function () {
        var term = trimmed.slice(0, 60);
        if (term === lastZero) return;
        lastZero = term;
        if (window.P14M && P14M.track) P14M.track('search', { search_term: term, kind: 'none', results_count: 0 });
      }, 900);
    }
    list.innerHTML = html;
    active = 0;
    mark();
  }
  function open() {
    if (!dlg) build();
    loadLearn().then(function () { if (dlg.open && input.value) render(); });
    if (!dlg.open) dlg.showModal();
    input.value = '';
    render();
    input.focus();
  }
  window.P14M = window.P14M || {};
  window.P14M.openSearch = open;
  window.P14M.searchFor = function (q) { return search(q); };   // for checks
})();
