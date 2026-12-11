/* p14m shared chrome: theme toggle, current-page marking, "New" pills.
   Theme class is applied before paint by the inline snippet in each page;
   this file only wires the button and keeps the label honest. */
(function () {
  'use strict';

  function syncToggle() {
    var dark = document.body.classList.contains('dark');
    var btns = document.querySelectorAll('.theme-toggle');
    for (var i = 0; i < btns.length; i++) {
      btns[i].removeAttribute('aria-pressed');
      btns[i].setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
      btns[i].textContent = dark ? 'Light' : 'Dark';
    }
    var sets = document.querySelectorAll('[data-theme-set]');
    for (var j = 0; j < sets.length; j++) {
      sets[j].setAttribute('aria-pressed', (sets[j].getAttribute('data-theme-set') === 'dark') === dark ? 'true' : 'false');
    }
    var meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (meta) meta.setAttribute('content', dark ? '#15130F' : '#F5F1E9');
  }

  window.toggleTheme = function () {
    // The colours cross-fade instead of snapping, where the browser can
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches && !window.__themeVT) {
      window.__themeVT = true;
      var vt = document.startViewTransition(function () { window.toggleTheme(); });
      vt.finished.then(function () { window.__themeVT = false; }, function () { window.__themeVT = false; });
      return;
    }
    var body = document.body;
    var dark = !body.classList.contains('dark');
    body.classList.toggle('dark', dark);
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) {}
    syncToggle();
    if (window.P14M && P14M.track) P14M.track('ui_toggle', { what: 'theme', value: dark ? 'dark' : 'light' });
    document.dispatchEvent(new CustomEvent('themechange', { detail: { dark: dark } }));
  };

  // Sun and moon buttons: each sets its theme
  function initThemeSwitch() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-theme-set]');
      if (!b) return;
      var wantDark = b.getAttribute('data-theme-set') === 'dark';
      if (wantDark !== document.body.classList.contains('dark')) window.toggleTheme();
    });
  }

  // Personal pages: the masthead name folds to its initials once the page scrolls
  function initMasthead() {
    // Personal pages fold the name; tool pages on phones draw a hairline under their top bar
    if (!document.querySelector('.masthead, .top-bar')) return;
    var on = false;
    function check() {
      var next = window.scrollY > 24;
      if (next !== on) { on = next; document.body.classList.toggle('is-scrolled', on); }
    }
    // Each word winds back into its capital letter by letter, so every letter carries its place
    // from the word's end (--i, folding order) and from its capital (--j, unfolding order)
    function splitMark() {
      var rests = document.querySelectorAll('.mark-rest:not(.mark-split)');
      for (var r = 0; r < rests.length; r++) {
        var text = rests[r].textContent, n = text.length;
        rests[r].textContent = '';
        for (var k = 0; k < n; k++) {
          var ch = document.createElement('span');
          ch.className = 'mark-ch';
          ch.textContent = text[k];
          ch.style.cssText = '--i:' + (n - 1 - k) + ';--j:' + k;
          rests[r].appendChild(ch);
        }
        rests[r].style.setProperty('--n', n);
        rests[r].classList.add('mark-split');
      }
    }
    splitMark();
    function measureMark() {
      var rests = document.querySelectorAll('.mark-rest');
      if (!rests.length) return;
      var range = document.createRange();
      for (var i = 0; i < rests.length; i++) {
        range.selectNodeContents(rests[i]);
        var w = Math.max(Math.ceil(range.getBoundingClientRect().width), rests[i].scrollWidth);
        if (w > 0) rests[i].style.setProperty('--mark-w', w + 'px');
      }
    }
    measureMark();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureMark);
    window.addEventListener('scroll', check, { passive: true });
    check();
    // Fold only animates in answer to scrolling, never on load
    requestAnimationFrame(function () { requestAnimationFrame(function () { document.body.classList.add('mark-ready'); }); });
  }

  function markCurrent() {
    var path = location.pathname.replace(/index\.html$/, '');
    var links = document.querySelectorAll('.tool-strip a, .site-links a, .app-nav a, .masthead-links a, .blind-links a, .site-footer-meta a');
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href');
      if (!href || href.indexOf('#') !== -1) continue;
      var target = href;
      if (target && target === path) links[i].setAttribute('aria-current', 'page');
    }
    var cur = document.querySelector('.tool-strip a[aria-current="page"]');
    if (cur && cur.scrollIntoView) {
      try { cur.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {}
    }
  }

  // <el data-new-until="YYYY-MM-DD"> gets a "New" pill through the end of that day
  function markNew(root) {
    var els = (root || document).querySelectorAll('[data-new-until]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var until = new Date(el.getAttribute('data-new-until') + 'T23:59:59');
      if (!(Date.now() <= until.getTime()) || el.querySelector('.new-pill')) continue;
      var pill = document.createElement('span');
      pill.className = 'new-pill';
      pill.textContent = 'New';
      el.appendChild(pill);
    }
  }
  window.p14mMarkNew = markNew;

  // Three separate bars so CSS can fold them into an X when the menu opens (see .mb-bar in shared.css)
  var ICON_BURGER = '<svg viewBox="0 0 256 256" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="16">' +
    '<path class="mb-bar mb-top" d="M40 64h176"/><path class="mb-bar mb-mid" d="M40 128h176"/><path class="mb-bar mb-bot" d="M40 192h176"/></g></svg>';
  // A check that draws itself in, shown for a moment after a successful copy
  var ICON_CHECK = '<svg viewBox="0 0 256 256" aria-hidden="true"><path class="ck-draw" pathLength="1" d="M40 144l56 56L224 72" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="16"/></svg>';
  window.p14mCheckIcon = ICON_CHECK;
  var THEME_SWITCH = '<div class="theme-switch" role="group" aria-label="Colour theme">' +
    '<button type="button" data-theme-set="light" aria-label="Light theme" title="Light"><svg viewBox="0 0 256 256" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="16"><circle cx="128" cy="128" r="56"/><path d="M128 40V16M64 64 48 48M64 192l-16 16M192 64l16-16M192 192l16 16M40 128H16M128 216v24M216 128h24"/></g></svg></button>' +
    '<button type="button" data-theme-set="dark" aria-label="Dark theme" title="Dark"><svg viewBox="0 0 256 256" aria-hidden="true"><path d="M108.11 28.11A96.09 96.09 0 0 0 227.89 147.89 96 96 0 1 1 108.11 28.11Z" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="16"/></svg></button></div>';

  // Personal pages: the menu is a blind that drops from under the masthead
  function buildSiteMenu() {
    if (!document.querySelector('.masthead') || document.getElementById('siteMenu')) return;
    var home = location.pathname === '/' || location.pathname === '/index.html';
    var h = home ? '' : '/';
    var el = document.createElement('div');
    el.className = 'blind';
    el.id = 'siteMenu';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Menu');
    el.innerHTML =
      '<div class="blind-inner">' +
        '<nav aria-label="Site"><ul class="blind-links">' +
          '<li><a href="' + h + '#projects">Projects</a></li>' +
          '<li><a href="/tools/">Tools</a></li>' +
          '<li><a href="/learn/">Learn</a></li>' +
          '<li><a href="/resume/">Resume</a></li>' +
          '<li><a href="' + h + '#contact">Contact</a></li>' +
        '</ul></nav>' +
        '<div class="blind-row" id="blindControls">' +
          '<ul class="blind-social">' +
            '<li><a href="https://github.com/BlackTechWarrior" rel="me">GitHub</a></li>' +
            '<li><a href="https://linkedin.com/in/petamos" rel="me">LinkedIn</a></li>' +
            '<li><a href="' + h + '#contact" data-mail>Email</a></li>' +
          '</ul>' + THEME_SWITCH +
        '</div>' +
      '</div>' +
      '<div class="blind-handle" aria-hidden="true"></div>';
    var scrim = document.createElement('div');
    scrim.className = 'nav-scrim';
    var mast = document.querySelector('.masthead');
    mast.parentNode.insertBefore(el, mast.nextSibling);
    el.parentNode.insertBefore(scrim, el.nextSibling);
  }

  // One behaviour for both menus: the personal blind and the tool drawer (a blind on narrow screens)
  function initNav() {
    var btn = document.querySelector('.menu-btn, .nav-toggle');
    if (!btn) return;
    var panel = document.getElementById(btn.getAttribute('aria-controls'));
    var scrim = document.querySelector('.nav-scrim');
    if (!panel) return;
    var personal = panel.id === 'siteMenu';
    if (!personal && !panel.querySelector('.blind-handle')) {
      var hd = document.createElement('div');
      hd.className = 'blind-handle';
      hd.setAttribute('aria-hidden', 'true');
      panel.appendChild(hd);
    }
    if (btn.classList.contains('menu-btn')) btn.innerHTML = ICON_BURGER;
    var narrow = window.matchMedia('(max-width: 1023px)');
    var isOpen = false;
    function collapsible() { return personal || narrow.matches; }
    function syncInert() {
      if (collapsible() && !isOpen) panel.setAttribute('inert', '');
      else panel.removeAttribute('inert');
    }
    var byKeyboard = false;
    function set(open, returnFocus, fromKeyboard) {
      if (open) byKeyboard = !!fromKeyboard;
      if (open === isOpen) return;
      isOpen = open;
      document.body.classList.toggle('nav-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (btn.classList.contains('menu-btn')) {
        btn.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
      }
      panel.style.transform = '';
      syncInert();
      if (open) {
        // From a keyboard, focus the first link; from a tap or click, focus the menu itself,
        // so no focus ring shows on a link nobody chose
        var first = fromKeyboard ? Array.prototype.filter.call(panel.querySelectorAll('a[href], button'), function (x) { return x.offsetParent !== null; })[0] : panel;
        if (first) first.focus({ preventScroll: true });
      } else if (panel.contains(document.activeElement)) {
        // Hand focus back to the menu button only for keyboard users; after a tap,
        // just let go of focus so no ring is left on the button
        if (returnFocus !== false && (byKeyboard || fromKeyboard)) btn.focus({ preventScroll: true });
        else document.activeElement.blur();
      }
    }
    syncInert();
    window.p14mCloseMenu = function () { set(false, false); };
    if (narrow.addEventListener) narrow.addEventListener('change', function () { if (!personal && !narrow.matches) set(false, false); syncInert(); });
    if (!panel.hasAttribute('tabindex')) panel.setAttribute('tabindex', '-1');
    btn.addEventListener('click', function (e) { set(!isOpen, true, e.detail === 0); });
    if (scrim) scrim.addEventListener('click', function () { set(false); });
    document.addEventListener('keydown', function (e) {
      if (!isOpen) return;
      if (e.key === 'Escape') { set(false, true, true); return; }
      if (e.key !== 'Tab' || !collapsible()) return;
      // keep Tab inside the open menu and its button
      var f = [btn].concat(Array.prototype.slice.call(panel.querySelectorAll('a[href], button:not([disabled]), input')));
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
    // A link inside the menu that stays on this page closes it
    panel.addEventListener('click', function (e) {
      var a = e.target.closest('a[href]');
      if (a && !a.hasAttribute('data-mail') && collapsible()) set(false, false);
    });

    // Swipe up to tuck the blind away. Pulling it down stretches it a little with growing resistance and it
    // springs back on release, like a blind on a spring (at most 48px, which stays hidden under the header bar).
    var y0 = null, dy = 0, t0 = 0, dragging = false;
    function rubber(d) { return 48 * (1 - 1 / (1 + d / 160)); }
    panel.addEventListener('touchstart', function (e) {
      if (!isOpen || !collapsible() || e.touches.length !== 1) return;
      var atEnd = panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 2;
      if (!atEnd && panel.scrollTop > 0 && !e.target.closest('.blind-handle')) { y0 = null; return; }
      y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); dragging = false;
    }, { passive: true });
    panel.addEventListener('touchmove', function (e) {
      if (y0 === null) return;
      var raw = e.touches[0].clientY - y0;
      var atEnd = panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 2;
      // up: only from the end of a scrolling menu; down: only from its top, so scrolling the menu still works
      if (!dragging && ((raw < -6 && (atEnd || e.target.closest('.blind-handle'))) || (raw > 6 && panel.scrollTop <= 0))) {
        dragging = true; panel.classList.add('is-dragging');
      }
      if (!dragging) return;
      dy = raw < 0 ? raw : 0;
      e.preventDefault();
      panel.style.transform = 'translateY(' + (raw < 0 ? raw : rubber(raw)) + 'px)';
    }, { passive: false });
    function end() {
      if (y0 === null) return;
      var fast = dy / Math.max(1, Date.now() - t0) < -0.5;
      panel.classList.remove('is-dragging');
      y0 = null;
      if (dragging && (dy < -60 || fast)) set(false);
      else panel.style.transform = '';
      dragging = false;
    }
    panel.addEventListener('touchend', end);
    panel.addEventListener('touchcancel', end);
  }

  // The tool menu used to hide All tools and Learn behind a "Site links" switch; they now always show.
  // Clear the old remembered choice.
  try { localStorage.removeItem('navSiteLinks'); } catch (e) {}

  // Email: the address is joined only when someone clicks, so it never sits in the page source
  // data-mail="school" is the address on the resume; anything else is the personal one
  function mailAddress(kind) {
    var at = String.fromCharCode(64);
    return kind === 'school'
      ? ['pxm4277', ['mavs', 'uta', 'edu'].join('.')].join(at)
      : ['petermoses' + (800 + 62), ['gmail', 'com'].join('.')].join(at);
  }
  function initMail() {
    document.addEventListener('click', function (e) {
      var m = e.target.closest('[data-mail]');
      if (m) {
        e.preventDefault();
        if (window.P14M && P14M.track) P14M.track('contact_click', { target: 'email' });
        location.href = 'mailto:' + mailAddress(m.getAttribute('data-mail')) + '?subject=' + encodeURIComponent('Hello');
        return;
      }
      var c = e.target.closest('[data-mail-copy]');
      if (c) {
        if (window.P14M && P14M.track) P14M.track('contact_click', { target: 'email_copy' });
        window.p14mCopy(mailAddress(c.getAttribute('data-mail-copy'))).then(function (ok) {
          c.classList.toggle('is-copied', ok);
          if (!c.p14mIcon) c.p14mIcon = c.innerHTML;
          if (ok) c.innerHTML = ICON_CHECK;
          var note = c.parentNode.querySelector('.copy-note');
          if (note) note.textContent = ok ? 'Copied' : "Couldn't copy";
          clearTimeout(c.t);
          c.t = setTimeout(function () { c.classList.remove('is-copied'); if (c.p14mIcon) c.innerHTML = c.p14mIcon; if (note) note.textContent = ''; }, 2000);
        });
      }
    });
    // Print: write the address out only while printing, then take it away again
    var printMail = document.querySelector('[data-mail-print]');
    if (printMail) {
      window.addEventListener('beforeprint', function () { printMail.textContent = mailAddress(printMail.getAttribute('data-mail-print')); });
      window.addEventListener('afterprint', function () { printMail.textContent = ''; });
    }
  }

  // Sliders show their filled part through --fill. Repaint on any change: dragging, the keyboard,
  // and scripts that set .value, min or max (a saved setting restored, a preset loaded).
  var rangeDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  function paintRange(r) {
    var min = +r.min || 0, max = r.max === '' ? 100 : +r.max;
    var pct = max > min ? (r.value - min) / (max - min) * 100 : 0;
    r.style.setProperty('--fill', Math.max(0, Math.min(100, pct)) + '%');
  }
  window.p14mPaintRange = paintRange;
  // Touch: iOS only drags a range when the finger lands on its thumb (ours is 6px wide), and a tap on
  // the track does nothing. Take touches anywhere on the slider: jump to the finger, then follow it.
  // A mostly vertical swipe is left to the page (touch-action: pan-y), so scrolling past still works.
  function touchRange(r) {
    var active = false;
    function setFrom(x) {
      var box = r.getBoundingClientRect();
      var min = parseFloat(r.min || 0), max = parseFloat(r.max || 100), step = parseFloat(r.step) || 1;
      var t = Math.max(0, Math.min(1, (x - box.left) / box.width));
      var v = Math.round((min + t * (max - min)) / step) * step;
      v = Math.max(min, Math.min(max, v));
      if (String(v) !== r.value) { r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); }
    }
    // A tap jumps to the finger; a sideways drag follows it. Nothing moves until the gesture reads as
    // one of those, so a vertical scroll that starts on the slider leaves it alone (it fires pointercancel).
    var startX = 0, down = false, startValue = null;
    r.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch' || r.disabled) return;
      down = true; active = false; startX = e.clientX; startValue = r.value;
    });
    r.addEventListener('pointermove', function (e) {
      if (!down) return;
      if (!active && Math.abs(e.clientX - startX) > 4) {
        active = true;
        try { r.setPointerCapture(e.pointerId); } catch (_) {}
      }
      if (active) setFrom(e.clientX);
    });
    r.addEventListener('pointerup', function (e) {
      if (!down) return;
      down = false;
      if (!active) setFrom(e.clientX);
      active = false;
      r.dispatchEvent(new Event('change', { bubbles: true }));
    });
    // The page took the touch as a scroll. Chrome on Android already moved the slider when the finger
    // landed, so put it back.
    r.addEventListener('pointercancel', function () {
      if (down && !active && startValue !== null && r.value !== startValue) {
        r.value = startValue;
        r.dispatchEvent(new Event('input', { bubbles: true }));
      }
      down = false; active = false;
    });
  }
  function wireRange(r) {
    if (r.p14mRange) return;
    r.p14mRange = true;
    Object.defineProperty(r, 'value', {
      configurable: true,
      get: function () { return rangeDesc.get.call(this); },
      set: function (v) { rangeDesc.set.call(this, v); paintRange(this); }
    });
    r.addEventListener('input', function () { paintRange(r); });
    r.addEventListener('change', function () { paintRange(r); });
    touchRange(r);
    new MutationObserver(function () { paintRange(r); }).observe(r, { attributes: true, attributeFilter: ['min', 'max', 'value', 'step'] });
    paintRange(r);
  }
  function initRanges() {
    Array.prototype.forEach.call(document.querySelectorAll('input[type="range"]'), wireRange);
    // sliders a tool adds later (a panel rendered on demand)
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        Array.prototype.forEach.call(m.addedNodes, function (n) {
          if (n.nodeType !== 1) return;
          if (n.matches && n.matches('input[type="range"]')) wireRange(n);
          if (n.querySelectorAll) Array.prototype.forEach.call(n.querySelectorAll('input[type="range"]'), wireRange);
        });
      });
    }).observe(document.body, { childList: true, subtree: true });
  }

  // Modal explanation sheet: p14mSheet({ title, html, wide, feature, onClose }) opens it; Esc, Close or the backdrop close it.
  // Opening focuses the title (autofocus), not Close: showModal otherwise focuses the first button,
  // and iOS paints a focus ring on it as if the user had tabbed there.
  var sheet = null, sheetOnClose = null;
  window.p14mSheet = function (opts) {
    if (!sheet) {
      sheet = document.createElement('dialog');
      sheet.className = 'sheet';
      sheet.setAttribute('aria-labelledby', 'sheet-title');
      sheet.innerHTML = '<div class="sheet-head"><h2 id="sheet-title" tabindex="-1" autofocus></h2>' +
        '<button class="btn-t" type="button" data-sheet-close>Close</button></div><div class="sheet-body"></div>';
      document.body.appendChild(sheet);
      sheet.querySelector('[data-sheet-close]').addEventListener('click', function () { sheet.close(); });
      sheet.addEventListener('click', function (e) { if (e.target === sheet) sheet.close(); });
      sheet.addEventListener('close', function () {
        var cb = sheetOnClose;
        sheetOnClose = null;
        if (cb) cb();
      });
    }
    sheet.classList.toggle('sheet-wide', !!opts.wide);
    sheet.classList.toggle('sheet-feature', !!opts.feature);
    sheet.querySelector('#sheet-title').textContent = opts.title;
    sheet.querySelector('.sheet-body').innerHTML = opts.html;
    sheet.querySelector('.sheet-body').scrollTop = 0;
    sheetOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;
    if (!sheet.open) sheet.showModal();
  };

  // Auto-convert internal spaces to ", " on any input carrying [data-auto-comma].
  // Trailing spaces stay untouched until a following character is typed; spaces around "-" are left alone.
  function formatCommaList(raw, pos) {
    if (window.TruthTableInput && TruthTableInput.formatCommaList) {
      return TruthTableInput.formatCommaList(raw, pos);
    }
    var s = String(raw || '');
    var p = typeof pos === 'number' ? pos : s.length;
    var re = /([^,\s\-\u2013])([ \t]+)(?=[^,\s\-\u2013])/g;
    var out = '', last = 0, newPos = p, m;
    while ((m = re.exec(s)) !== null) {
      var spStart = m.index + 1, spLen = m[2].length, spEnd = spStart + spLen;
      out += s.slice(last, spStart) + ', ';
      last = spEnd;
      if (p >= spEnd) newPos += 2 - spLen;
      else if (p > spStart) newPos += (spStart + 2) - p;
    }
    if (!last) return { value: s, pos: p, changed: false };
    out += s.slice(last);
    return { value: out, pos: Math.max(0, Math.min(out.length, newPos)), changed: out !== s };
  }
  function initAutoComma() {
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (!el || el.nodeType !== 1 || !el.hasAttribute('data-auto-comma') || e.isComposing) return;
      var pos = typeof el.selectionStart === 'number' ? el.selectionStart : el.value.length;
      var res = formatCommaList(el.value, pos);
      if (!res.changed) return;
      el.value = res.value;
      try { el.setSelectionRange(res.pos, res.pos); } catch (_) {}
    }, true);
  }

  // Time-boxed, non-pestering corner trigger that opens a feature sheet on click.
  // Disappears automatically after opts.until (YYYY-MM-DD) or once dismissed/viewed.
  var ICON_SPARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5 14.3 9.7 21.5 12l-7.2 2.3L12 21.5l-2.3-7.2L2.5 12l7.2-2.3Z"/></svg>';
  var ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6 6 18"/></svg>';
  function whatsNew(opts) {
    if (!opts || !opts.id || !opts.until) return;
    var until = new Date(opts.until + 'T23:59:59');
    if (!(Date.now() <= until.getTime())) return;
    var key = 'p14m.whatsnew.' + opts.id;
    try { if (localStorage.getItem(key)) return; } catch (_) {}
    if (document.querySelector('.wn-corner[data-wn="' + opts.id + '"]')) return;

    var wrap = document.createElement('div');
    wrap.className = 'wn-corner';
    wrap.setAttribute('data-wn', opts.id);
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', opts.pill || "What's new");

    var openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'wn-trigger';
    openBtn.innerHTML = '<span class="wn-spark" aria-hidden="true">' + ICON_SPARK + '</span>' +
      '<span class="wn-label"></span>';
    openBtn.querySelector('.wn-label').textContent = opts.pill || "What's new";

    var dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'wn-dismiss';
    dismissBtn.setAttribute('aria-label', 'Dismiss update notice');
    dismissBtn.title = 'Dismiss';
    dismissBtn.innerHTML = ICON_X;

    function markSeen() {
      try { localStorage.setItem(key, '1'); } catch (_) {}
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }

    openBtn.addEventListener('click', function () {
      if (window.P14M && P14M.track) P14M.track('feature_use', { tool: opts.tool || 'site', feature: 'whatsnew_' + opts.id });
      wrap.hidden = true;
      var body = '';
      if (opts.art) body += '<div class="wn-stage" aria-hidden="true">' + opts.art + '</div>';
      if (opts.eyebrow) body += '<p class="wn-eyebrow">' + opts.eyebrow + '</p>';
      body += '<div class="wn-copy">' + (opts.html || '') + '</div>';
      body += '<div class="wn-actions"><button type="button" class="btn-go" data-wn-ok>' + (opts.actionLabel || 'Got it') + '</button></div>';
      window.p14mSheet({
        title: opts.title || "What's new",
        html: body,
        feature: true,
        onClose: markSeen
      });
      var ok = sheet && sheet.querySelector('[data-wn-ok]');
      if (ok) ok.addEventListener('click', function () { sheet.close(); });
    });
    dismissBtn.addEventListener('click', markSeen);

    wrap.appendChild(openBtn);
    wrap.appendChild(dismissBtn);
    document.body.appendChild(wrap);
  }

  // Clipboard write with a fallback for browsers without (or refusing) the async API.
  // Resolves true when the text was copied, false otherwise.
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    var prev = document.activeElement;
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    if (prev && prev.focus) prev.focus();
    return ok;
  }
  // A copy started by pressing a button with words on it ("Copy link", "Copy") says Copied on that button for a
  // moment, at the same width, instead of a toast. Icon-only copy buttons keep their own notes.
  var pressed = null;
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button');
    pressed = b && b.textContent.trim() ? { b: b, t: Date.now() } : null;
  }, true);
  function sayCopied(b) {
    if (b._copied) clearTimeout(b._copied);
    else { b._label = b.innerHTML; b.style.minWidth = b.getBoundingClientRect().width + 'px'; }
    b.textContent = 'Copied';
    b.classList.add('is-copied');
    b._copied = setTimeout(function () { b.innerHTML = b._label; b.classList.remove('is-copied'); b.style.minWidth = ''; b._copied = 0; }, 1600);
  }
  window.p14mCopy = function (text) {
    text = String(text);
    var from = pressed && Date.now() - pressed.t < 1500 ? pressed.b : null;
    var done = navigator.clipboard && navigator.clipboard.writeText
      ? navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); })
      : Promise.resolve(legacyCopy(text));
    return done.then(function (ok) {
      if (ok && from) { sayCopied(from); window.p14mCopy.shown = true; } else window.p14mCopy.shown = false;
      return ok;
    });
  };

  // First visit: a small note points at the view button (</> on the home page) and says what it does, once
  // Desktop menu: the button in the drawer folds it to a rail and back. Tools and Learn remember
  // their own choice (the page sets the class before it paints, see the inline script).
  function initDock() {
    var btn = document.querySelector('.nav-dock');
    if (!btn) return;
    var part = location.pathname.indexOf('/learn') === 0 ? 'learn' : 'tools';
    function sync() {
      var docked = document.body.classList.contains('nav-docked');
      btn.setAttribute('aria-expanded', docked ? 'false' : 'true');
      btn.setAttribute('aria-label', docked ? 'Expand menu' : 'Collapse menu');
      btn.title = docked ? 'Expand menu' : 'Collapse menu';
    }
    var busy = false;
    function flip() {
      var docked = document.body.classList.toggle('nav-docked');
      try { localStorage.setItem('p14m.nav.' + part, docked ? 'docked' : 'open'); } catch (e) {}
      sync();
    }
    btn.addEventListener('click', function () {
      if (busy) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { flip(); return; }
      // Fade the contents out, change the width, fade them back in, so nothing jumps
      busy = true;
      document.body.classList.add('nav-fading');
      setTimeout(function () {
        flip();
        setTimeout(function () { document.body.classList.remove('nav-fading'); busy = false; btn.focus({ preventScroll: true }); }, 280);
      }, 140);
    });
    sync();
  }
  // Number literals people copy from elsewhere: Verilog sized literals (8'hFF, 4'b1010_0011, 'd12),
  // underscores and C++ digit separators (0xDEAD_BEEF, 0b1010'1100) and grouped bits (1010 1100) become
  // 0x / 0b / decimal on paste into a field marked data-literal. Anything else pastes unchanged.
  function normalizeLiteral(text) {
    var t = text.trim(), out = t;
    out = out.replace(/(?<![\w'])\d*'[sS]?([bBhHdDoO])([0-9a-fA-F_]+)\b/g, function (_, base, digits) {
      var b = base.toLowerCase(), d = digits.replace(/_/g, '');
      return b === 'h' ? '0x' + d.toUpperCase() : b === 'b' ? '0b' + d : b === 'o' ? '0o' + d : String(parseInt(d, 10));
    });
    out = out.replace(/\b0([xXbBoO])([0-9a-fA-F_']+)/g, function (_, p, d) { return '0' + p.toLowerCase() + d.replace(/[_']/g, ''); });
    if (/^[01]{4}([ _][01]{4})+$/.test(out)) out = '0b' + out.replace(/[ _]/g, '');
    return out;
  }
  function initLiterals() {
    document.addEventListener('paste', function (e) {
      var el = e.target;
      if (!el.matches || !el.matches('input[data-literal]')) return;
      var text = (e.clipboardData || window.clipboardData).getData('text');
      var norm = normalizeLiteral(text);
      if (norm === text) return;
      e.preventDefault();
      el.setRangeText(norm, el.selectionStart, el.selectionEnd, 'end');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  // Up and Down step a number field marked data-step by 1 (Shift: 10), keeping its base (0x, 0b or decimal).
  // data-min and data-max clamp; the tool reads the new value from its usual input event.
  function initStep() {
    document.addEventListener('keydown', function (e) {
      if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.altKey || e.ctrlKey || e.metaKey) return;
      var el = e.target;
      if (!el.matches || !el.matches('input[data-step]')) return;
      var v = el.value.trim(), m, base = 10, prefix = '', neg = false, n;
      if ((m = /^0x([0-9a-f]+)$/i.exec(v))) { base = 16; prefix = '0x'; n = parseInt(m[1], 16); }
      else if ((m = /^0b([01]+)$/i.exec(v))) { base = 2; prefix = '0b'; n = parseInt(m[1], 2); }
      else if (/^-?\d*$/.test(v)) { n = v === '' || v === '-' ? 0 : parseInt(v, 10); }
      else return;   // an expression: leave the caret keys alone
      e.preventDefault();
      n += (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1);
      var min = el.getAttribute('data-min'), max = el.getAttribute('data-max');
      if (min !== null) n = Math.max(+min, n);
      if (max !== null) n = Math.min(+max, n);
      if (base !== 10 && n < 0) n = 0;
      var digits = Math.abs(n).toString(base);
      if (base === 16) digits = digits.toUpperCase();
      var width = m ? m[1].length : 0;
      if (base !== 10) digits = digits.padStart(width, '0');
      el.value = (n < 0 ? '-' : '') + prefix + digits;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  // Undo for tools: a tool calls P14M.history.push(restore) before a change, with a function that puts back
  // the state from before it. Ctrl/Cmd+Z undoes the last one, unless a text field has focus (it keeps its own undo).
  var undoStack = [];
  var history = {
    push: function (restore) { undoStack.push(restore); if (undoStack.length > 100) undoStack.shift(); },
    clear: function () { undoStack.length = 0; }
  };
  function initUndo() {
    document.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
      var a = document.activeElement;
      if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'range')) return;
      var restore = undoStack.pop();
      if (!restore) return;
      e.preventDefault();
      restore();
      document.dispatchEvent(new Event('p14m:changed'));
      say('Undone');
    });
  }
  var sayEl = null;
  function say(msg) {
    if (!sayEl) {
      sayEl = document.createElement('div');
      sayEl.className = 'sr-only'; sayEl.setAttribute('role', 'status');
      document.body.appendChild(sayEl);
    }
    sayEl.textContent = ''; setTimeout(function () { sayEl.textContent = msg; }, 30);
  }
  // Reset is muted while the tool is as it opens. A tool passes isClean (true when there's nothing to reset);
  // without one, any change inside the page counts and pressing Reset clears it.
  function watchReset(isClean) {
    var btn = document.getElementById('resetBtn');
    if (!btn) return;
    // Opened from a link with inputs filled counts as something to reset. Read the address the page was opened
    // at: some tools (State machines) write their state into the address as they load.
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    var dirty = /\?./.test(nav && nav.name ? nav.name : location.search);
    var update = function () { btn.disabled = isClean ? !!isClean() : !dirty; };
    var later = function (e) {
      if (e && e.target && e.target.closest) {
        if (e.target.closest('#resetBtn')) { dirty = false; setTimeout(update, 0); return; }
        if (e.target.closest('dialog, .app-nav, .top-bar, .masthead, .site-footer')) return;
        if (e.type === 'click' && !e.target.closest('button, td, [role="button"], [data-rove-item], input, select')) return;
        dirty = true;
      }
      setTimeout(update, 0);
    };
    ['input', 'change', 'click', 'keyup'].forEach(function (t) { document.addEventListener(t, later, true); });
    document.addEventListener('p14m:changed', later);
    window.addEventListener('load', function () { setTimeout(update, 50); });
    update();
  }

  // The sticky masthead's height, for things that stick under it (Tools group headings)
  function initMastheadHeight() {
    var m = document.querySelector('.masthead');
    if (!m) return;
    var set = function () { document.documentElement.style.setProperty('--masthead-h', m.offsetHeight + 'px'); };
    set();
    if (window.ResizeObserver) new ResizeObserver(set).observe(m);
  }

  window.P14M = window.P14M || {};
  window.P14M.watchReset = watchReset;
  window.P14M.mailAddress = mailAddress;
  window.P14M.history = history;
  window.P14M.normalizeLiteral = normalizeLiteral;

  // Numbers that roll: an element marked data-roll animates only the characters that changed, up when the
  // value grew and down when it shrank. Tools redraw their readouts, so the last text is kept per key
  // (data-roll plus the nearest data-roll-scope or data-var-idx), not per element.
  var rolled = {}, rolling = false;
  function rollKey(el) {
    var scope = el.closest('[data-roll-scope], [data-var-idx]');
    return (scope ? (scope.getAttribute('data-roll-scope') || scope.getAttribute('data-var-idx')) : '') + ':' + el.getAttribute('data-roll');
  }
  function rollOne(el) {
    var key = rollKey(el), text = el.textContent, prev = rolled[key];
    rolled[key] = text;
    if (prev === undefined || prev === text || el.children.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;   // markup inside (an overflow highlight) stays as written
    var num = function (t) { var v = parseFloat(t.replace(/^0x/i, '')); return /^0x/i.test(t) ? parseInt(t, 16) : v; };
    var up = num(text) >= num(prev);
    var right = !/[.e]/i.test(text + prev);   // integers line up from the right, decimals from the left
    var pad = Math.max(text.length, prev.length);
    var a = right ? prev.padStart(pad) : prev.padEnd(pad), b = right ? text.padStart(pad) : text.padEnd(pad);
    var html = '', start = right ? pad - text.length : 0;
    for (var i = start; i < start + text.length; i++) {
      var ch = b[i].replace(/&/g, '&amp;').replace(/</g, '&lt;');
      html += a[i] !== b[i] ? '<span class="roll ' + (up ? 'roll-up' : 'roll-down') + '">' + ch + '</span>' : ch;
    }
    rolling = true; el.innerHTML = html; rolling = false;
  }
  function initRoll() {
    var scan = function (n) {
      if (n.nodeType !== 1) n = n.parentElement;
      if (!n) return;
      var own = n.closest('[data-roll]');
      if (own) return rollOne(own);
      Array.prototype.forEach.call(n.querySelectorAll('[data-roll]'), rollOne);
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-roll]'), function (el) { rolled[rollKey(el)] = el.textContent; });
    new MutationObserver(function (muts) {
      if (rolling) return;
      var seen = [];
      muts.forEach(function (m) {
        var t = m.type === 'characterData' ? m.target.parentElement : m.target;
        if (t && seen.indexOf(t) < 0) { seen.push(t); scan(t); }
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  // PM's amber dot blinks once, like a status light, whenever the site copies something to the clipboard
  function initCopyBlink() {
    function blink() {
      Array.prototype.forEach.call(document.querySelectorAll('.wordmark-bit'), function (d) {
        d.classList.remove('blink'); void d.offsetWidth; d.classList.add('blink');
      });
    }
    var cb = navigator.clipboard;
    if (cb && cb.writeText) {
      var orig = cb.writeText.bind(cb);
      try { cb.writeText = function (t) { var p = orig(t); p.then(blink, function () {}); return p; }; } catch (e) {}
    }
    document.addEventListener('copy', function () { setTimeout(blink, 0); });
  }

  // Links that open a tool with something loaded: ?a=11&b=13&bits=8 and so on. A field marked data-param="a"
  // takes ?a=, a button marked data-param="bits" data-param-value="16" is pressed when ?bits=16, and once
  // everything is filled the controls named by the fields' data-param-then are pressed, once each.
  function initParams() {
    if (!location.search || !document.querySelector('[data-param]')) return;
    var q = new URLSearchParams(location.search.replace(/\+/g, '%2B'));
    var then = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-param][data-param-value]'), function (b) {
      if (q.get(b.getAttribute('data-param')) === b.getAttribute('data-param-value')) b.click();
    });
    Array.prototype.forEach.call(document.querySelectorAll('input[data-param], select[data-param], textarea[data-param]'), function (el) {
      var k = el.getAttribute('data-param');
      if (!q.has(k)) return;
      el.value = q.get(k);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      var t = el.getAttribute('data-param-then');
      if (t && then.indexOf(t) < 0) then.push(t);
    });
    then.forEach(function (sel) { var b = document.querySelector(sel); if (b) b.click(); });
  }

  // Search: Ctrl/Cmd+K or / anywhere; a search button at the top of the tool menu and in the phone top bar.
  // lib/search.js loads the first time search opens.
  var searchLoading = null;
  function openSearch() {
    if (window.P14M && P14M.openSearch) return P14M.openSearch();
    if (!searchLoading) searchLoading = new Promise(function (res) {
      var sc = document.createElement('script'); sc.src = '/lib/search.js'; sc.onload = res; document.head.appendChild(sc);
    });
    searchLoading.then(function () { P14M.openSearch(); });
  }
  function initSearch() {
    var mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    var glass = '<svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"/></svg>';
    var head = document.querySelector('.app-nav .nav-head');
    if (head) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'nav-search'; b.setAttribute('aria-label', 'Search'); b.title = 'Search (' + (mac ? '⌘K' : 'Ctrl K') + ')';
      b.innerHTML = glass + '<span class="nav-search-label">Search</span><kbd>' + (mac ? '⌘K' : 'Ctrl K') + '</kbd>';
      head.appendChild(b);   // inside the head, so the folded menu stacks it in the same column as the fold button
      b.addEventListener('click', openSearch);
    }
    // Personal pages: a search icon in the masthead, before the view and menu buttons, styled like them
    var mbar = document.querySelector('.masthead-bar');
    if (mbar) {
      var ms = document.createElement('button');
      ms.type = 'button'; ms.className = 'icon-btn search-btn'; ms.setAttribute('aria-label', 'Search'); ms.title = 'Search (' + (mac ? '⌘K' : 'Ctrl K') + ')'; ms.innerHTML = glass;
      mbar.insertBefore(ms, mbar.querySelector('.icon-btn, .menu-btn'));
      ms.addEventListener('click', openSearch);
    }
    var bar = document.querySelector('.top-bar .menu-btn');
    if (bar) {
      var t = document.createElement('button');
      t.type = 'button'; t.className = 'top-search'; t.setAttribute('aria-label', 'Search'); t.innerHTML = glass;
      bar.parentNode.insertBefore(t, bar);
      t.addEventListener('click', openSearch);
    }
    document.addEventListener('keydown', function (e) {
      var a = document.activeElement, typing = a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
      else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openSearch(); }
    });
  }

  // Keyboard for rows and grids of clickable cells (bits, K-map cells). A container marked
  // data-rove="key" is one Tab stop; arrow keys move between its [data-rove-item] cells, Home and
  // End jump to the ends, Enter or Space clicks. data-rove-grid adds up and down by position.
  // Tools redraw cells on click, so focus goes back to the same cell in the redrawn container.
  function initRove() {
    var last = {};
    function items(c) { return Array.prototype.slice.call(c.querySelectorAll('[data-rove-item]')); }
    function prep(c) {
      var list = items(c);
      if (!list.length) return;
      var i = Math.min(last[c.getAttribute('data-rove')] || 0, list.length - 1);
      list.forEach(function (el, j) {
        el.tabIndex = j === i ? 0 : -1;
        if (!/^(BUTTON|A|INPUT)$/.test(el.tagName) && !el.hasAttribute('role')) el.setAttribute('role', 'button');
      });
    }
    function prepIn(n) {
      if (n.nodeType !== 1) return;
      if (n.matches('[data-rove]')) prep(n);
      else if (n.closest && n.closest('[data-rove]')) prep(n.closest('[data-rove]'));
      Array.prototype.forEach.call(n.querySelectorAll('[data-rove]'), prep);
    }
    prepIn(document.body);
    new MutationObserver(function (muts) {
      muts.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, prepIn); });
    }).observe(document.body, { childList: true, subtree: true });
    function focusAt(key, i) {
      var c = document.querySelector('[data-rove="' + key + '"]');
      if (!c) return;
      last[key] = i;
      prep(c);
      var el = items(c)[i];
      if (el) el.focus();
    }
    document.addEventListener('focusin', function (e) {
      var it = e.target.closest && e.target.closest('[data-rove-item]');
      if (!it) return;
      var c = it.closest('[data-rove]');
      var i = items(c).indexOf(it);
      if (last[c.getAttribute('data-rove')] !== i) { last[c.getAttribute('data-rove')] = i; prep(c); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var it = e.target.closest && e.target.closest('[data-rove-item]');
      if (!it) return;
      var c = it.closest('[data-rove]'), key = c.getAttribute('data-rove');
      var list = items(c), i = list.indexOf(it), next = -1;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        it.click();
        // the click may have redrawn the cells: find the same one again
        if (!document.body.contains(it)) focusAt(key, i);
        return;
      }
      if (e.key === 'ArrowRight') next = i + 1;
      else if (e.key === 'ArrowLeft') next = i - 1;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = list.length - 1;
      else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && c.hasAttribute('data-rove-grid')) {
        // the nearest cell in the row above or below, by position on screen
        var r = it.getBoundingClientRect(), cx = r.left + r.width / 2, down = e.key === 'ArrowDown', best = Infinity;
        list.forEach(function (el, j) {
          var b = el.getBoundingClientRect();
          var dy = down ? b.top - r.bottom : r.top - b.bottom;
          if (dy < -2) return;
          var score = dy * 4 + Math.abs(b.left + b.width / 2 - cx);
          if (score < best) { best = score; next = j; }
        });
      } else return;
      if (next < 0 || next >= list.length) return;
      e.preventDefault();
      focusAt(key, next);
    });
  }

  // Back to top on long personal pages (<body data-to-top>); Learn makes its own
  // The printed resume uses its own font: fetch it once the page is idle so Print and the PDF script find it ready
  function initPrintFont() {
    if (!document.querySelector('.cv') || !document.fonts || !document.fonts.load) return;
    var go = function () { document.fonts.load('400 10pt "Resume Sans"'); document.fonts.load('700 10pt "Resume Sans"'); };
    if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 2000 }); else setTimeout(go, 1000);
  }

  function initToTop() {
    if (!document.body.hasAttribute('data-to-top') || document.querySelector('.to-top')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'to-top';
    b.setAttribute('aria-label', 'Back to top');
    b.title = 'Back to top';
    b.innerHTML = '<svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M205.66,117.66a8,8,0,0,1-11.32,0L136,59.31V216a8,8,0,0,1-16,0V59.31L61.66,117.66a8,8,0,0,1-11.32-11.32l72-72a8,8,0,0,1,11.32,0l72,72A8,8,0,0,1,205.66,117.66Z"/></svg>';
    b.hidden = true;
    document.body.appendChild(b);
    var raf = 0;
    function sync() { raf = 0; b.hidden = window.scrollY < window.innerHeight * 1.5; }
    window.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(sync); }, { passive: true });
    b.addEventListener('click', function (e) {
      var smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      var h1 = document.querySelector('h1');
      // From a keyboard, the heading takes focus so Tab carries on from the top
      if (h1 && e.detail === 0) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
      else b.blur();
    });
    sync();
  }
  function initViewTip() {
    if (!document.getElementById('viewBtn')) return;
    var KEY = 'p14m.tip.view';
    try { if (localStorage.getItem(KEY)) return; } catch (e) { return; }
    var tip = null, sw = null, timer = 0;
    function visibleSwitch() {
      var all = document.querySelectorAll('#viewBtn');
      for (var i = 0; i < all.length; i++) {
        var r = all[i].getBoundingClientRect();
        if (r.width && r.height && r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(all[i]).visibility !== 'hidden') return all[i];
      }
      return null;
    }
    function place() {
      var r = sw.getBoundingClientRect();
      var w = tip.offsetWidth, h = tip.offsetHeight, gap = 12, cx = r.left + r.width / 2;
      var left = Math.max(12, Math.min(cx - 28, innerWidth - w - 12));
      var below = r.bottom + gap + h <= innerHeight - 8;
      tip.style.left = left + 'px';
      tip.style.top = (below ? r.bottom + gap : r.top - gap - h) + 'px';
      tip.style.setProperty('--arrow-x', Math.max(14, Math.min(cx - left, w - 14)) + 'px');
      tip.classList.toggle('coach-below', below);
      tip.classList.toggle('coach-above', !below);
    }
    function hide() { if (tip) { tip.remove(); tip = null; sw = null; } }
    // Seen for good: remember it and stop every listener, so nothing can bring the note back
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      hide();
      clearTimeout(timer);
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
      document.removeEventListener('pointerdown', onAct, true);
      document.removeEventListener('keydown', onAct, true);
      removeEventListener('resize', later);
      removeEventListener('scroll', onScroll, true);
      mo.disconnect();
    }
    // The visitor did something while the note was up
    function onAct() { if (tip) finish(); }
    function check() {
      if (done) return;
      var now = visibleSwitch();
      if (tip && now !== sw) hide();
      if (tip) { place(); return; }
      if (!now) return;
      sw = now;
      tip = document.createElement('div');
      tip.className = 'coach';
      tip.setAttribute('role', 'note');
      tip.textContent = (matchMedia('(hover: hover)').matches ? 'Click' : 'Tap') + ' here to change how this page looks.';
      document.body.appendChild(tip);
      place();
    }
    // Menus slide open, and phone browsers resize as their address bar hides: measure once things settle
    function later() { if (done) return; clearTimeout(timer); timer = setTimeout(check, 450); }
    function onScroll() { if (tip) check(); }
    // Using the button at all means the visitor has found it
    document.getElementById('viewBtn').addEventListener('click', finish);
    document.addEventListener('pointerdown', onAct, true);
    document.addEventListener('keydown', onAct, true);
    var mo = new MutationObserver(later);
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    addEventListener('resize', later);
    addEventListener('scroll', onScroll, { passive: true, capture: true });
    later();
  }

  // "Send feedback" links fill in the page they were opened from, so each response shows where it came from.
  // FEEDBACK_PREFILL is the form's pre-filled link with the page field's value cut off the end,
  // e.g. 'https://docs.google.com/forms/d/e/<form id>/viewform?usp=pp_url&entry.<number>='.
  // Left empty, the links go to the plain form as before.
  var FEEDBACK_FORM = 'https://forms.gle/o4SRUF6Td7EcbGat5';
  var FEEDBACK_PREFILL = 'https://docs.google.com/forms/d/e/1FAIpQLScukBXyyTl4YwOqrlOqkNDu3JO3qudUZBxp5Z27Sezh6g_nkQ/viewform?usp=pp_url&entry.1349088101=';
  function initFeedbackLinks() {
    if (!FEEDBACK_PREFILL) return;
    // The href is set at the moment of use, so it carries the page as it is then (tool settings, #section)
    function fill(e) {
      var a = e.target.closest && e.target.closest('a[href^="' + FEEDBACK_FORM + '"], a[data-feedback-link]');
      if (!a) return;
      a.setAttribute('data-feedback-link', '');
      a.href = FEEDBACK_PREFILL + encodeURIComponent(location.href);
    }
    ['pointerdown', 'click', 'auxclick', 'contextmenu', 'focusin'].forEach(function (t) {
      document.addEventListener(t, fill, true);
    });
  }

  // Analytics helper: safe wrapper around GA4 gtag(). Silently no-ops if blocked, opted out, or unavailable.
  var GA_ID = 'G-JTNTDY1XRQ';
  var OPTOUT_KEY = 'p14m.analytics.optout';
  function isAnalyticsOptedOut() {
    try { return localStorage.getItem(OPTOUT_KEY) === '1'; } catch (e) { return false; }
  }
  function applyAnalyticsOptOut(off) {
    window['ga-disable-' + GA_ID] = !!off;
    try {
      if (off) localStorage.setItem(OPTOUT_KEY, '1');
      else localStorage.removeItem(OPTOUT_KEY);
    } catch (e) {}
  }
  if (isAnalyticsOptedOut()) window['ga-disable-' + GA_ID] = true;

  function cleanLocation() {
    return location.origin + location.pathname;
  }

  var TOOL_SLUGS = { kmap: 1, circuitgen: 1, fsm: 1, adders: 1, multipliers: 1, bits: 1, float: 1, cache: 1, orderbook: 1 };
  function track(name, params) {
    if (isAnalyticsOptedOut() || typeof window.gtag !== 'function' || !name) return;
    var clean = { page_location: cleanLocation() };
    if (params) {
      Object.keys(params).forEach(function (k) {
        var v = params[k];
        if (v !== undefined && v !== null && v !== '') clean[k] = v;
      });
    }
    try { window.gtag('event', name, clean); } catch (e) {}
  }
  var runTimers = {}, lastRunSig = {};
  function trackToolRun(tool, params) {
    var payload = Object.assign({ tool: tool }, params || {});
    var sig = JSON.stringify(payload);
    clearTimeout(runTimers[tool]);
    runTimers[tool] = setTimeout(function () {
      if (lastRunSig[tool] === sig) return;
      lastRunSig[tool] = sig;
      track('tool_run', payload);
    }, 1000);
  }
  var trackedOnce = {};
  function trackOnce(key, name, params) {
    if (trackedOnce[key]) return;
    trackedOnce[key] = 1;
    track(name, params);
  }
  function initHandoffTracking() {
    var curSeg = (location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0] || '');
    var curKind = curSeg === 'learn' ? 'learn' : TOOL_SLUGS[curSeg] ? curSeg : '';
    if (!curKind) return;
    document.querySelectorAll('details.how-to').forEach(function (el) {
      el.addEventListener('toggle', function () {
        if (el.open) track('feature_use', { tool: curKind, feature: 'help_open' });
      });
    });
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('main a[href]');
      if (!a) return;
      var href = a.getAttribute('href');
      if (!href || href[0] === '#' || /^https?:\/\//i.test(href)) return;
      var targetSeg = (href.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '').split('/')[0] || '');
      var targetKind = targetSeg === 'learn' ? 'learn' : TOOL_SLUGS[targetSeg] ? targetSeg : '';
      if (!targetKind || targetKind === curKind) return;
      var dir = curKind === 'learn' ? 'learn_to_tool' : targetKind === 'learn' ? 'tool_to_learn' : 'tool_to_tool';
      track('tool_handoff', { from: curKind, to: targetKind, direction: dir });
    });
  }
  function openPrivacySheet() {
    var html =
      '<p>This site uses Google Analytics (cookies) for usage stats, including site searches, and Firebase to count "Useful?" votes. See <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">how Google uses data</a>.</p>' +
      '<p>What you enter in the tools stays in your browser. Some tools keep it in the page link so a refresh keeps your work; that part is stripped before reaching Google Analytics. "Send feedback" fills in the page link for you, and nothing is sent until you submit.</p>' +
      '<p>Ad blockers work fine, or turn Google Analytics off below.</p>' +
      '<div class="privacy-pref">' +
        '<div class="privacy-pref-text">' +
          '<span class="privacy-pref-label" id="privacyToggleLabel">Google Analytics</span>' +
          '<span class="privacy-pref-state" id="privacyToggleState"></span>' +
        '</div>' +
        '<button type="button" class="site-switch" role="switch" id="privacyToggleBtn" aria-labelledby="privacyToggleLabel" aria-checked="true">' +
          '<span class="site-switch-track" aria-hidden="true"></span>' +
        '</button>' +
      '</div>';
    window.p14mSheet({ title: 'Privacy', html: html });
    var btn = document.getElementById('privacyToggleBtn');
    var state = document.getElementById('privacyToggleState');
    if (!btn || !state) return;
    function sync() {
      var off = isAnalyticsOptedOut();
      btn.setAttribute('aria-checked', off ? 'false' : 'true');
      state.textContent = off ? 'Off in this browser' : 'On in this browser';
    }
    sync();
    btn.addEventListener('click', function () {
      applyAnalyticsOptOut(!isAnalyticsOptedOut());
      sync();
    });
  }
  function initPrivacyLink() {
    var lists = document.querySelectorAll('.site-footer-meta');
    for (var i = 0; i < lists.length; i++) {
      if (lists[i].querySelector('[data-privacy-open]')) continue;
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-privacy-open', '');
      b.textContent = 'Privacy';
      b.addEventListener('click', openPrivacySheet);
      li.appendChild(b);
      var fb = lists[i].querySelector('a[href^="' + FEEDBACK_FORM + '"], a[data-feedback-link]');
      var fbLi = fb && fb.closest ? fb.closest('li') : null;
      if (fbLi && fbLi.parentNode === lists[i]) lists[i].insertBefore(li, fbLi);
      else lists[i].appendChild(li);
    }
  }
  window.P14M = window.P14M || {};
  window.P14M.track = track;
  window.P14M.trackOnce = trackOnce;
  window.P14M.trackToolRun = trackToolRun;
  window.P14M.openPrivacy = openPrivacySheet;
  window.P14M.whatsNew = whatsNew;
  window.P14M.formatCommaList = formatCommaList;

  function init() { buildSiteMenu(); initFeedbackLinks(); initPrivacyLink(); syncToggle(); initThemeSwitch(); initMasthead(); initMail(); markCurrent(); markNew(); initNav(); initRanges(); initAutoComma(); initViewTip(); initDock(); initToTop(); initRove(); initPrintFont(); initLiterals(); initStep(); initUndo(); initRoll(); initCopyBlink(); initSearch(); initMastheadHeight(); initHandoffTracking();
    // after the tools' own start-up (Float fills in pi on load), so the link wins
    if (document.readyState === 'complete') setTimeout(initParams, 0); else window.addEventListener('load', function () { setTimeout(initParams, 0); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
