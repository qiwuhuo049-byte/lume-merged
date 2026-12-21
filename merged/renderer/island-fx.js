// v46: A lightweight feel pack + A+B aurora (user picked 2026-12-21)
// wobble-style scalar springs (MIT idea, own impl), press rebound, nav pill
// slide, light magnetic icons, hover glow, swipe/up/long-press gestures.
// Aurora flowing border + inner aurora wash + media title-hue tint.
// All animation: single rAF, transform/opacity only, stops when tucked/mini-idle.
(() => {
  const island = document.querySelector('#topStatusBar');
  if (!island || !document.body.classList.contains('topbar-window')) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- aurora layers ---
  const aurora = document.createElement('div');
  aurora.className = 'island-aurora'; aurora.setAttribute('aria-hidden', 'true');
  island.prepend(aurora);
  const LEVELS = ['off', 'glow', 'aurora', 'neon'];
  const LABELS = { off: '关', glow: '微光', aurora: '极光', neon: '霓虹樱花' };
  let level = localStorage.getItem('lume-island-fancy');
  // v48 user: 霓虹樱花 default ON, not buried in settings. One-time
  // migration flips a stored aurora default to neon; later choices stick.
  try {
    if (!localStorage.getItem('lume-fancy-v48')) {
      localStorage.setItem('lume-fancy-v48', '1');
      if (!level || level === 'aurora') { level = 'neon'; localStorage.setItem('lume-island-fancy', 'neon'); }
    }
  } catch {}
  if (!LEVELS.includes(level)) level = 'neon'; // default 霓虹樱花
  // demo/screenshot override: ?fancy=neon or ?demo=neon[-media]
  const _q = new URLSearchParams(location.search);
  if (LEVELS.includes(_q.get('fancy'))) level = _q.get('fancy');
  if ((_q.get('demo') || '').startsWith('neon')) { level = 'neon'; island.classList.add('fx-force'); }

  // --- v47 neon sakura particles (only neon level, expanded; CSS gates
  //     mini/tucked/hidden/reduced-motion so they stop when idle) ---
  const sakura = document.createElement('div');
  sakura.className = 'island-sakura'; sakura.setAttribute('aria-hidden', 'true');
  // deterministic pseudo-random layout: 10 petals + 6 stars
  let seed = 20261221;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 16; i++) {
    const p = document.createElement('i');
    p.className = i < 10 ? 'petal' : 'star';
    p.style.left = `${(4 + rnd() * 92).toFixed(1)}%`;
    p.style.setProperty('--sz', `${(i < 10 ? 9 + rnd() * 7 : 5 + rnd() * 4).toFixed(1)}px`);
    p.style.setProperty('--dur', `${(6 + rnd() * 7).toFixed(1)}s`);
    p.style.setProperty('--delay', `${(-rnd() * 12).toFixed(1)}s`);
    p.style.setProperty('--sway', `${(10 + rnd() * 26).toFixed(0)}px`);
    p.style.setProperty('--spin', `${(140 + rnd() * 320).toFixed(0)}deg`);
    sakura.appendChild(p);
  }
  island.prepend(sakura);
  const applyLevel = () => { island.dataset.fancy = level; };
  applyLevel();

  // settings slider row (injected into island settings page)
  const settingsBox = island.querySelector('.island-settings');
  if (settingsBox) {
    const row = document.createElement('label');
    row.className = 'island-set-row';
    row.innerHTML = `<span>花哨程度</span><span class="island-set-inline">
      <input id="islandSetFancy" type="range" min="0" max="3" step="1" aria-label="花哨程度">
      <small id="islandSetFancyLabel"></small></span>`;
    settingsBox.insertBefore(row, settingsBox.children[1] || null);
    const slider = row.querySelector('#islandSetFancy');
    const lab = row.querySelector('#islandSetFancyLabel');
    const sync = () => { slider.value = String(LEVELS.indexOf(level)); lab.textContent = LABELS[level]; };
    sync();
    slider.addEventListener('input', () => {
      level = LEVELS[+slider.value] || 'neon';
      try { localStorage.setItem('lume-island-fancy', level); } catch {}
      applyLevel(); sync(); window.__islandHold?.(4000);
    });
  }

  // --- scalar spring (wobble-style: stiffness/damping, interruptible) ---
  const springs = new Set(); let raf = 0;
  const loop = () => {
    raf = 0;
    for (const s of [...springs]) {
      const dt = Math.min(0.032, (performance.now() - s.t) / 1000 || 0.016); s.t = performance.now();
      const f = -s.k * (s.x - s.target) - s.c * s.v;
      s.v += f * dt; s.x += s.v * dt;
      if (Math.abs(s.v) < 0.001 && Math.abs(s.x - s.target) < 0.001) { s.x = s.target; springs.delete(s); }
      s.onUpdate(s.x);
    }
    if (springs.size) raf = requestAnimationFrame(loop);
  };
  const springTo = (s, target) => {
    s.target = target; s.t = performance.now();
    if (reduced) { s.x = target; s.onUpdate(target); return; }
    springs.add(s); if (!raf) raf = requestAnimationFrame(loop);
  };
  const mkSpring = (onUpdate, k = 320, c = 26) => ({ x: 0, v: 0, target: 0, k, c, t: 0, onUpdate });

  // --- press rebound on island buttons (scale .96, spring back) ---
  island.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('button');
    if (!btn || btn.disabled) return;
    btn.classList.add('fx-press');
    const done = () => { btn.classList.remove('fx-press'); btn.classList.add('fx-rebound'); setTimeout(() => btn.classList.remove('fx-rebound'), 320); };
    addEventListener('pointerup', done, { once: true });
    addEventListener('pointercancel', done, { once: true });
  }, true);

  // --- nav pill slide + light magnetic icons + hover glow ---
  const nav = island.querySelector('.island-nav');
  let pill = null, pillSpring = null;
  if (nav) {
    pill = document.createElement('i'); pill.className = 'island-nav-pill'; pill.setAttribute('aria-hidden', 'true');
    nav.prepend(pill);
    pillSpring = mkSpring((x) => { pill.style.transform = `translateX(${x}px)`; }, 380, 30);
    const placePill = (animate = true) => {
      const active = nav.querySelector('button.is-active');
      if (!active || island.classList.contains('is-mini')) { pill.style.opacity = '0'; return; }
      pill.style.opacity = '1';
      pill.style.width = `${active.offsetWidth}px`;
      const x = active.offsetLeft;
      if (animate && pillSpring.x !== 0) springTo(pillSpring, x);
      else { pillSpring.x = x; pillSpring.target = x; pill.style.transform = `translateX(${x}px)`; }
    };
    new MutationObserver(() => placePill(true)).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
    new ResizeObserver(() => placePill(false)).observe(nav);
    requestAnimationFrame(() => placePill(false));
    window.__placeNavPill = placePill;
    nav.querySelectorAll('button').forEach((btn) => {
      const icon = btn.querySelector('span');
      btn.addEventListener('pointermove', (e) => {
        if (reduced || !icon) return;
        const r = btn.getBoundingClientRect();
        const dx = ((e.clientX - r.left) / r.width - 0.5) * 4; // max ±2px
        const dy = ((e.clientY - r.top) / r.height - 0.5) * 3;
        icon.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
        btn.style.setProperty('--gx', `${Math.round(((e.clientX - r.left) / r.width) * 100)}%`);
      });
      btn.addEventListener('pointerleave', () => { if (icon) icon.style.transform = ''; });
    });
  }

  // --- gestures: mini swipe (existing cycle) + swipe-up tuck + long-press pin;
  //     media page horizontal swipe = prev/next track ---
  let g = null, longTimer = 0, pinned = false;
  island.addEventListener('pointerdown', (e) => {
    g = { x: e.clientX, y: e.clientY, t: Date.now(), mini: island.classList.contains('is-mini'),
          media: island.dataset.page === 'media' && !island.classList.contains('is-mini') };
    clearTimeout(longTimer);
    if (!e.target.closest('input,textarea,select')) {
      longTimer = setTimeout(() => {
        if (!g) return;
        pinned = !pinned;
        island.classList.toggle('is-pinned', pinned);
        window.__miniHoldUntil = pinned ? Date.now() + 60000 : 0;
        if (pinned) { window.__islandHold?.(60000); window.__islandWake?.(true); }
        g.long = true;
      }, 650);
    }
  }, true);
  island.addEventListener('pointermove', (e) => {
    if (g && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 10) clearTimeout(longTimer);
  }, true);
  island.addEventListener('pointerup', (e) => {
    clearTimeout(longTimer);
    if (!g || g.long) { g = null; return; }
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (dy < -36 && Math.abs(dy) > Math.abs(dx) * 1.3 && !e.target.closest('input,textarea,select')) {
      window.__miniSwipeUntil = Date.now() + 500; // swallow the click that follows
      pinned = false; island.classList.remove('is-pinned');
      window.__shrinkIsland?.(); // swipe up = tuck away now
    } else if (g.media && Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      window.__miniSwipeUntil = Date.now() + 500;
      void window.dockAPI?.controlMedia?.(dx < 0 ? 'next' : 'previous');
      window.__islandHold?.(4000);
    }
    g = null;
  }, true);
  island.addEventListener('pointercancel', () => { clearTimeout(longTimer); g = null; }, true);

  // --- media tint: hue derived from track title (no cover bitmap in SMTC feed) ---
  let lastTitle = '';
  const tintMedia = () => {
    const title = document.querySelector('#tbMediaTitle')?.textContent?.trim() || '';
    if (title === lastTitle) return; lastTitle = title;
    if (!title) { island.style.removeProperty('--media-hue'); return; }
    let h = 0; for (const ch of title) h = (h * 31 + ch.codePointAt(0)) % 360;
    island.style.setProperty('--media-hue', String(h));
  };
  setInterval(() => { if (!document.hidden && !island.classList.contains('is-tucked')) tintMedia(); }, 1500);
  tintMedia();

  // pause aurora animation when tucked / hidden (CSS also gates mini-idle)
  document.addEventListener('visibilitychange', () => {
    island.classList.toggle('fx-paused', document.hidden);
  });
})();
