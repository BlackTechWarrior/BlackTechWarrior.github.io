/* Front page: the bio length slider, and "Change view" in the menu, which
   cycles the page between its normal look, README.md and peter.sv. */
(function () {
  'use strict';

  
  // One message, five lengths. The short end adds sentences; the long end rewrites it as a fuller pitch.
  var BIO = [
    "I'm Peter. I build useful things.",

    "I'm Peter. I build useful things in hardware and software, and I study computer engineering at UT Arlington.",

    "I'm Peter. I build useful things in hardware and software, and I study computer engineering at UT Arlington. I'm happiest where the two meet: digital logic, embedded systems and computer architecture.",

    "I'm Peter, a computer engineering student at UT Arlington, and I build useful things. Give me a system I don't understand and I'll take it apart until I do, then build <a href=\"/tools/\">something</a> that makes it make sense for other people too. I'm happiest where hardware meets software: digital logic, embedded systems and computer architecture.",

    "I'm Peter, and I build useful things. I'm studying computer engineering at UT Arlington, but most of what I know came from taking systems apart until they made sense, then building <a href=\"/tools/\">tools</a> that make them make sense for other people too. I do my best work where hardware meets software: digital logic, embedded systems, computer architecture. Next I want to work on hardware that real products depend on: FPGAs, chips, and the software right above them. If that sounds like your team, <a href=\"#contact\">let's talk</a>."
  ];
  var LEVEL_NAMES = ['Shortest', 'Short', 'Medium', 'Long', 'Longest'];


  var range = document.getElementById('lengthRange');
  var bio = document.getElementById('bio');
  var src = document.getElementById('view-src');
  var pageView = document.getElementById('view-page');
  var lengthBox = document.getElementById('length');
  if (!range || !bio || !src) return;

  var view = 'page';
  var level = 2;

  function plain(html) { var d = document.createElement('div'); d.innerHTML = html; return d.textContent; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // Links in the bio as [text, href] pieces, for the source views
  function pieces(html) {
    var d = document.createElement('div'); d.innerHTML = html;
    var out = [];
    d.childNodes.forEach(function (n) {
      if (n.nodeType === 3) out.push({ t: n.textContent });
      else if (n.tagName === 'A') out.push({ t: n.textContent, href: n.getAttribute('href') });
      else out.push({ t: n.textContent });
    });
    return out;
  }
  function rows(id) {
    var list = document.getElementById(id);
    if (!list) return [];
    return Array.prototype.map.call(list.querySelectorAll('li'), function (li) {
      var a = li.querySelector('.row-name');
      return { name: a.textContent, href: a.getAttribute('href'), text: li.querySelector('.row-text').textContent };
    });
  }
  function link(href, inner) {
    if (href === '#contact') return '<a href="#contact" data-mail>' + inner + '</a>';
    return '<a href="' + esc(href) + '">' + inner + '</a>';
  }
  function bare(href) { return href.replace(/^https?:\/\//, '').replace(/\/$/, ''); }

  // ── README.md ──
  function renderMd() {
    var h = function (cls, t) { return '<span class="tk-' + cls + '">' + t + '</span>'; };
    var mdLink = function (text, href) { return link(href, h('p', '[') + esc(text) + h('p', '](') + h('u', esc(href)) + h('p', ')')); };
    var out = [];
    out.push(h('h', '# Peter Moses'), '');
    out.push(pieces(BIO[level]).map(function (p) { return p.href ? mdLink(p.t, p.href) : esc(p.t); }).join(''), '');
    out.push(h('p', '- ') + mdLink('GitHub', 'https://github.com/BlackTechWarrior'));
    out.push(h('p', '- ') + mdLink('LinkedIn', 'https://linkedin.com/in/petamos'));
    out.push(h('p', '- ') + mdLink('Resume', '/resume/'));
    out.push(h('p', '- ') + mdLink('Email', '#contact'), '');
    out.push(h('h', '## Projects'), '');
    rows('projectRows').forEach(function (r) { out.push(h('p', '- **') + mdLink(r.name, r.href) + h('p', '**') + ': ' + esc(r.text)); });
    out.push('', h('h', '## Tools'), '');
    rows('toolRows').forEach(function (r) { out.push(h('p', '- ') + mdLink(r.name, r.href) + ': ' + esc(r.text)); });
    out.push('', h('h', '## Contact'), '');
    out.push("I'm always up for a good conversation. " + mdLink('Email', '#contact'));
    return out.join('\n');
  }

  // ── peter.sv ──
  function renderSv() {
    var k = function (t) { return '<span class="tk-k">' + t + '</span>'; };
    var c = function (t) { return '<span class="tk-c">' + t + '</span>'; };
    var n = function (t) { return '<span class="tk-n">' + t + '</span>'; };
    var str = function (text, href) {
      var inner = '<span class="tk-s">"' + esc(text) + '"</span>';
      return href ? link(href, inner) : inner;
    };
    var bioLines = plain(BIO[level]);
    var bioLinks = pieces(BIO[level]).filter(function (p) { return p.href; });
    var out = [];
    out.push(c('// peter.sv: this page, as a module'), '');
    out.push(k('module') + ' peter_moses #(');
    out.push('  ' + k('parameter string') + ' SCHOOL    = ' + str('UT Arlington') + ',');
    out.push('  ' + k('parameter string') + ' MAJOR     = ' + str('Computer engineering') + ',');
    out.push('  ' + k('parameter int') + '    GRAD_YEAR = ' + n('2027'));
    out.push(') (');
    out.push('  ' + k('input  logic') + ' conversation,  ' + c('// always up for one: ') + link('#contact', c('email')));
    out.push('  ' + k('output logic') + ' hardware');
    out.push(');', '');
    out.push('  ' + c('/* ' + esc(bioLines) + ' */'));
    if (bioLinks.length) {
      out.push('  ' + c('// see:') + ' ' + bioLinks.map(function (p) { return link(p.href, c(esc(p.t))); }).join(c(', ')));
    }
    out.push('');
    out.push('  ' + k('localparam string') + ' GITHUB   = ' + str('github.com/BlackTechWarrior', 'https://github.com/BlackTechWarrior') + ';');
    out.push('  ' + k('localparam string') + ' LINKEDIN = ' + str('linkedin.com/in/petamos', 'https://linkedin.com/in/petamos') + ';');
    out.push('  ' + k('localparam string') + ' RESUME   = ' + str('/resume/', '/resume/') + ';', '');
    var pr = rows('projectRows');
    out.push('  ' + k('typedef struct') + ' { ' + k('string') + ' name, url, about; } project_t;');
    out.push('  ' + k('localparam') + ' project_t PROJECTS [' + n(String(pr.length)) + '] = \'{');
    pr.forEach(function (r, i) {
      out.push('    \'{' + str(r.name) + ', ' + str(bare(r.href), r.href) + ', ' + str(r.text) + '}' + (i < pr.length - 1 ? ',' : ''));
    });
    out.push('  };', '');
    var tl = rows('toolRows');
    out.push('  ' + c('// Interactive tools for digital logic, computer arithmetic, caches and order books'));
    out.push('  ' + k('localparam string') + ' TOOLS [' + n(String(tl.length)) + '] = \'{');
    tl.forEach(function (r, i) {
      out.push('    ' + str(r.href, r.href) + (i < tl.length - 1 ? ',' : '') + '  ' + c('// ' + esc(r.name)));
    });
    out.push('  };', '');
    out.push('  ' + k('assign') + ' hardware = ' + n("1'b1") + ';');
    out.push(k('endmodule'));
    return out.join('\n');
  }

  function render() {
    var html = BIO[level];
    bio.innerHTML = html;
    range.setAttribute('aria-valuetext', LEVEL_NAMES[level]);
    if (view === 'md') src.innerHTML = '<pre class="src-md">' + renderMd() + '</pre>';
    else if (view === 'sv') src.innerHTML = '<pre class="src-sv">' + renderSv() + '</pre>';
  }

  var VIEWS = ['page', 'md', 'sv'];
  var VIEW_NAMES = { page: 'Page', md: 'README.md', sv: 'peter.sv' };
  var viewNote = null;
  function setView(v) {
    view = v;
    pageView.hidden = v !== 'page';
    src.hidden = v === 'page';
    document.body.classList.toggle('view-src', v !== 'page');
    // The slider sits under the bio on the page, and above the source in the other views
    if (v === 'page') bio.parentNode.insertBefore(lengthBox, bio.nextSibling);
    else src.parentNode.insertBefore(lengthBox, src);
    if (viewNote) viewNote.textContent = VIEW_NAMES[v];
    render();
    try { localStorage.setItem('homeView', v); } catch (e) {}
  }
  // "Change view" lives in the menu, next to the theme switch
  var controls = document.getElementById('blindControls');
  if (controls) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-t view-btn';
    btn.textContent = 'Change view';
    viewNote = document.createElement('span');
    viewNote.className = 'view-note';
    viewNote.setAttribute('aria-live', 'polite');
    controls.appendChild(btn);
    controls.appendChild(viewNote);
    btn.addEventListener('click', function () {
      setView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]);
      if (window.p14mCloseMenu) window.p14mCloseMenu();
      window.scrollTo(0, 0);
    });
  }

  function levelOf(v) { return Math.min(4, Math.round(v / 25)); }
  range.addEventListener('input', function () {
    var next = levelOf(+range.value);
    if (next === level) return;
    level = next;
    render();
    try { localStorage.setItem('bioLevel', String(level)); } catch (e) {}
  });

  var savedLevel = null, savedView = null;
  try { savedLevel = localStorage.getItem('bioLevel'); savedView = localStorage.getItem('homeView'); } catch (e) {}
  var q = new URLSearchParams(location.search).get('view');
  if (savedLevel !== null && /^[0-4]$/.test(savedLevel)) { level = +savedLevel; range.value = String(level * 25); }
  if (q === 'md' || q === 'sv' || q === 'page') savedView = q;
  setView(savedView === 'md' || savedView === 'sv' ? savedView : 'page');
})();
