/* p14m docked view: keeps a small live copy of a tool's output in view while
   the reader scrolls through the part of the page that explains it.

   p14mDock({
     source:  element whose leaving the viewport is the trigger (the K-map grid),
     within:  element that must be on screen for the dock to show (the Steps panel),
     label:   short name shown in the dock head ("K-map"),
     render:  function (body) { ... } fills the dock body; called on show and on refresh()
   }) -> { refresh(), hide(), destroy() }

   The dock appears only while `source` is out of view AND `within` is in view,
   so it never covers the thing it copies. One dock per page. Close hides it
   until the reader scrolls `source` back into view. No motion on load; it fades
   in on scroll (instant under prefers-reduced-motion).

   Like a picture-in-picture window, it can be moved by its head and resized by
   its corner grip (mouse, touch, or keyboard: arrows move, Shift+arrows resize
   when the head has focus). Double-click the head to put it back. Position and
   size are remembered per page. */
(function () {
  'use strict';
  var active = null;

  window.p14mDock = function (opts) {
    if (active) active.destroy();
    if (!('IntersectionObserver' in window) || !opts.source || !opts.within) {
      return { refresh: function () {}, hide: function () {}, destroy: function () {} };
    }
    var el = document.createElement('aside');
    el.className = 'dock';
    el.setAttribute('aria-label', (opts.label || 'Output') + ', docked copy');
    el.hidden = true;
    el.innerHTML = '<div class="dock-head"><span class="dock-title"></span>' +
      '<button class="dock-close" type="button" aria-label="Hide docked view">Hide</button></div>' +
      '<div class="dock-body"></div>' +
      '<div class="dock-grip" aria-hidden="true"></div>';
    el.querySelector('.dock-title').textContent = opts.label || 'Output';
    var body = el.querySelector('.dock-body');
    document.body.appendChild(el);

    var srcOut = false, withinIn = false, dismissed = false, shown = false;
    function update() {
      var want = srcOut && withinIn && !dismissed;
      if (want === shown) return;
      shown = want;
      if (want) { body.innerHTML = ''; opts.render(body); el.hidden = false; el.p14mClamp(); }
      else el.hidden = true;
    }
    var io1 = new IntersectionObserver(function (es) {
      srcOut = !es[es.length - 1].isIntersecting;
      if (!srcOut) dismissed = false;
      update();
    });
    var io2 = new IntersectionObserver(function (es) {
      withinIn = es[es.length - 1].isIntersecting;
      update();
    });
    io1.observe(opts.source);
    io2.observe(opts.within);
    el.querySelector('.dock-close').addEventListener('click', function () { dismissed = true; update(); });
    initGeometry(el);

    active = {
      refresh: function () { if (shown) { body.innerHTML = ''; opts.render(body); } },
      hide: function () { dismissed = true; update(); },
      destroy: function () { io1.disconnect(); io2.disconnect(); el.p14mCleanup(); el.remove(); active = null; }
    };
    return active;
  };

  // ── Move and resize ──
  var MIN_W = 220, MIN_H = 140, PAD = 8;
  function initGeometry(el) {
    var key = 'dock:' + location.pathname;
    var head = el.querySelector('.dock-head');
    var grip = el.querySelector('.dock-grip');
    var geo = null;
    try { geo = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { geo = null; }
    head.tabIndex = 0;
    head.setAttribute('role', 'group');
    head.setAttribute('aria-label', 'Docked view. Drag or use arrow keys to move, Shift and arrows to resize, double-click to reset');

    function save() { try { localStorage.setItem(key, JSON.stringify(geo)); } catch (e) {} }
    function rect() { return el.getBoundingClientRect(); }
    function apply() {
      if (!geo) {
        el.style.left = el.style.top = el.style.width = el.style.height = el.style.maxHeight = '';
        el.style.right = el.style.bottom = '';
        el.classList.remove('is-placed');
        el.querySelector('.dock-body').style.zoom = '';
        return;
      }
      el.classList.add('is-placed');
      el.style.right = el.style.bottom = 'auto';
      el.style.left = geo.x + 'px';
      el.style.top = geo.y + 'px';
      el.style.width = geo.w + 'px';
      el.style.height = geo.h + 'px';
      el.style.maxHeight = 'none';
      // Contents scale with the window, like picture-in-picture (360px is the default width)
      el.querySelector('.dock-body').style.zoom = String(Math.max(0.8, Math.min(2.5, geo.w / 360)));
    }
    function clamp() {
      if (!geo || el.hidden) return;
      var vw = document.documentElement.clientWidth, vh = window.innerHeight;
      geo.w = Math.max(Math.min(MIN_W, vw - 2 * PAD), Math.min(geo.w, vw - 2 * PAD));
      geo.h = Math.max(Math.min(MIN_H, vh - 2 * PAD), Math.min(geo.h, vh - 2 * PAD));
      geo.x = Math.max(PAD, Math.min(geo.x, vw - geo.w - PAD));
      geo.y = Math.max(PAD, Math.min(geo.y, vh - geo.h - PAD));
      apply();
    }
    function start() {
      if (!geo) { var r = rect(); geo = { x: r.left, y: r.top, w: r.width, h: r.height }; }
    }
    el.p14mClamp = function () { apply(); clamp(); };

    function drag(target, onMove) {
      target.addEventListener('pointerdown', function (e) {
        if (e.button !== 0 || e.target.closest('button')) return;
        e.preventDefault();
        start();
        var sx = e.clientX, sy = e.clientY, g0 = { x: geo.x, y: geo.y, w: geo.w, h: geo.h };
        target.setPointerCapture(e.pointerId);
        el.classList.add('is-moving');
        function move(ev) { onMove(g0, ev.clientX - sx, ev.clientY - sy); clamp(); }
        function up() {
          target.removeEventListener('pointermove', move);
          target.removeEventListener('pointerup', up);
          target.removeEventListener('pointercancel', up);
          el.classList.remove('is-moving');
          save();
        }
        target.addEventListener('pointermove', move);
        target.addEventListener('pointerup', up);
        target.addEventListener('pointercancel', up);
      });
    }
    drag(head, function (g0, dx, dy) { geo.x = g0.x + dx; geo.y = g0.y + dy; });
    drag(grip, function (g0, dx, dy) {
      // the top-left corner stays put; the window grows only as far as the screen edge
      var vw = document.documentElement.clientWidth, vh = window.innerHeight;
      geo.w = Math.max(MIN_W, Math.min(g0.w + dx, vw - geo.x - PAD));
      geo.h = Math.max(MIN_H, Math.min(g0.h + dy, vh - geo.y - PAD));
    });

    head.addEventListener('keydown', function (e) {
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      start();
      var step = 24;
      if (e.shiftKey) { geo.w = Math.max(MIN_W, geo.w + d[0] * step); geo.h = Math.max(MIN_H, geo.h + d[1] * step); }
      else { geo.x += d[0] * step; geo.y += d[1] * step; }
      clamp();
      save();
    });
    head.addEventListener('dblclick', function (e) {
      if (e.target.closest('button')) return;
      geo = null;
      try { localStorage.removeItem(key); } catch (err) {}
      apply();
    });
    function onResize() { clamp(); }
    window.addEventListener('resize', onResize);
    el.p14mCleanup = function () { window.removeEventListener('resize', onResize); };
    apply();
  }
})();
