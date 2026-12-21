// v50 A-E pack (user: 全要 2026-12-22)
// A Live Peek + satellite bubble + liquid download fill
// B media beat glow / lyric glow / flowing title / source tag
// C dynamic weather layer + theme workshop (dual colour, random, share code)
// D command bar / clipboard search+pin+clean-link / shelf tools
// E tilt toward cursor / black-hole tuck / interruptible morph
// Light: DOM observers + intervals only while visible; transform/opacity.
(() => {
  const island = document.querySelector('#topStatusBar');
  if (!island || !document.body.classList.contains('topbar-window')) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const demo = new URLSearchParams(location.search).get('demo') || '';
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
               set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

  /* ---------- A: Live Peek + satellite + liquid fill ----------
     v53: Peek is an in-flow row at the top of the island (user:
     飞在天上排版丑) — it pushes page content down instead of
     floating over the clock; satellite is a chip row under it. */
  const peekStack = document.createElement('div');
  peekStack.className = 'island-peek-stack'; peekStack.hidden = true;
  island.prepend(peekStack);
  const peek = document.createElement('div');
  peek.className = 'island-peek'; peek.hidden = true; peek.setAttribute('role', 'status');
  peek.innerHTML = '<span class="peek-ico"></span><span class="peek-main"><strong></strong><small></small></span><span class="peek-track"><span class="peek-fill"></span></span>';
  peekStack.appendChild(peek);
  const sat = document.createElement('button');
  sat.type = 'button'; sat.className = 'island-sat-bubble'; sat.hidden = true;
  peekStack.appendChild(sat);
  let peekTimer = 0, peekBusyUntil = 0, satAction = null;
  const syncPeekStack = () => {
    const on = !peek.hidden || !sat.hidden;
    peekStack.hidden = !on;
    island.classList.toggle('has-peek', !peek.hidden);
    window.__scheduleIslandSizeSync?.(60);
  };
  const showSat = (icon, text, action) => {
    sat.innerHTML = `<span>${esc(icon)}</span><small>${esc(text)}</small>`;
    sat.hidden = false; satAction = action || null; syncPeekStack();
    requestAnimationFrame(() => sat.classList.add('is-on'));
    clearTimeout(showSat._t);
    showSat._t = setTimeout(() => { sat.classList.remove('is-on');
      setTimeout(() => { sat.hidden = true; syncPeekStack(); }, 300); }, 5200);
  };
  sat.addEventListener('click', () => { sat.hidden = true; syncPeekStack(); satAction?.(); });
  // peek(icon,title,sub,{ms,progress 0-100,page}) — second concurrent -> satellite
  window.__islandPeek = (icon, title, sub = '', opts = {}) => {
    const now = Date.now();
    if (now < peekBusyUntil && !opts.force) { showSat(icon, title, opts.page ? () => window.__showIslandPage?.(opts.page, { noToggle: true }) : null); return; }
    peekBusyUntil = now + (opts.ms || 2800);
    peek.querySelector('.peek-ico').textContent = icon;
    peek.querySelector('strong').textContent = title;
    peek.querySelector('small').textContent = sub;
    const fill = peek.querySelector('.peek-fill');
    fill.style.width = opts.progress != null ? `${Math.max(0, Math.min(100, opts.progress))}%` : '0%';
    peek.classList.toggle('has-progress', opts.progress != null);
    peek.classList.toggle('is-gold', !!opts.gold);
    peek.hidden = false; syncPeekStack();
    requestAnimationFrame(() => peek.classList.add('is-on'));
    if (!island.classList.contains('is-mini')) window.__islandHold?.(opts.ms || 2800);
    clearTimeout(peekTimer);
    peekTimer = setTimeout(() => {
      peek.classList.remove('is-on');
      setTimeout(() => { peek.hidden = true; syncPeekStack(); }, 320);
    }, opts.ms || 2800);
    peek.onclick = opts.page ? () => { peek.hidden = true; syncPeekStack(); window.__showIslandPage?.(opts.page, { noToggle: true }); } : null;
  };
  // event sources (observe existing data holders; no new polling loops)
  let lastTrack = '', lastBt = '', lastBatt = '';
  setInterval(() => {
    if (document.hidden || island.classList.contains('is-tucked')) return;
    const track = document.querySelector('#tbMediaTitle')?.textContent?.trim() || '';
    if (track && track !== lastTrack && lastTrack) window.__islandPeek('♪', track, '正在播放', { page: 'media' });
    if (track) lastTrack = track;
    const bt = document.querySelector('#extraBtChip')?.textContent?.trim() || '';
    if (bt && bt !== lastBt && lastBt) window.__islandPeek('ᛒ', '外设已连接', bt.replace(/^🎧\s*/, ''), { page: 'devices' });
    if (bt) lastBt = bt;
    const batt = document.querySelector('#tbBatteryChip')?.textContent?.trim() || '';
    if (batt && batt !== lastBatt && /充电|⚡/.test(batt) && lastBatt) window.__islandPeek('⚡', '开始充电', batt);
    if (batt) lastBatt = batt;
    // liquid download fill from updater progress
    const up = document.querySelector('#updateProgressFill');
    const wrap = document.querySelector('#updateProgressWrap');
    if (up && wrap && !wrap.hidden) {
      const pct = parseFloat(up.style.width) || 0;
      if (pct > 0 && pct < 100) window.__islandPeek('↓', '正在下载更新', `${Math.round(pct)}%`, { ms: 1600, progress: pct, force: true });
      else if (pct >= 100 && !showSat._done) { showSat._done = 1; window.__islandPeek('✓', '下载完成', '点开安装', { gold: true, ms: 4000 }); }
    }
  }, 1600);
  document.addEventListener('copy', (e) => {
    if (island.contains(e.target)) return;
    if (!island.classList.contains('is-mini')) window.__islandPeek('✓', '已复制', '', { ms: 1600 });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'CapsLock') setTimeout(() => {
      try { window.__islandPeek('⇪', e.getModifierState?.('CapsLock') ? 'Caps Lock 开' : 'Caps Lock 关', '', { ms: 1500 }); } catch {}
    }, 30);
  });

  /* ---------- B: media beat / lyric glow / flowing title ---------- */
  const mediaPage = island.querySelector('.island-media-page');
  if (mediaPage) {
    const tag = document.createElement('span');
    tag.className = 'island-media-source'; tag.textContent = '♪ 媒体';
    mediaPage.querySelector('.island-media-main')?.prepend(tag);
    const titleEl = mediaPage.querySelector('#islandMediaTitle');
    titleEl?.classList.add('is-flow-title');
    mediaPage.querySelector('#islandMediaLyric')?.classList.add('is-glow-lyric');
    // prev/next lyric context lines
    const ctx = document.createElement('div');
    ctx.className = 'island-lyric-ctx'; ctx.innerHTML = '<small class="lyr-prev"></small><small class="lyr-next"></small>';
    mediaPage.querySelector('#islandMediaLyric')?.after(ctx);
    let lastLyric = '', prevLyric = '';
    setInterval(() => {
      if (document.hidden || mediaPage.hidden || island.classList.contains('is-tucked')) return;
      const lyr = mediaPage.querySelector('#islandMediaLyric')?.textContent?.trim() || '';
      if (lyr && lyr !== lastLyric) {
        ctx.querySelector('.lyr-prev').textContent = prevLyric;
        prevLyric = lastLyric; lastLyric = lyr;
      }
      const t = titleEl?.textContent || '';
      tag.textContent = /网易|NetEase/i.test(t) ? '♪ 网易云' : /Spotify/i.test(t) ? '♪ Spotify' : /Edge|浏览器/i.test(t) ? '♪ 浏览器' : '♪ 媒体';
      // beat: pulse art+glow from spectrum bar height (real peak driven)
      if (mediaPage.classList.contains('is-playing') && !reduced) {
        const bar = mediaPage.querySelector('.island-spectrum i:nth-child(3)');
        const m = /scaleY\(([\d.]+)\)/.exec(bar?.style.transform || '');
        const v = m ? parseFloat(m[1]) : 0.4;
        island.style.setProperty('--beat', v.toFixed(2));
        mediaPage.classList.toggle('is-beat', v > 0.62);
      } else mediaPage.classList.remove('is-beat');
    }, 240);
    // draggable progress (seek is estimate-only: SMTC gives no position;
    // dragging shows target time and nudges lyric clock via title restart)
    const prog = mediaPage.querySelector('.island-progress.is-media');
    if (prog) {
      prog.classList.add('is-seekable'); prog.title = '拖动预览时间（估算）';
      prog.addEventListener('pointerdown', (e) => {
        const r = prog.getBoundingClientRect();
        const move = (ev) => {
          const p = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
          const bar = prog.querySelector('i'); if (bar) bar.style.width = `${p * 100}%`;
          const tot = mediaPage.querySelector('#islandMediaTotal')?.textContent || '--:--';
          const [mm, ss] = tot.split(':').map(Number);
          const el = mediaPage.querySelector('#islandMediaElapsed');
          if (el && Number.isFinite(mm)) { const s = Math.round(p * (mm * 60 + (ss || 0))); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
          window.__islandHold?.(3000);
        };
        move(e);
        const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
        addEventListener('pointermove', move); addEventListener('pointerup', up);
      });
    }
  }

  /* ---------- C: dynamic weather + theme workshop ---------- */
  const weatherPage = island.querySelector('[data-page="weather"]');
  if (weatherPage) {
    const fx = document.createElement('div');
    fx.className = 'island-weather-fx'; fx.setAttribute('aria-hidden', 'true');
    let seed = 777; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let i = 0; i < 22; i++) {
      const p = document.createElement('i');
      p.style.left = `${(rnd() * 96).toFixed(1)}%`;
      p.style.setProperty('--dur', `${(1.1 + rnd() * 1.6).toFixed(2)}s`);
      p.style.setProperty('--delay', `${(-rnd() * 3).toFixed(2)}s`);
      p.style.setProperty('--sz', `${(3 + rnd() * 5).toFixed(1)}px`);
      fx.appendChild(p);
    }
    weatherPage.prepend(fx);
    const paintWeatherFx = () => {
      const cond = (weatherPage.querySelector('#weatherCondLabel')?.textContent || '') +
                   (document.querySelector('#weatherBriefChip')?.textContent || '');
      const kind = /雨|雷|阵雨/.test(cond) ? 'rain' : /雪/.test(cond) ? 'snow' :
                   /晴|阳光/.test(cond) ? 'sun' : 'cloud';
      fx.dataset.kind = demo === 'weather-rain' ? 'rain' : kind;
    };
    paintWeatherFx();
    setInterval(() => { if (!document.hidden && !weatherPage.hidden) paintWeatherFx(); }, 3000);
  }
  // theme workshop inside island settings
  const theme = ls.get('lume-island-theme', { a: '#ff50be', b: '#00f0ff', border: 2, glow: 14, scale: 100, shape: '' });
  const applyTheme = () => {
    island.style.setProperty('--theme-a', theme.a);
    island.style.setProperty('--theme-b', theme.b);
    island.style.setProperty('--theme-border', `${theme.border}px`);
    island.style.setProperty('--theme-glow', `${theme.glow}px`);
    island.style.setProperty('--island-scale', String(theme.scale / 100));
    island.classList.toggle('has-custom-theme', !!theme.custom);
    if (theme.shape) island.dataset.shape = theme.shape;
    ls.set('lume-island-theme', theme);
  };
  applyTheme();
  const settingsBox = island.querySelector('.island-settings');
  if (settingsBox) {
    const box = document.createElement('div');
    box.className = 'island-workshop';
    box.innerHTML = `<div class="island-set-row"><span>主题工坊</span><span class="island-set-inline">
        <input type="color" id="wsA" aria-label="主题色一"><input type="color" id="wsB" aria-label="主题色二">
        <button type="button" id="wsRandom">随机惊喜</button></span></div>
      <label class="island-set-row"><span>边框粗细</span><input id="wsBorder" type="range" min="0" max="4" step="0.5"></label>
      <label class="island-set-row"><span>光晕强度</span><input id="wsGlow" type="range" min="0" max="28" step="2"></label>
      <label class="island-set-row"><span>岛大小</span><span class="island-set-inline"><input id="wsScale" type="range" min="80" max="150" step="5"><small id="wsScaleLab"></small></span></label>
      <div class="island-set-row"><span>主题分享码</span><span class="island-set-inline">
        <button type="button" id="wsCopyCode">复制</button><button type="button" id="wsImportCode">导入</button></span></div>`;
    settingsBox.appendChild(box);
    const q = s => box.querySelector(s);
    const sync = () => { q('#wsA').value = theme.a; q('#wsB').value = theme.b;
      q('#wsBorder').value = theme.border; q('#wsGlow').value = theme.glow;
      q('#wsScale').value = theme.scale; q('#wsScaleLab').textContent = `${theme.scale}%`; };
    sync();
    const upd = () => { theme.custom = true; applyTheme(); sync(); window.__islandHold?.(5000); };
    q('#wsA').addEventListener('input', e => { theme.a = e.target.value; upd(); });
    q('#wsB').addEventListener('input', e => { theme.b = e.target.value; upd(); });
    q('#wsBorder').addEventListener('input', e => { theme.border = +e.target.value; upd(); });
    q('#wsGlow').addEventListener('input', e => { theme.glow = +e.target.value; upd(); });
    q('#wsScale').addEventListener('input', e => { theme.scale = +e.target.value; upd(); });
    q('#wsRandom').addEventListener('click', () => {
      const h = () => Math.floor(Math.random() * 360);
      const hex = (hh) => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = `hsl(${hh} 95% 65%)`; return c.fillStyle; };
      theme.a = hex(h()); theme.b = hex(h()); upd();
      window.__islandPeek('✦', '新主题', `${theme.a} → ${theme.b}`, { ms: 2000 });
    });
    q('#wsCopyCode').addEventListener('click', async () => {
      const code = 'LUME-ISLAND:' + btoa(JSON.stringify(theme));
      try { await window.dockAPI?.copyClipboardText?.(code); } catch {}
      window.__islandPeek('✓', '分享码已复制', '', { ms: 1800 });
    });
    q('#wsImportCode').addEventListener('click', async () => {
      let txt = '';
      try { const r = await window.dockAPI?.listClipboardHistory?.('LUME-ISLAND:');
        const items = Array.isArray(r) ? r : (r?.items || []); txt = items[0]?.text || items[0] || ''; } catch {}
      try {
        const parsed = JSON.parse(atob(String(txt).split('LUME-ISLAND:')[1] || ''));
        Object.assign(theme, parsed); upd();
        window.__islandPeek('✓', '主题已导入', '', { ms: 1800 });
      } catch { window.__islandPeek('!', '剪贴板里没有分享码', '先复制一串再导入', { ms: 2200 }); }
    });
  }

  /* ---------- D: command bar + clipboard tools + shelf tools ---------- */
  const cmd = document.createElement('div');
  cmd.className = 'island-cmd'; cmd.hidden = true;
  cmd.innerHTML = `<div class="island-cmd-head"><span>⌘</span>
      <input id="islandCmdInput" type="text" placeholder="搜应用 / 文件 / 剪贴板，或算式、单位换算…" autocomplete="off">
      <kbd>Esc</kbd></div><div class="island-cmd-list" id="islandCmdList"></div>`;
  island.appendChild(cmd);
  const PAGES = [['home','主页'],['calendar','日历'],['weather','天气'],['media','媒体'],['todo','待办'],
    ['focus','专注'],['clip','剪贴板'],['shelf','文件架'],['volume','音频'],['devices','外设'],['perf','性能'],['settings','设置']];
  const calc = (s) => {
    if (!/^[\d\s+\-*/().%]+$/.test(s) || !/\d/.test(s) || !/[+\-*/%]/.test(s)) return null;
    try { const v = Function(`"use strict";return(${s})`)(); return Number.isFinite(v) ? v : null; } catch { return null; }
  };
  const convert = (s) => {
    const m = s.match(/^([\d.]+)\s*(km|m|cm|kg|g|斤|磅|lb|°c|c|°f|f|gb|mb|kb)$/i);
    if (!m) return null;
    const v = parseFloat(m[1]), u = m[2].toLowerCase();
    const table = { km: [`${v * 1000} m`, `${(v * 0.621).toFixed(2)} 英里`], m: [`${v * 100} cm`],
      cm: [`${v / 100} m`], kg: [`${v * 2} 斤`, `${(v * 2.205).toFixed(2)} 磅`], g: [`${v / 1000} kg`],
      '斤': [`${v / 2} kg`], '磅': [`${(v / 2.205).toFixed(2)} kg`], lb: [`${(v / 2.205).toFixed(2)} kg`],
      c: [`${(v * 9 / 5 + 32).toFixed(1)} °F`], '°c': [`${(v * 9 / 5 + 32).toFixed(1)} °F`],
      f: [`${((v - 32) * 5 / 9).toFixed(1)} °C`], '°f': [`${((v - 32) * 5 / 9).toFixed(1)} °C`],
      gb: [`${v * 1024} MB`], mb: [`${(v / 1024).toFixed(3)} GB`], kb: [`${v / 1024} MB`] };
    return table[u] ? `${m[1]}${m[2]} = ${table[u].join(' · ')}` : null;
  };
  let cmdSeq = 0;
  const renderCmd = async (query) => {
    const seq = ++cmdSeq;
    const list = cmd.querySelector('#islandCmdList');
    const s = query.trim();
    const rows = [];
    const c = calc(s); if (c != null) rows.push({ icon: '=', title: `${s} = ${c}`, act: () => window.dockAPI?.copyClipboardText?.(String(c)) });
    const cv = convert(s); if (cv) rows.push({ icon: '⇄', title: cv, act: () => window.dockAPI?.copyClipboardText?.(cv) });
    for (const [page, label] of PAGES) if (!s || label.includes(s) || page.includes(s.toLowerCase()))
      rows.push({ icon: '→', title: `打开${label}`, act: () => window.__showIslandPage?.(page, { noToggle: true }) });
    list.innerHTML = rows.slice(0, 6).map((r, i) =>
      `<button type="button" class="island-cmd-row" data-i="${i}"><span>${esc(r.icon)}</span><span class="grow">${esc(r.title)}</span></button>`).join('')
      || '<div class="island-empty">没找到，试试算式或页名</div>';
    list.querySelectorAll('.island-cmd-row').forEach(b => b.addEventListener('click', () => { closeCmd(); rows[+b.dataset.i]?.act?.(); }));
    if (s.length >= 2) { // async: apps + files + clipboard
      try {
        const [apps, files, clips] = await Promise.all([
          window.dockAPI?.listApps?.().catch(() => null),
          window.dockAPI?.searchLocalFiles?.(s, 4).catch(() => null),
          window.dockAPI?.listClipboardHistory?.(s).catch(() => null),
        ]);
        if (seq !== cmdSeq || cmd.hidden) return;
        const extra = [];
        const appList = Array.isArray(apps) ? apps : (apps?.apps || []);
        for (const a of appList.filter(a => (a.name || '').toLowerCase().includes(s.toLowerCase())).slice(0, 3))
          extra.push({ icon: '▣', title: a.name, sub: '应用', act: () => window.dockAPI?.openTarget?.(a.target || a.path || '') });
        for (const f of (Array.isArray(files) ? files : (files?.items || [])).slice(0, 3))
          extra.push({ icon: '📄', title: String(f.name || f.path || f).split(/[\\/]/).pop(), sub: '文件', act: () => window.dockAPI?.openTarget?.(f.path || f) });
        const clipItems = Array.isArray(clips) ? clips : (clips?.items || []);
        for (const t of clipItems.slice(0, 2)) {
          const text = typeof t === 'string' ? t : (t.text || '');
          if (text) extra.push({ icon: '⧉', title: text.replace(/\s+/g, ' ').slice(0, 42), sub: '剪贴板', act: () => window.dockAPI?.copyClipboardText?.(text) });
        }
        if (extra.length) {
          const base = rows.slice(0, 6);
          const all = [...base, ...extra].slice(0, 9);
          list.innerHTML = all.map((r, i) =>
            `<button type="button" class="island-cmd-row" data-i="${i}"><span>${esc(r.icon)}</span><span class="grow">${esc(r.title)}</span><small>${esc(r.sub || '')}</small></button>`).join('');
          list.querySelectorAll('.island-cmd-row').forEach(b => b.addEventListener('click', () => { closeCmd(); all[+b.dataset.i]?.act?.(); }));
        }
      } catch {}
    }
  };
  const openCmd = () => {
    window.__islandWake?.(true); window.__islandHold?.(15000);
    cmd.hidden = false; requestAnimationFrame(() => cmd.classList.add('is-on'));
    const input = cmd.querySelector('#islandCmdInput');
    input.value = ''; void renderCmd(''); setTimeout(() => input.focus(), 60);
    window.__scheduleIslandSizeSync?.(80);
  };
  const closeCmd = () => { cmd.classList.remove('is-on'); setTimeout(() => { cmd.hidden = true; window.__scheduleIslandSizeSync?.(80); }, 180); };
  window.__openIslandCmd = openCmd;
  cmd.querySelector('#islandCmdInput').addEventListener('input', e => void renderCmd(e.target.value));
  cmd.querySelector('#islandCmdInput').addEventListener('keydown', e => {
    if (e.key === 'Escape') closeCmd();
    if (e.key === 'Enter' && !e.isComposing) cmd.querySelector('.island-cmd-row')?.click();
  });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.altKey && (e.code === 'Space' || e.key === ' ')) { e.preventDefault(); cmd.hidden ? openCmd() : closeCmd(); }
  });
  // clipboard: search + pin + clean link (injected above list)
  const clipPage = island.querySelector('[data-page="clip"]');
  if (clipPage) {
    const bar = document.createElement('div');
    bar.className = 'island-clip-tools';
    bar.innerHTML = `<input id="islandClipSearch" type="search" placeholder="搜索剪贴板…" autocomplete="off">
      <button type="button" id="islandClipClean" title="去掉链接追踪参数后复制">清链接</button>`;
    clipPage.querySelector('.island-sub')?.after(bar);
    const pins = () => ls.get('lume-island-clip-pins', []);
    bar.querySelector('#islandClipSearch').addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      clipPage.querySelectorAll('#islandClipList .island-item').forEach(el => {
        el.style.display = !q || el.textContent.toLowerCase().includes(q) ? '' : 'none';
      });
      window.__islandHold?.(8000);
    });
    bar.querySelector('#islandClipClean').addEventListener('click', async () => {
      try {
        const r = await window.dockAPI?.listClipboardHistory?.('');
        const items = Array.isArray(r) ? r : (r?.items || []);
        const first = typeof items[0] === 'string' ? items[0] : (items[0]?.text || '');
        const url = new URL(first.trim());
        ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','spm','share_token','igshid','fbclid','gclid']
          .forEach(k => url.searchParams.delete(k));
        await window.dockAPI?.copyClipboardText?.(url.toString());
        window.__islandPeek('✓', '链接已清理并复制', url.hostname, { ms: 2000 });
      } catch { window.__islandPeek('!', '最近一条不是链接', '', { ms: 1800 }); }
    });
    // pin buttons via observer on list renders
    const decorate = () => {
      const pinned = pins();
      clipPage.querySelectorAll('#islandClipList .island-item').forEach(el => {
        if (el.querySelector('.island-pin')) return;
        const text = el.querySelector('.grow')?.textContent?.trim() || '';
        const pin = document.createElement('span');
        pin.className = 'island-pin' + (pinned.includes(text) ? ' is-pinned' : '');
        pin.textContent = '📌'; pin.title = '置顶（本地标记）';
        pin.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const cur = pins();
          ls.set('lume-island-clip-pins', cur.includes(text) ? cur.filter(t => t !== text) : [text, ...cur].slice(0, 10));
          pin.classList.toggle('is-pinned');
          window.__islandHold?.(4000);
        });
        el.appendChild(pin);
        if (pinned.includes(text)) el.parentElement?.prepend(el);
      });
    };
    new MutationObserver(decorate).observe(clipPage.querySelector('#islandClipList') || clipPage, { childList: true });
  }
  // shelf tools: copy all paths / reveal first / count
  const shelfPage = island.querySelector('[data-page="shelf"]');
  if (shelfPage) {
    const bar = document.createElement('div');
    bar.className = 'island-clip-tools';
    bar.innerHTML = `<button type="button" id="shelfCopyPaths">复制全部路径</button>
      <button type="button" id="shelfReveal">打开所在文件夹</button>
      <small id="shelfCount"></small>`;
    shelfPage.querySelector('.island-sub')?.after(bar);
    const shelf = () => ls.get('lume-island-shelf', []);
    const syncCount = () => { bar.querySelector('#shelfCount').textContent = `${shelf().length} 个文件`; };
    syncCount();
    new MutationObserver(syncCount).observe(shelfPage.querySelector('#islandShelfList') || shelfPage, { childList: true });
    bar.querySelector('#shelfCopyPaths').addEventListener('click', async () => {
      const v = shelf(); if (!v.length) return;
      try { await window.dockAPI?.copyClipboardText?.(v.join('\n')); } catch {}
      window.__islandPeek('✓', `已复制 ${v.length} 条路径`, '', { ms: 1800 });
    });
    bar.querySelector('#shelfReveal').addEventListener('click', () => {
      const v = shelf(); if (v.length) void window.dockAPI?.revealTarget?.(v[0]);
    });
  }

  /* ---------- E: tilt / black-hole tuck / morph ---------- */
  if (!reduced) {
    let tiltRaf = 0;
    island.addEventListener('pointermove', (e) => {
      if (island.classList.contains('is-mini') || island.classList.contains('is-tucked') || tiltRaf) return;
      tiltRaf = requestAnimationFrame(() => {
        tiltRaf = 0;
        const r = island.getBoundingClientRect(); if (!r.width) return;
        const dx = (e.clientX - r.left) / r.width - 0.5;
        const dy = (e.clientY - r.top) / r.height - 0.5;
        island.style.setProperty('--tilt-x', `${(-dy * 2.4).toFixed(2)}deg`);
        island.style.setProperty('--tilt-y', `${(dx * 3.2).toFixed(2)}deg`);
        island.classList.add('is-tilting');
      });
    });
    island.addEventListener('pointerleave', () => {
      island.classList.remove('is-tilting');
      island.style.setProperty('--tilt-x', '0deg');
      island.style.setProperty('--tilt-y', '0deg');
      // black-hole suck-in when retracting to mini
      if (!island.classList.contains('is-mini')) {
        island.classList.add('is-sucking');
        setTimeout(() => island.classList.remove('is-sucking'), 420);
      }
    });
  }

  /* ---------- J: seasonal edge effects + wallpaper tint (v51) ----------
     Default ON (auto by month): spring sakura / summer vine /
     autumn maple / winter snow. 12 particles, transform/opacity
     only, paused mini/tucked/hidden/reduced-motion. Wallpaper
     accent via existing Rust cmd, refresh 10min, custom theme wins. */
  const SEASONS = { spring: '春樱', summer: '夏藤', autumn: '秋枫', winter: '冬雪' };
  const autoSeason = () => { const m = new Date().getMonth() + 1;
    return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter'; };
  let seasonPref = ls.get('lume-island-season', 'auto'); // auto|spring|summer|autumn|winter|off
  let wallTint = ls.get('lume-island-walltint', true);
  const seasonLayer = document.createElement('div');
  seasonLayer.className = 'island-season'; seasonLayer.setAttribute('aria-hidden', 'true');
  { let sd = 20261222; const r2 = () => { sd = (sd * 1103515245 + 12345) % 2147483648; return sd / 2147483648; };
    for (let i = 0; i < 12; i++) { const p = document.createElement('i');
      p.style.left = `${(3 + r2() * 94).toFixed(1)}%`;
      p.style.setProperty('--sz', `${(6 + r2() * 8).toFixed(1)}px`);
      p.style.setProperty('--dur', `${(7 + r2() * 8).toFixed(1)}s`);
      p.style.setProperty('--delay', `${(-r2() * 14).toFixed(1)}s`);
      p.style.setProperty('--sway', `${(8 + r2() * 24).toFixed(0)}px`);
      p.style.setProperty('--spin', `${(120 + r2() * 300).toFixed(0)}deg`);
      seasonLayer.appendChild(p); }
    // vine curls on both top corners (summer), CSS shows per season
    for (const side of ['l', 'r']) { const v = document.createElement('b');
      v.className = `season-vine ${side}`; v.textContent = '❦'; seasonLayer.appendChild(v); } }
  island.prepend(seasonLayer);
  const applySeason = () => {
    const cur = seasonPref === 'off' ? 'off' : seasonPref === 'auto' ? autoSeason() : seasonPref;
    island.dataset.season = cur;
    if (demo === 'season') { island.dataset.season = 'winter'; island.classList.add('fx-force'); }
  };
  applySeason();
  const applyWallTint = async () => {
    if (!wallTint || island.classList.contains('has-custom-theme')) {
      island.classList.remove('has-wall-tint'); return; }
    try {
      const res = await window.dockAPI?.extractWallpaperAccent?.();
      const pal = (res?.palette || []).filter(c => /^#[0-9a-f]{6}$/i.test(c));
      if (pal.length) {
        island.style.setProperty('--wall-a', pal[0]);
        island.style.setProperty('--wall-b', pal[1] || pal[0]);
        island.classList.add('has-wall-tint');
      }
    } catch {}
  };
  void applyWallTint();
  setInterval(() => { if (!document.hidden) void applyWallTint(); }, 600000);
  if (settingsBox) {
    const row = document.createElement('div');
    row.className = 'island-set-row';
    row.innerHTML = `<span>季节特效</span><span class="island-set-inline">
      <select id="seasonSel" aria-label="季节特效">
        <option value="auto">自动（${SEASONS[autoSeason()]}）</option>
        <option value="spring">春樱</option><option value="summer">夏藤</option>
        <option value="autumn">秋枫</option><option value="winter">冬雪</option>
        <option value="off">关</option></select>
      <label class="season-wall"><input type="checkbox" id="wallTintChk">壁纸取色</label></span>`;
    settingsBox.insertBefore(row, settingsBox.children[2] || null);
    const sel = row.querySelector('#seasonSel'); sel.value = seasonPref;
    sel.addEventListener('change', () => { seasonPref = sel.value;
      ls.set('lume-island-season', seasonPref); applySeason(); window.__islandHold?.(5000); });
    const chk = row.querySelector('#wallTintChk'); chk.checked = !!wallTint;
    chk.addEventListener('change', () => { wallTint = chk.checked;
      ls.set('lume-island-walltint', wallTint); void applyWallTint(); window.__islandHold?.(5000); });
  }

  /* ---------- v52 local push API (127.0.0.1:17321) ----------
     Miku/scripts POST /quota /message /progress; Rust emits
     island:push, we Peek instantly. Settings shows the address. */
  try {
    window.dockAPI?.onIslandPush?.((p) => {
      if (!p) return;
      if (p.type === 'quota' && p.quota) {
        const q = p.quota;
        window.__islandPeek('✦', `Miku ${q.remainingText || '额度已更新'}`,
          q.resetDate ? `${q.resetDate} 重置` : '额度已更新', { ms: 3200 });
      } else if (p.type === 'message' && p.message) {
        window.__islandPeek(p.message.icon || '✦', p.message.title || 'Miku',
          p.message.text || '', { ms: p.message.ms || 3500, force: true });
      } else if (p.type === 'progress' && p.progress) {
        const pr = p.progress;
        window.__islandPeek(pr.done ? '✓' : '↓', pr.title || '进度',
          pr.percent != null ? `${Math.round(pr.percent)}%` : '',
          { ms: pr.done ? 4000 : 2200, progress: pr.percent ?? undefined,
            gold: !!pr.done, force: true });
      }
    });
  } catch {}
  if (settingsBox) {
    const row = document.createElement('div');
    row.className = 'island-set-row';
    row.innerHTML = `<span>本地接口</span><span class="island-set-inline">
      <small>127.0.0.1:17321 · 额度/消息/进度推送</small></span>`;
    settingsBox.insertBefore(row, settingsBox.children[3] || null);
  }
  if (demo === 'api') setTimeout(() => {
    window.__islandPeek('✦', 'Miku 额度剩 21%（接口示例）', '12-22 20:08 重置 · POST /quota', { ms: 20000, force: true });
  }, 2300);

  // demo states for cloud screenshots (default-on features, labelled 示例)
  if (demo === 'peek') setTimeout(() => {
    window.__islandPeek('↓', '正在下载 金融学复习.zip（示例）', '68%', { ms: 20000, progress: 68, force: true });
    setTimeout(() => showSat('♪', '示例歌曲', null), 6000);
  }, 2300);
  if (demo === 'command') setTimeout(() => { openCmd();
    const input = cmd.querySelector('#islandCmdInput');
    input.value = '12*8+6'; void renderCmd(input.value);
  }, 2300);
  if (demo === 'weather-rain') setTimeout(() => window.__showIslandPage?.('weather'), 2100);
})();
