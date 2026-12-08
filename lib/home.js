/* Front page: the bio length slider, the three views of the page
   (index.html, README.md, peter.sv) and the coffee chat email link. */
(function () {
  'use strict';

  var MAVSENTRY = 'https://sites.google.com/view/mavsentry/home';

  // One message, five lengths. Each level says the same thing in more words.
  var BIO = [
    "I'm Peter. I love building useful tools, in hardware and in software.",

    "I'm Peter, a computer engineering student at UT Arlington. I love building useful tools: FPGA scripts my classmates use, a money app, and the <a href=\"/tools/\">tools on this site</a>.",

    "I'm Peter, a computer engineering student at UT Arlington, graduating in May 2027. I love building useful tools. Some are hardware: SystemVerilog datapaths, ARM drivers written from the register map, a rover for senior design. Some are software: <a href=\"https://breadmaxxer.com/\">Breadmaxxer</a>, a money app for people paid in tips, and the <a href=\"/tools/\">tools on this site</a>.",

    "I'm Peter, a computer engineering student at UT Arlington, graduating in May 2027. I love building useful tools, and I don't much mind which side of the hardware line they land on. In hardware: pipelined adders and multipliers in SystemVerilog, timed in Quartus; drivers for a TM4C123 written from the register map instead of the vendor library; and <a href=\"" + MAVSENTRY + "\">MavSentry</a>, a rover my senior design team taught to drive itself. In software: <a href=\"https://breadmaxxer.com/\">Breadmaxxer</a>, a money app for people paid in tips, and the <a href=\"/tools/\">tools on this site</a>, which started because a diagram I can step through teaches me more than one I can only read.",

    "I'm Peter, a computer engineering student at UT Arlington, graduating in May 2027. I love building useful tools, and I don't much mind which side of the hardware line they land on. In hardware: pipelined adders and multipliers in SystemVerilog, timed in Quartus; drivers for a TM4C123 written from the register map instead of the vendor library; and <a href=\"" + MAVSENTRY + "\">MavSentry</a>, a rover my senior design team taught to drive itself with ROS 2 and a Jetson. In software: <a href=\"https://breadmaxxer.com/\">Breadmaxxer</a>, a money app for people paid in tips; <a href=\"/vokun/\">Vokun</a>, a package bundle manager for Arch Linux; and the <a href=\"/tools/\">tools on this site</a>, which started because a diagram I can step through teaches me more than one I can only read. The best part is when they get used: over 20 classmates run my Tcl scripts to get from Quartus to a programmed board. Outside class I'm lead valet at a hotel, a member of ACM and NSBE, and I spent a year as a student advocate for CAHSI. I'm looking for hardware, FPGA and embedded roles. If that's you, <a href=\"#contact\">let's get coffee</a>."
  ];
  var LEVEL_NAMES = ['Shortest', 'Short', 'Medium', 'Long', 'Longest'];

  // The address is joined only when someone asks for it, so it never sits in the page source.
  function address() { return ['pxm4277', ['mavs', 'uta', 'edu'].join('.')].join(String.fromCharCode(64)); }

  var range = document.getElementById('lengthRange');
  var count = document.getElementById('lengthCount');
  var bio = document.getElementById('bio');
  var src = document.getElementById('view-src');
  var pageView = document.getElementById('view-page');
  var lengthBox = document.getElementById('length');
  if (!range || !bio || !src) return;

  var view = 'page';
  var level = 2;

  function plain(html) { var d = document.createElement('div'); d.innerHTML = html; return d.textContent; }
  function words(html) { return plain(html).trim().split(/\s+/).length; }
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
    out.push('', h('h', '## Coffee chat?'), '');
    out.push("I'm happy to talk FPGAs, embedded work, internships or coursework.");
    out.push('Email is the best way to reach me: ' + mdLink('email me', '#contact') + '.');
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
    out.push('  ' + k('input  logic') + ' coffee_chat,  ' + c('// ') + link('#contact', c('email me')));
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
    var w = words(html);
    count.textContent = w + ' words';
    range.setAttribute('aria-valuetext', LEVEL_NAMES[level] + ', ' + w + ' words');
    if (view === 'md') src.innerHTML = '<pre class="src-md">' + renderMd() + '</pre>';
    else if (view === 'sv') src.innerHTML = '<pre class="src-sv">' + renderSv() + '</pre>';
  }

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.view-tabs [role="tab"]'));
  function setView(v, focus) {
    view = v;
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-view') === v;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    pageView.hidden = v !== 'page';
    src.hidden = v === 'page';
    if (v !== 'page') src.setAttribute('aria-labelledby', 'tab-' + v);
    document.body.classList.toggle('view-src', v !== 'page');
    // The slider sits under the bio on the page, and above the source in the other views
    if (v === 'page') bio.parentNode.insertBefore(lengthBox, bio.nextSibling);
    else src.parentNode.insertBefore(lengthBox, src);
    render();
    try { localStorage.setItem('homeView', v); } catch (e) {}
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { setView(t.getAttribute('data-view')); });
    t.addEventListener('keydown', function (e) {
      var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
      if (j === null) return;
      e.preventDefault();
      setView(tabs[(j + tabs.length) % tabs.length].getAttribute('data-view'), true);
    });
  });

  range.addEventListener('input', function () {
    level = +range.value;
    render();
    try { localStorage.setItem('bioLevel', String(level)); } catch (e) {}
  });

  // Coffee chat: open the mail app, or copy the address for people without one
  var status = document.querySelector('.contact-status');
  function say(t) { if (status) { status.textContent = t; clearTimeout(say.t); say.t = setTimeout(function () { status.textContent = ''; }, 4000); } }
  document.addEventListener('click', function (e) {
    var m = e.target.closest('[data-mail]');
    if (m) {
      e.preventDefault();
      location.href = 'mailto:' + address() + '?subject=' + encodeURIComponent('Coffee chat');
      return;
    }
    if (e.target.closest('[data-mail-copy]')) {
      window.p14mCopy(address()).then(function (ok) { say(ok ? 'Address copied' : "Couldn't copy. Use Email me instead."); });
    }
  });
  // In-page links to #contact from the masthead still scroll there; only the Email links open mail.

  var savedLevel = null, savedView = null;
  try { savedLevel = localStorage.getItem('bioLevel'); savedView = localStorage.getItem('homeView'); } catch (e) {}
  var q = new URLSearchParams(location.search).get('view');
  if (savedLevel !== null && /^[0-4]$/.test(savedLevel)) { level = +savedLevel; range.value = savedLevel; }
  if (q === 'md' || q === 'sv' || q === 'page') savedView = q;
  setView(savedView === 'md' || savedView === 'sv' ? savedView : 'page');
})();
