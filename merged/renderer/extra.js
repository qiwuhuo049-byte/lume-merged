// Merged edition extras: data chips (Bluetooth battery / dorm electricity /
// phone & watch / exam countdown), island quota, do-not-disturb, organize plan,
// screenshot. Polls Rust cmd_get_extra_data every 5min (low memory / low CPU).
(() => {
  const _view = new URLSearchParams(location.search).get('view');
  if (_view !== 'topbar' && _view !== 'widgets') return; // island/widgets only, not every window
  const api = () => window.dockAPI || {};
  const $ = (id) => document.querySelector(id);
  let dnd = false, dndBusy = false;
  async function toggleDnd(){ if(dndBusy) return; dndBusy=true; try{ const r=await api().setDnd?.(!dnd); if(typeof r==='boolean') dnd=r; }catch{} finally{ dndBusy=false; } void refresh(); }

  function chip(id, text, title) {
    const el = $(id);
    if (!el) return;
    if (!text) { if (!el.hidden) { el.hidden = true; el.textContent = ''; el.title = ''; } return; }
    el.hidden = false;
    if (el.textContent !== text) el.textContent = text;
    if (title && el.title !== title) el.title = title;
  }

  let lastSig = '';
  function render(d) {
    if (!d) return;
    const sig = JSON.stringify(d);
    if (sig === lastSig) return; // no DOM writes when nothing changed
    dnd = d.dnd === true;
    const btSeen = new Set();
    const bt = (Array.isArray(d.bluetooth) ? d.bluetooth : [])
      .filter((b) => b.battery != null)
      .map((b) => `${shortName(b.name)} ${Math.round(Math.max(0, Math.min(100, b.battery)))}%`)
      .filter((t) => !btSeen.has(t) && btSeen.add(t)).sort().slice(0, 3)
      .join(' · ');
    chip('#extraBtChip', bt ? `🎧 ${bt}` : '', '蓝牙外设电量（鼠标/键盘/耳机切蓝牙后显示）');
    chip('#extraDormChip',
      d.dormKwh != null ? `${d.dormKwh < 10 ? '⚠ ' : ''}宿舍电 ${Number(d.dormKwh).toFixed(1)}度${d.dormEstDays != null ? ` · 约${Math.round(d.dormEstDays)}天` : ' · 趋势积累中'}${d.dormStale ? ' · 读数可能延迟' : ''}` : '',
      `宿舍剩余电量${d.dormDailyKwh != null ? `，日均约${d.dormDailyKwh}度` : ''}${Array.isArray(d.dormTrend) && d.dormTrend.length > 1 ? `，近段趋势 ${d.dormTrend.join('→')}` : ''}${d.dormUpdated ? `，更新于 ${d.dormUpdated}` : ''}`);
    const dormEl = $('#extraDormChip');
    if (dormEl) dormEl.classList.toggle('is-low', d.dormKwh != null && d.dormKwh < 10);
    document.querySelector('#topStatusBar')?.classList.toggle('has-dorm-low',
      d.dormKwh != null && (d.dormKwh < 10 || (d.dormEstDays != null && d.dormEstDays <= 2)));
    if (d.dormKwh != null && d.dormKwh < 10) { // below 10度: alert once per day
      const today = new Date().toDateString();
      if (localStorage.getItem('lume-dorm-low-alert') !== today) {
        try { localStorage.setItem('lume-dorm-low-alert', today); } catch {}
        try { showToast(`⚠ 宿舍电量只剩 ${Number(d.dormKwh).toFixed(1)} 度，记得充电费`); } catch {}
      }
    }
    const pw = [
      d.phoneBattery != null ? `手机 ${Math.round(Math.max(0, Math.min(100, d.phoneBattery)))}%` : '',
      d.watchBattery != null ? `手表 ${Math.round(Math.max(0, Math.min(100, d.watchBattery)))}%` : '',
    ].filter(Boolean).join(' · ');
    chip('#extraPhoneChip', pw ? `📱 ${pw}` : '', '手机/手表电量（由 Miku 维护数据文件）');
    window.__extraExams = Array.isArray(d.exams) ? d.exams : [];
    const exam = (Array.isArray(d.exams) ? d.exams : []).filter((e) => e.daysLeft != null && e.daysLeft >= 0).sort((a, b) => a.daysLeft - b.daysLeft)[0]; // nearest exam, not first in file
    chip('#extraExamChip',
      exam ? `${exam.name} ${exam.daysLeft}天` : '',
      exam ? `${exam.name}：${exam.date}，还有 ${exam.daysLeft} 天` : '');
    const q = d.quota;
    chip('#tbQuotaChip',
      q && (q.remainingText || q.resetDate)
        ? `Miku ${q.remainingText || ''}${q.resetDate ? ` · ${q.resetDate}重置` : ''}`.trim()
        : 'Miku 额度 --',
      'Miku 额度（数据由主聊天维护）');
    // Desktop widgets window
    const examW = $('#widgetExam');
    if (examW) examW.textContent = exam ? `考试倒计时：${exam.name} 还有 ${exam.daysLeft} 天（${exam.date}）` : '考试倒计时：暂无数据';
    const dormW = $('#widgetDorm');
    if (dormW) dormW.textContent = d.dormKwh != null ? `宿舍电量：${Number(d.dormKwh).toFixed(1)} 度` : '宿舍电量：--';
    const quotaW = $('#widgetQuota');
    if (quotaW) quotaW.textContent = q ? `Miku 额度：${q.remainingText || '--'}${q.resetDate ? ` · ${q.resetDate} 重置` : ''}` : 'Miku 额度：--';
    const btW = $('#widgetBt');
    if (btW) btW.textContent = bt ? `外设电量：${bt}` : '外设电量：--（蓝牙连接后显示）';
    // Muse status in the island (Muse desktop capsule merged in):
    // unread count drives the mini-pill reminder dot + Muse page status.
    const muse = d.muse || {};
    const unreadRaw = Number(muse.unread) || 0; window.__museUnreadRaw = unreadRaw; if (unreadRaw === 0) window.__museReadCount = 0;
    const unread = Math.max(0, unreadRaw - (window.__museReadCount || 0)); // read dot must not revive on unrelated data change
    const bar = $('#topStatusBar');
    if (bar) bar.classList.toggle('has-muse-unread', unread > 0);
    const museStatus = $('#islandMuseStatus');
    if (museStatus) museStatus.textContent = muse.message || (unread > 0 ? `有 ${unread} 条新消息` : '暂无新消息');
    const museDot = $('#islandMuseDot');
    if (museDot) museDot.hidden = unread <= 0;
    try { window.__syncMusePage?.(); } catch {}
    const dndBtn = $('#extraDndBtn');
    if (dndBtn) {
      dndBtn.textContent = dnd ? '🌙 勿扰中' : '🌙 勿扰';
      dndBtn.classList.toggle('is-on', dnd);
    }
    const dndTile = $('#ccTileDnd');
    if (dndTile) {
      dndTile.classList.toggle('is-lit', dnd);
      dndTile.setAttribute('aria-pressed', String(dnd));
      const lbl = dndTile.querySelector('small'); if (lbl) lbl.textContent = dnd ? '勿扰中' : '勿扰';
    }
    try { window.__renderLife?.(); window.__renderDevices?.(); } catch {}
    lastSig = sig; // only after successful render, else a throw would freeze chips
  }

  function shortName(name) {
    const n = String(name || '').trim();
    if (/mouse|snake/i.test(n)) return '鼠标';
    if (/keyboard|8bitdo/i.test(n)) return '键盘';
    if (/edifier|head|buds|air/i.test(n)) return '耳机';
    return n.slice(0, 8);
  }

  let refreshing = false, refreshQueued = false;
  async function refresh() {
    if (refreshing) { refreshQueued = true; return; } refreshing = true;
    try { render(await api().getExtraData?.()); const dk = new Date().toDateString(); if (refresh._dk !== dk) { refresh._dk = dk; renderCalendar(); } } // widgets calendar across midnight catch (e) { try { api().reportRuntimeError?.('extra:data', e?.message || String(e)); } catch {} }
    finally { refreshing = false; if (refreshQueued) { refreshQueued = false; void refresh(); } }
  }

  function renderCalendar() {
    const grid = $('#widgetCalGrid'); const title = $('#widgetMonth');
    if (!grid || !title) return;
    const now = new Date(); const y = now.getFullYear(); const m = now.getMonth();
    title.textContent = `${y} 年 ${m + 1} 月`;
    const first = new Date(y, m, 1).getDay();
    const days = new Date(y, m + 1, 0).getDate();
    let html = ['日','一','二','三','四','五','六'].map((d) => `<span class="dow">${d}</span>`).join('');
    for (let i = 0; i < first; i++) html += '<span></span>';
    for (let d = 1; d <= days; d++) html += `<span class="${d === now.getDate() ? 'today' : ''}">${d}</span>`;
    grid.innerHTML = html;
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('#extraStartBtn')?.addEventListener('click', () => { void api().openWinXMenu?.(); });
    $('#extraSearchBtn')?.addEventListener('click', () => { void api().openLauncherFromBar?.(); });
    $('#extraDndBtn')?.addEventListener('click', () => void toggleDnd());
    $('#extraOrganizeBtn')?.addEventListener('click', async () => {
      try {
        const r = await api().desktopOrganizePlan?.();
        if (r?.path) alert(`桌面整理方案已生成（未移动任何文件）：\n${r.path}\n确认后让 Miku 执行。`);
      } catch {}
    });
    $('#extraShotBtn')?.addEventListener('click', () => { void api().screenshot?.(); });
    // Dock removed: DND / screenshot must be reachable inside the island.
    $('#ccTileDnd')?.addEventListener('click', () => void toggleDnd());
    $('#ccTileShot')?.addEventListener('click', (e) => { e.stopPropagation(); window.__suppressWakeUntil = Date.now() + 2500;
      // Tuck the island away first so it isn't in its own screenshot.
      try { window.__shrinkIsland?.(); } catch {}
      setTimeout(() => { void api().screenshot?.(); }, 700); // after .42s morph + window shrink
    });
    $('#extraIconsBtn')?.addEventListener('click', () => { void api().toggleDesktopIcons?.(); });
    renderCalendar();
    // Delay first data poll so dock startup is never blocked by extras.
    setTimeout(() => { void refresh(); setInterval(() => { if (document.hidden) return; void refresh(); }, 60000); }, 600); // tucked still polls: unread slide-out depends on it
  });
})();
