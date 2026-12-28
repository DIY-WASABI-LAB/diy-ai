/* ============================================================
   DIY-AI · 2026 网站改版
   - 数据来自 /api/config、/api/health、/api/cards
   - 素材板块：图片素材由站内直接提供 4K 主图下载，其余尺寸按需实时生成；旧素材条目已清理
   - 纯原生 JS，无第三方依赖
   ============================================================ */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const IC = {
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    download: '<path d="M12 3v12m0 0l-4-4m4 4l4-4M4 19h16"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M10 5H5a1 1 0 00-1 1v13a1 1 0 001 1h13a1 1 0 001-1v-5"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 01-1-1V4a1 1 0 011-1h10a1 1 0 011 1v1"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    chip: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    book: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3V4z"/><path d="M8 4v13"/>',
    cards: '<rect x="3" y="7" width="12" height="14" rx="2"/><path d="M8 3h11a2 2 0 012 2v12"/>',
    link: '<circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="6" r="2.4"/><circle cx="18" cy="18" r="2.4"/><path d="M8.3 10.9l7.4-3.8M8.3 13.1l7.4 3.8"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
    terminal: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9l3 3-3 3M13 15h4"/>',
    puzzle: '<path d="M9 3h4v3a2 2 0 104 0V3h4v6h-3a2 2 0 100 4h3v5h-5v-3a2 2 0 10-4 0v3H5v-5h3a2 2 0 100-4H5V3h4z"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5 5-2z"/>',
    phone: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10 18.5h4"/>',
    desktop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    play: '<path d="M8 5l11 7-11 7V5z"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
  };
  const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const attr = esc;
  const safeUrl = (u, fb = '#') => {
    const s = String(u == null ? '' : u).trim();
    if (!s) return fb;
    if (/^(https?:\/\/|\/|#|mailto:)/i.test(s)) return s;
    return fb;
  };
  // 把本站裸域 / www 的绝对地址剥成相对路径，保证在 www 或裸域打开都走同源、不跨子域丢 Cookie。
  const siteRelUrl = (u) => {
    const s = String(u == null ? '' : u).trim();
    const m = s.match(/^https?:\/\/(?:www\.)?jiemoai\.work(\/.*)?$/i);
    return m ? (m[1] || '/') : s;
  };
  function inlineMd(raw) {
    let t = esc(raw);
    t = t.replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (m, label, url) => `<a href="${attr(safeUrl(url, '#'))}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    t = t.replace(/`([^`]+)`/g, (m, code) => `<code>${code}</code>`);
    t = t.replace(/\*\*([^*]+)\*\*/g, (m, x) => `<strong>${x}</strong>`);
    t = t.replace(/(^|\s)\*([^*\s][^*]*)\*/g, (m, pre, x) => `${pre}<em>${x}</em>`);
    return t;
  }
  function mdToHtml(md) {
    const lines = String(md == null ? '' : md).split(/\r?\n/);
    const out = [];
    let listType = null;
    let items = [];
    let inCode = false;
    let codeBuf = [];
    const closeList = () => {
      if (listType) { out.push(`<${listType}>${items.join('')}</${listType}>`); listType = null; items = []; }
    };
    for (const raw of lines) {
      if (/^```/.test(raw.trim())) {
        closeList();
        if (!inCode) { inCode = true; codeBuf = []; }
        else { inCode = false; out.push(`<pre><code>${esc(codeBuf.join('\n'))}</code></pre>`); }
        continue;
      }
      if (inCode) { codeBuf.push(raw); continue; }
      const s = raw.trim();
      if (!s) { closeList(); continue; }
      let m;
      if ((m = s.match(/^###\s+(.*)/))) { closeList(); out.push(`<h3>${inlineMd(m[1])}</h3>`); }
      else if ((m = s.match(/^##\s+(.*)/))) { closeList(); out.push(`<h2>${inlineMd(m[1])}</h2>`); }
      else if ((m = s.match(/^#\s+(.*)/))) { closeList(); out.push(`<h1>${inlineMd(m[1])}</h1>`); }
      else if ((m = s.match(/^(-|\*)\s+(.*)/))) {
        if (listType !== 'ul') { closeList(); listType = 'ul'; }
        items.push(`<li>${inlineMd(m[2])}</li>`);
      }
      else if ((m = s.match(/^\d+[.)]\s+(.*)/))) {
        if (listType !== 'ol') { closeList(); listType = 'ol'; }
        items.push(`<li>${inlineMd(m[1])}</li>`);
      }
      else if (/^>\s?/.test(s)) { closeList(); out.push(`<blockquote>${inlineMd(s.replace(/^>\s?/, ''))}</blockquote>`); }
      else if (/^(-{3,}|\*{3,})$/.test(s)) { closeList(); out.push('<hr>'); }
      else { closeList(); out.push(`<p>${inlineMd(s)}</p>`); }
    }
    closeList();
    if (inCode) out.push(`<pre><code>${esc(codeBuf.join('\n'))}</code></pre>`);
    return out.join('\n');
  }
  const fmtNum = (n) => new Intl.NumberFormat('zh-CN').format(Number(n) || 0);
  const fmtSize = (v) => {
    if (typeof v === 'number' && isFinite(v)) {
      if (v >= 1048576) return (v / 1048576).toFixed(2) + ' MB';
      if (v >= 1024) return (v / 1024).toFixed(1) + ' KB';
      return v + ' B';
    }
    return String(v || '—');
  };
  const fmtDate = (s) => {
    if (!s) return '—';
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[1]}.${m[2]}.${m[3]}` : String(s);
  };
  const shortSha = (s) => (s ? String(s).slice(0, 10) + '…' + String(s).slice(-6) : '—');
  const normalizeDownloadMirror = (m) => {
    if (typeof m === 'string') m = { url: m };
    if (!m || typeof m !== 'object') return null;
    const url = safeUrl(m.url || m.href || '', '');
    if (!url || url === '#') return null;
    const provider = String(m.provider || m.type || '').trim().toLowerCase() || (/pan\.baidu\.com/i.test(url) ? 'baidu' : 'mirror');
    return {
      provider,
      label: String(m.label || (provider === 'baidu' ? '百度网盘（较快）' : '下载镜像')).trim(),
      url,
      code: String(m.code || m.extractCode || '').trim(),
      validity: String(m.validity || m.expire || m.expires || '').trim(),
      note: String(m.note || '百度网盘下载较快；主站直链与网盘的内容、版本、SHA256 相同。').trim(),
      autoFill: m.autoFill !== false,
    };
  };
  const downloadMirrors = (d) => {
    if (!d || typeof d !== 'object') return [];
    const out = [];
    const add = (m) => {
      const x = normalizeDownloadMirror(m);
      if (x && !out.some((y) => y.url === x.url && y.label === x.label)) out.push(x);
    };
    if (Array.isArray(d.mirrors)) d.mirrors.forEach(add);
    add(d.downloadMirror);
    add(d.baidu);
    return out;
  };
  const readLabel = (r) => {
    const s = String(r == null ? '' : r).trim();
    if (!s) return '';
    if (/^\d+$/.test(s)) return s + ' 分钟';
    return s.replace(/\s*min(?:ute)?s?/i, ' 分钟');
  };
  const initials = (name) => {
    const t = String(name || '').replace(/[【】\[\]（）()·\s\-_/|:：]/g, '');
    return (t || '卡').slice(0, 2);
  };
  const qs = (obj) => {
    const p = new URLSearchParams();
    Object.keys(obj).forEach((k) => { if (obj[k] != null && obj[k] !== '' && obj[k] !== 'all' && obj[k] !== 'default') p.set(k, obj[k]); });
    const s = p.toString();
    return s ? '?' + s : '';
  };
  const debounce = (fn, ms = 150) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const isInApp = () => {
    try { return /; wv\)/i.test(navigator.userAgent) || /DIYAI/i.test(navigator.userAgent) || !!window.DIYAI; } catch (e) { return false; }
  };
  const prefersReduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  /* ---------------- Feature copy ---------------- */

  /* ---------------- State ---------------- */
  const state = {
    config: null, apiOk: null, bootError: null,
    cardsAll: [], cardsTotal: 0, cats: [], cardGenres: {}, downloads: [], navCats: [], featured: [], signinTotal: null, cards: { q: '', cat: 'all', genre: 'all', sort: 'default', limit: 24 }, nav: { q: '', cat: 'all' },
    route: { name: 'home', parts: [], q: {} }, cleanups: [], revealObs: null, countObs: null, lastFocus: null, modalToken: 0, toastTimer: null,
    cardsReady: false, blogReady: false, phoneTarget: null,
  };
  const PHONE_MODELS = [
    ['iPhone 16 Pro Max', 1320, 2868, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 16 Pro', 1206, 2622, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 16 Plus', 1290, 2796, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 16', 1179, 2556, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 15 Pro Max', 1290, 2796, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 15 Pro', 1179, 2556, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 15 Plus', 1290, 2796, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 15', 1179, 2556, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 14 Pro Max', 1290, 2796, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 14 Pro', 1179, 2556, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 14 Plus', 1284, 2778, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 14', 1170, 2532, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 13 Pro Max', 1284, 2778, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 13', 1170, 2532, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 12', 1170, 2532, 'apple 苹果 iphone 苹果手机'],
    ['iPhone 11', 828, 1792, 'apple 苹果 iphone 苹果手机'],
    ['iPhone SE 3', 750, 1334, 'apple 苹果 iphone se 苹果手机'],
    ['华为 Mate 70 Pro+', 1316, 2832, 'huawei 华为 华为手机 mate70 mate70pro'],
    ['华为 Mate 60 Pro', 1260, 2720, 'huawei 华为 华为手机 mate60 mate60pro'],
    ['华为 Mate 60', 1216, 2688, 'huawei 华为 华为手机 mate60'],
    ['华为 Pura 70 Ultra', 1260, 2844, 'huawei 华为 华为手机 pura70 pura70ultra'],
    ['华为 Pura 70 Pro', 1260, 2844, 'huawei 华为 华为手机 pura70 pura70pro'],
    ['华为 Pura 70', 1256, 2760, 'huawei 华为 华为手机 pura70'],
    ['华为 nova 12', 1084, 2412, 'huawei 华为 华为手机 nova12'],
    ['华为 Mate X5', 1080, 2504, 'huawei 华为 华为手机 matex5'],
    ['小米 15 Pro', 1440, 3200, 'xiaomi 小米 小米手机 红米 15pro mi15pro'],
    ['小米 15', 1200, 2670, 'xiaomi 小米 小米手机 红米 mi15'],
    ['小米 14 Ultra', 1440, 3200, 'xiaomi 小米 小米手机 红米 mi14ultra'],
    ['小米 14 Pro', 1440, 3200, 'xiaomi 小米 小米手机 红米 mi14pro'],
    ['小米 14', 1200, 2670, 'xiaomi 小米 小米手机 红米 mi14'],
    ['小米 13', 1080, 2400, 'xiaomi 小米 小米手机 红米 mi13'],
    ['Redmi K80 Pro', 1440, 3200, 'xiaomi redmi 红米 小米 红米手机 k80pro'],
    ['Redmi K80', 1440, 3200, 'xiaomi redmi 红米 小米 红米手机 k80'],
    ['Redmi Note 14 Pro+', 1220, 2712, 'xiaomi redmi 红米 小米 红米手机 note14'],
    ['vivo X200 Pro', 1260, 2800, 'vivo 维沃 x200 x200pro'],
    ['vivo X200', 1260, 2800, 'vivo 维沃 x200'],
    ['vivo X100 Pro', 1260, 2800, 'vivo 维沃 x100 x100pro'],
    ['vivo X100s', 1260, 2800, 'vivo 维沃 x100s'],
    ['vivo X100', 1260, 2800, 'vivo 维沃 x100'],
    ['vivo X90 Pro', 1260, 2800, 'vivo 维沃 x90 x90pro'],
    ['vivo S20', 1260, 2800, 'vivo 维沃 s20'],
    ['vivo Y300 Pro', 1080, 2392, 'vivo 维沃 y300 y300pro'],
    ['iQOO 13', 1440, 3168, 'vivo iqoo 爱酷 13'],
    ['iQOO 12', 1260, 2800, 'vivo iqoo 爱酷 12'],
    ['OPPO Find X8 Pro', 1264, 2780, 'oppo 欧珀 findx8 findx8pro'],
    ['OPPO Find X8', 1256, 2760, 'oppo 欧珀 findx8'],
    ['OPPO Find X7 Ultra', 1440, 3168, 'oppo 欧珀 findx7 findx7ultra'],
    ['OPPO Reno 13 Pro', 1240, 2772, 'oppo 欧珀 reno13 reno13pro'],
    ['OPPO Reno 12', 1080, 2412, 'oppo 欧珀 reno12'],
    ['一加 13', 1440, 3168, 'oneplus 一加 13'],
    ['一加 12', 1440, 3168, 'oneplus 一加 12'],
    ['一加 Ace 3', 1264, 2780, 'oneplus 一加 ace3'],
    ['三星 Galaxy S24 Ultra', 1440, 3120, 'samsung 三星 s24 s24ultra galaxy'],
    ['三星 Galaxy S24+', 1440, 3120, 'samsung 三星 s24plus galaxy'],
    ['三星 Galaxy S24', 1080, 2340, 'samsung 三星 s24 galaxy'],
    ['三星 Galaxy S23 Ultra', 1440, 3088, 'samsung 三星 s23 s23ultra galaxy'],
    ['三星 Galaxy S23', 1080, 2340, 'samsung 三星 s23 galaxy'],
    ['荣耀 Magic7 Pro', 1280, 2800, 'honor 荣耀 magic7 magic7pro'],
    ['荣耀 Magic6 Pro', 1280, 2800, 'honor 荣耀 magic6 magic6pro'],
    ['荣耀 200', 1200, 2664, 'honor 荣耀 200'],
    ['荣耀 X60', 1080, 2376, 'honor 荣耀 x60'],
    ['realme GT7 Pro', 1264, 2780, 'realme 真我 gt7 gt7pro'],
    ['魅族 21', 1080, 2340, 'meizu 魅族 21'],
    ['Google Pixel 9 Pro XL', 1344, 2992, 'google pixel 谷歌 9proxl'],
    ['Google Pixel 9', 1080, 2424, 'google pixel 谷歌 9'],
    ['Nothing Phone 2a', 1080, 2412, 'nothing phone 2a'],
  ].map(([name, w, h, alias], idx) => ({ idx, name, w, h, keys: (name + ' ' + alias).toLowerCase().replace(/[\s\-_+]+/g, '') }));
  function renderPhoneResults(query) {
    const box = $('#materialPhoneResults'); if (!box) return;
    const q = String(query || '').toLowerCase().replace(/[\s\-_+]+/g, '');
    const list = (q ? PHONE_MODELS.filter((m) => m.keys.includes(q)) : PHONE_MODELS.slice(0, 24)).slice(0, 30);
    if (!list.length) {
      box.innerHTML = '<div class="cm-phone-empty">未找到匹配手机型号，试试品牌或型号关键词（如 iPhone 15、小米 14、vivo X100）</div>';
      box.hidden = false; return list;
    }
    box.innerHTML = list.map((m) => `<button class="cm-phone-opt" type="button" data-phone-pick="${m.idx}"><b>${esc(m.name)}</b><span>${m.w}×${m.h}</span></button>`).join('');
    box.hidden = false;
    return list;
  }
  function setPhoneModel(idx) {
    const m = PHONE_MODELS.find((x) => x.idx === Number(idx)); if (!m) return;
    state.phoneTarget = m;
    const input = $('#materialPhoneSearch'); if (input) input.value = m.name;
    const match = $('#materialPhoneMatch'); if (match) match.textContent = `已匹配：${m.name} · ${m.w}×${m.h}`;
    const box = $('#materialPhoneResults'); if (box) box.hidden = true;
  }
  function closeCropOverlay() { const el = $('#materialCropOverlay'); if (el) el.remove(); }
  function openPhoneCrop(model) {
    const mc = $('#modalCard'); const mid = mc && mc.dataset.materialId; if (!mid || !model) return;
    closeCropOverlay();
    const pct = Math.min(100, ((model.w / model.h) / (16 / 9)) * 100);
    const el = document.createElement('div'); el.className = 'cm-crop-overlay'; el.id = 'materialCropOverlay';
    el.innerHTML = `<div class="cm-crop-panel" role="dialog" aria-modal="true" aria-label="裁剪并下载">
      <div class="cm-crop-head"><b>裁剪并下载</b><span>${esc(model.name)} · ${model.w}×${model.h}</span></div>
      <div class="cm-crop-stage" id="materialCropStage"><img src="/api/material/file?id=${encodeURIComponent(mid)}&res=preview" alt="" draggable="false"><div class="cm-crop-frame" id="materialCropFrame"><span class="cm-crop-grip">↔</span></div></div>
      <div class="cm-crop-tip">左右拖动裁剪框，选择你想保留的画面；不会自动替你确定裁剪位置。</div>
      <input type="range" class="cm-crop-range" id="materialCropRange" min="0" max="1000" value="500" aria-label="裁剪位置">
      <div class="cm-crop-actions"><button class="btn btn-ghost" type="button" data-crop-cancel>取消</button><button class="btn btn-primary" type="button" data-crop-confirm disabled>裁剪并下载 <em>${model.w}×${model.h}</em></button></div>
    </div>`;
    document.body.appendChild(el);
    const stage = el.querySelector('.cm-crop-stage'); const frame = el.querySelector('.cm-crop-frame');
    const range = el.querySelector('#materialCropRange'); const confirm = el.querySelector('[data-crop-confirm]');
    frame.style.width = pct.toFixed(3) + '%';
    let x = 0.5; let touched = false;
    const apply = () => { frame.style.left = (x * (100 - pct)).toFixed(3) + '%'; range.value = Math.round(x * 1000); };
    const touch = () => { if (!touched) { touched = true; confirm.disabled = false; } };
    apply();
    const travel = () => Math.max(1, stage.clientWidth - stage.clientWidth * pct / 100);
    frame.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      try { frame.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      const startX = e.clientX; const sx = x; const tr = travel();
      const onMove = (ev) => { x = Math.max(0, Math.min(1, sx + (ev.clientX - startX) / tr)); apply(); touch(); };
      const onUp = () => { frame.removeEventListener('pointermove', onMove); frame.removeEventListener('pointerup', onUp); frame.removeEventListener('pointercancel', onUp); };
      frame.addEventListener('pointermove', onMove); frame.addEventListener('pointerup', onUp); frame.addEventListener('pointercancel', onUp);
    });
    stage.addEventListener('pointerdown', (e) => {
      if (e.target === frame || frame.contains(e.target)) return;
      const r = stage.getBoundingClientRect(); const fw = r.width * pct / 100; const tr = Math.max(1, r.width - fw);
      x = Math.max(0, Math.min(1, (e.clientX - r.left - fw / 2) / tr)); apply(); touch();
    });
    range.addEventListener('input', () => { x = Math.max(0, Math.min(1, Number(range.value) / 1000)); apply(); touch(); });
    el.addEventListener('click', (e) => { if (e.target === el) closeCropOverlay(); });
    confirm.addEventListener('click', () => { if (!touched) return; downloadMaterialFile(mid, 'phone', null, confirm, { w: model.w, h: model.h, x, label: model.name }); });
  }
  const cardsTotalCount = () => {
    const n = Number(state.cardsTotal);
    return Number.isFinite(n) && n >= 0 ? n : (Array.isArray(state.cardsAll) ? state.cardsAll.length : 0);
  };


  /* ---------------- Card helpers ---------------- */
  const MATERIAL_CATEGORIES = ['图片素材', '3D素材', '其他素材'];
  // 每类素材一个独立页面：分类名与子路由段互映射。
  const CARD_ROUTE_BY_CAT = { '图片素材': 'image', '3D素材': '3d', '其他素材': 'other' };
  const CARD_CAT_BY_ROUTE = { image: '图片素材', '3d': '3D素材', other: '其他素材' };
  const cardRouteKey = (cat) => CARD_ROUTE_BY_CAT[cat] || 'image';
  function isMaterialEntry(r) {
    if (!r || !r.name) return false;
    const kind = String(r.kind || r.installType || '').toLowerCase();
    const group = String(r.group || '');
    const category = String(r.category || '');
    return kind === 'material' || group.includes('素材') || MATERIAL_CATEGORIES.includes(category);
  }
  function isCardOrMaterial(r) {
    if (!r || !r.name) return false;
    if (isMaterialEntry(r)) return true;
    const kind = r.kind || r.installType || 'mod';
    return kind === 'mod' || /角色/.test(String(r.group || ''));
  }
  const cardName = (r) => String(r.name || r.id || '素材');
  const cardCat = (r) => String(r.category || '其他');
  const cardGenre = (r) => String(r.genre || (r.tags && r.tags[0]) || '');
  const cardGenreExact = (r) => String(r.genre || '').trim();
  const cardDesc = (r) => String(r.desc || r.description || r.excerpt || '');
  // 一级素材分类常驻：固定三类按顺序补齐，暂无条目标 soon；历史遗留分类追加在后。
  function materialCatsList(counts) {
    const out = MATERIAL_CATEGORIES.map((name) => ({ name, count: counts[name] || 0, soon: !counts[name] }));
    Object.keys(counts)
      .filter((name) => !MATERIAL_CATEGORIES.includes(name))
      .sort((a, b) => counts[b] - counts[a])
      .forEach((name) => out.push({ name, count: counts[name], soon: false }));
    return out;
  }
  function cardCover(r) {
    let u = safeUrl(r.cover || r.coverUrl || '', '');
    if (u) return siteRelUrl(u);
    return '';
  }
  function setCardHidden(el, hidden) {
    if (!el) return;
    el.hidden = !!hidden;
    // .chip-row/.load-more-row 的 display:flex 会覆盖浏览器对 [hidden] 的默认隐藏。
    el.style.display = hidden ? 'none' : '';
  }
  function coverHTML(item, cls = 'cover-img') {
    const u = cardCover(item);
    return u ? `<img class="${cls}" src="${attr(u)}" alt="" loading="lazy" decoding="async">` : '';
  }

  /* ---------------- Chrome ---------------- */
  function setStatus() {
    const ok = state.apiOk === true;
    const pill = $('#apiStatus');
    if (pill) {
      pill.classList.toggle('ok', ok); pill.classList.toggle('err', state.apiOk === false);
      const t = pill.querySelector('span'); if (t) t.textContent = ok ? '后台在线' : (state.apiOk === false ? '后台离线' : '连接后台');
    }
    const dot = $('#footerStatusDot'); if (dot) { dot.classList.toggle('ok', ok); dot.classList.toggle('err', state.apiOk === false); }
    const fs = $('#footerStatus'); if (fs) fs.textContent = ok ? '后台在线 · 数据实时同步' : (state.apiOk === false ? '后台离线 · 显示上次数据' : '连接后台中…');
  }

  /* ---------------- Reveal / counters / tilt / hero ---------------- */
  function runCleanups() {
    state.cleanups.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
    state.cleanups = [];
    if (state.revealObs) { state.revealObs.disconnect(); state.revealObs = null; }
    if (state.countObs) { state.countObs.disconnect(); state.countObs = null; }
  }
  function initReveal(root) {
    const els = $$('[data-reveal]', root || document);
    if (!els.length) return;
    if (!('IntersectionObserver' in window) || prefersReduced()) { els.forEach((el) => el.classList.add('is-in')); return; }
    if (state.revealObs) state.revealObs.disconnect();
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); obs.unobserve(en.target); }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    els.forEach((el, i) => {
      if (el.dataset.revealDelay) el.style.setProperty('--d', el.dataset.revealDelay + 'ms');
      else if (!el.style.getPropertyValue('--d')) el.style.setProperty('--d', Math.min(i % 8, 7) * 55 + 'ms');
      obs.observe(el);
    });
    state.revealObs = obs;
  }
  function initCounters(root) {
    const els = $$('[data-count]', root || document);
    if (!els.length) return;
    const setVal = (el) => {
      const target = Number(el.dataset.count) || 0;
      const suffix = el.dataset.suffix || '';
      const raw = el.dataset.raw === '1';
      el.textContent = (raw ? String(target) : fmtNum(target)) + suffix;
    };
    if (!('IntersectionObserver' in window) || prefersReduced()) { els.forEach(setVal); return; }
    if (state.countObs) state.countObs.disconnect();
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target; obs.unobserve(el);
        const target = Number(el.dataset.count) || 0; const suffix = el.dataset.suffix || '';
        const start = performance.now(); const dur = 1000;
        const tick = (now) => {
          const t = Math.min(1, (now - start) / dur); const e = 1 - Math.pow(1 - t, 3);
          el.textContent = fmtNum(Math.round(target * e)) + suffix;
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.4 });
    els.forEach((el) => obs.observe(el));
    state.countObs = obs;
  }
  function initTilt() {
    if (prefersReduced()) return;
    const onMove = (e) => {
      const el = e.target.closest('.feature, .release-card, .eco-card, .plugin-card, .detail-visual, .nav-card');
      if (el) {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        el.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      }
      const tiltEl = e.target.closest('.feature, .release-card');
      if (tiltEl && e.pointerType !== 'touch') {
        const r = tiltEl.getBoundingClientRect();
        const ry = ((e.clientX - r.left) / r.width - 0.5) * 7;
        const rx = -((e.clientY - r.top) / r.height - 0.5) * 5;
        tiltEl.style.setProperty('--rx', rx.toFixed(2) + 'deg');
        tiltEl.style.setProperty('--ry', ry.toFixed(2) + 'deg');
      }
    };
    const onOut = (e) => {
      const el = e.target.closest('.feature, .release-card');
      if (el && !el.contains(e.relatedTarget)) { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); }
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerout', onOut, true);
  }
  function initHero() {
    const canvas = $('#heroCanvas'); const stage = $('.hero-stage');
    if (stage && !prefersReduced()) {
      const onMove = (e) => {
        const r = stage.getBoundingClientRect();
        const px = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
        const py = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
        stage.style.setProperty('--px', px.toFixed(3)); stage.style.setProperty('--py', py.toFixed(3));
      };
      const onLeave = () => { stage.style.setProperty('--px', 0); stage.style.setProperty('--py', 0); };
      stage.addEventListener('pointermove', onMove, { passive: true });
      stage.addEventListener('pointerleave', onLeave);
      state.cleanups.push(() => { stage.removeEventListener('pointermove', onMove); stage.removeEventListener('pointerleave', onLeave); });
    }
    if (!canvas || prefersReduced()) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    let w = 0, h = 0, dpr = 1, raf = 0, alive = true, dots = [];
    const mouse = { x: -9999, y: -9999 };
    const resize = () => {
      const r = canvas.getBoundingClientRect(); w = r.width; h = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(w * dpr)); canvas.height = Math.max(1, Math.floor(h * dpr)); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.max(22, Math.min(72, Math.floor(w * h / 16000)));
      dots = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.22, vy: (Math.random() - 0.5) * 0.22, r: Math.random() * 1.5 + 0.5 }));
    };
    const draw = () => {
      if (!alive) return;
      ctx.clearRect(0, 0, w, h);
      for (const d of dots) {
        d.x += d.vx; d.y += d.vy;
        if (d.x < -10) d.x = w + 10; if (d.x > w + 10) d.x = -10;
        if (d.y < -10) d.y = h + 10; if (d.y > h + 10) d.y = -10;
      }
      for (let i = 0; i < dots.length; i++) {
        const a = dots[i];
        for (let j = i + 1; j < dots.length; j++) {
          const b = dots[j]; const dx = a.x - b.x, dy = a.y - b.y; const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 128) {
            ctx.strokeStyle = `rgba(107,138,26,${(1 - dist / 128) * 0.22})`; ctx.lineWidth = 0.7;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
        const md = Math.hypot(a.x - mouse.x, a.y - mouse.y);
        if (md < 170) { ctx.strokeStyle = `rgba(168,111,11,${(1 - md / 170) * 0.28})`; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke(); }
        ctx.fillStyle = md < 150 ? 'rgba(168,111,11,.75)' : 'rgba(107,138,26,.7)';
        ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    const onMove = (e) => { const r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; };
    const onLeave = () => { mouse.x = -9999; mouse.y = -9999; };
    const onVis = () => { if (document.hidden) { alive = false; cancelAnimationFrame(raf); } else if (!alive) { alive = true; draw(); } };
    resize(); draw();
    window.addEventListener('resize', resize); window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave); document.addEventListener('visibilitychange', onVis);
    state.cleanups.push(() => { alive = false; cancelAnimationFrame(raf); window.removeEventListener('resize', resize); window.removeEventListener('pointermove', onMove); document.removeEventListener('mouseleave', onLeave); document.removeEventListener('visibilitychange', onVis); });
  }

  /* ---------------- Shared markup ---------------- */
  function releaseCardHTML(d, full = false) {
    const isApk = /android|apk/i.test(String(d.platform || d.id || ''));
    const icon = isApk ? 'phone' : 'desktop';
    const sha = d.sha256 || d.sha || '';
    const variants = Array.isArray(d.variants) && d.variants.length ? d.variants : [{ key: 'main', label: isApk ? 'Android' : 'Windows', url: d.url, size: d.sizeText || fmtSize(d.size), version: d.version }];
    const mirrors = full ? downloadMirrors(d) : [];
    const mirrorBtns = mirrors.map((m) => `<a class="btn btn-ghost btn-sm release-mirror" href="${attr(m.url)}" target="_blank" rel="noopener noreferrer"><span>${ic('external')}</span>${esc(m.label)}</a>`).join('');
    const mirrorNotes = mirrors.map((m) => `<div class="release-mirror-note">${esc(m.note)}${m.code ? ` 提取码：<code>${esc(m.code)}</code>${m.autoFill ? '（链接已自动填充）' : ''}` : ''}${m.validity ? ` · ${esc(m.validity)}` : ''}</div>`).join('');
    const platLabel = isApk ? '安卓' : 'Windows';
    const btns = variants.filter((v) => v && safeUrl(v.url, '') !== '').map((v, i) => {
      const fb = v.fallbackUrl || d.fallbackUrl || '';
      return `<a class="btn ${i === 0 ? 'btn-primary' : 'btn-ghost'} btn-sm" href="${attr(safeUrl(v.url))}"${fb ? ` data-fallback="${attr(fb)}"` : ''} download><span>${ic('download')}</span>${platLabel}</a>`;
    }).join('');
    const note = String(d.note || '');
    const features = Array.isArray(d.features) ? d.features.map((x) => String(x == null ? '' : x).trim()).filter(Boolean) : [];
    const infoUrl = safeUrl(d.infoUrl || '', '');
    const infoLabel = String(d.infoLabel || '查看完整功能介绍').trim();
    const changelog = String(d.changelog || (isApk && !infoUrl ? (state.config && state.config.mobileApp && state.config.mobileApp.changelog) || '' : ''));
    const searchText = [
      d.id, d.name, d.platform, d.version, d.sizeText || fmtSize(d.size),
      d.note, d.changelog, isApk ? '安卓 android apk 手机' : 'windows 电脑 pc zip',
      ...(Array.isArray(d.features) ? d.features : []),
      ...(Array.isArray(d.variants) ? d.variants.map((v) => [v && v.label, v && v.version, v && v.note].join(' ')) : []),
    ].filter(Boolean).join(' ').toLowerCase().replace(/\s+/g, ' ');
    const extra = full ? `
      ${features.length ? `<ul class="release-features">${features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
      <div class="release-actions">${btns || '<span class="tag">下载地址待后台填写</span>'}${infoUrl ? `<a class="btn btn-ghost btn-sm release-info" href="${attr(infoUrl)}"><span>${ic('book')}</span>${esc(infoLabel)}</a>` : ''}${mirrorBtns}${sha ? `<button class="icon-btn" type="button" data-copy="${attr(sha)}" title="复制 SHA256" aria-label="复制 SHA256">${ic('copy')}</button>` : ''}</div>
      ${sha ? `<div class="release-sha"><span>SHA256</span><code>${esc(sha)}</code></div>` : ''}
      ${mirrorNotes}
      ${changelog ? `<details class="release-changelog"><summary>查看更新日志</summary><p>${esc(changelog)}</p></details>` : ''}
    ` : `
      <div class="release-actions">${btns || '<span class="tag">下载地址待后台填写</span>'}</div>
      <div class="release-foot"><span>${esc(d.platform || (isApk ? 'Android' : 'Windows'))} · ${esc(d.sizeText || fmtSize(d.size))}</span><span>后台实时下发</span></div>
    `;
    return `
      <article class="release-card" data-reveal data-tilt data-search="${attr(searchText)}">
        <div class="release-inner">
          <div class="release-top">
            <div class="release-os">
              <span class="release-icon">${ic(icon)}</span>
              <div><small>${esc(isApk ? 'ANDROID APP' : 'WINDOWS APP')}</small><div class="release-name">${esc(d.name || (isApk ? 'DIY-AI 手机端' : 'DIY-AI 模型装载器'))}</div></div>
            </div>
            <span class="release-badge"><i></i>${esc(d.status === 'on' ? 'ONLINE' : 'RELEASE')}</span>
          </div>
          <div class="release-version"><strong>${esc(d.version || '—')}</strong><span>${esc(isApk ? 'Android 端 · APK' : 'PC 端 · Windows')} · ${esc(d.sizeText || fmtSize(d.size) || '大小待公布')}</span></div>
          ${full ? (note ? `<div class="release-note">${esc(note)}</div>` : '') : `<div class="release-note">${esc(note || '本地优先的 DIY-AI 客户端')}</div>`}
          ${full ? '' : `<div class="release-sha"><span>SHA256</span><code>${esc(shortSha(sha))}</code>${sha ? `<button class="icon-btn" type="button" data-copy="${attr(sha)}" title="复制 SHA256" aria-label="复制 SHA256">${ic('copy')}</button>` : ''}</div>`}
          ${extra}
        </div>
      </article>`;
  }
  function cardHTML(r) {
    const cover = cardCover(r); const name = cardName(r);
    const sub = cardGenre(r) || cardCat(r);
    return `
      <article class="card" data-reveal data-card-open="${attr(r.id)}" tabindex="0" role="button" aria-label="查看素材 ${attr(name)}">
        <div class="card-cover ${cover ? '' : 'no-cover'}">
          ${cover ? `<img class="cover-img" src="${attr(cover)}" alt="" loading="lazy" decoding="async"><span class="cover-fallback">${esc(initials(name))}</span>` : `<span class="cover-fallback" style="display:flex">${esc(initials(name))}</span>`}
          <span class="card-cat"><i></i>${esc(cardCat(r))}</span>
          ${isImageMaterial(r) ? '<span class="card-res">4K</span>' : ''}
          ${aiLabelHTML(r)}
        </div>
        <div class="card-body">
          <h3 class="card-title">${esc(name)}</h3>
          <p class="card-desc">${esc(cardDesc(r))}</p>
          <div class="card-foot"><span class="card-genre">${esc(sub)}</span><span>${esc(r.updated ? fmtDate(r.updated) : (r.version || 'v1.0'))}</span></div>
        </div>
      </article>`;
  }
  function navCardHTML(it, i = 0) {
    const u = safeUrl(it.url, '#');
    const host = (() => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } })();
    return `
      <a class="nav-card" href="${attr(u)}" target="_blank" rel="noopener noreferrer" data-reveal>
        <span class="nav-card-icon">${esc(initials(it.name).slice(0, 1))}</span>
        <span class="nav-card-body">
          <span class="nav-card-name">${esc(it.name)}<span class="ext">${esc(host)}</span></span>
          ${it.tag ? `<span class="nav-card-tag">${esc(it.tag)}</span>` : ''}
          ${it.desc ? `<span class="nav-card-desc">${esc(it.desc)}</span>` : ''}
        </span>
        <span class="nav-card-arrow">${ic('external')}</span>
      </a>`;
  }

  /* ---------------- Card filtering ---------------- */
  function filteredCards() {
    const { q, cat, genre, sort } = state.cards;
    let arr = (state.cardsOrdered || state.cardsAll).slice();
    if (cat && cat !== 'all') arr = arr.filter((r) => cardCat(r) === cat);
    if (genre && genre !== 'all') arr = arr.filter((r) => cardGenreExact(r) === genre);
    const kw = String(q || '').trim().toLowerCase();
    if (kw) arr = arr.filter((r) => [r.name, r.id, r.desc, r.category, r.genre, r.pkg].some((v) => String(v || '').toLowerCase().includes(kw)));
    if (sort === 'name') arr.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN'));
    else if (sort === 'updated') arr.sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
    else if (sort === 'downloads') arr.sort((a, b) => (Number(String(b.downloads || '0').replace(/[^\d]/g, '')) || 0) - (Number(String(a.downloads || '0').replace(/[^\d]/g, '')) || 0));
    return arr;
  }
  function syncCardsURL() {
    try {
      const { q, cat, genre, sort } = state.cards;
      history.replaceState(null, '', '#/cards/' + cardRouteKey(cat) + qs({ q, genre, sort }));
    } catch (e) { /* ignore */ }
  }
  function cardGenreOptions() {
    const cat = state.cards.cat;
    if (cat && cat !== 'all') return state.cardGenres[cat] || [];
    const merged = {};
    Object.values(state.cardGenres || {}).forEach((items) => items.forEach((x) => { merged[x.name] = (merged[x.name] || 0) + x.count; }));
    return Object.entries(merged).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN')).slice(0, 12).map(([name, count]) => ({ name, count }));
  }
  function updateCardGenreChips() {
    const wrap = $('#cardGenreChips');
    if (!wrap) return;
    let options = cardGenreOptions();
    const activeGenre = state.cards.genre || 'all';
    if (activeGenre !== 'all' && !options.some((x) => x.name === activeGenre)) {
      options = [{ name: activeGenre, count: state.cardsAll.filter((r) => cardGenreExact(r) === activeGenre && (state.cards.cat === 'all' || cardCat(r) === state.cards.cat)).length }].concat(options);
    }
    const signature = [state.cards.cat, activeGenre, options.map((x) => x.name + ':' + x.count).join('|')].join('>');
    if (wrap.dataset.signature !== signature) {
      wrap.innerHTML = `<span class="sub-chip-label">${state.cards.cat === 'all' ? '热门子类' : '子类'}</span>
        <button class="chip chip-sub ${activeGenre === 'all' ? 'active' : ''}" type="button" data-card-genre="all">全部</button>
        ${options.map((x) => `<button class="chip chip-sub ${activeGenre === x.name ? 'active' : ''}" type="button" data-card-genre="${attr(x.name)}">${esc(x.name)} <em>${fmtNum(x.count)}</em></button>`).join('')}`;
      wrap.dataset.signature = signature;
    }
    setCardHidden(wrap, options.length === 0);
  }
  function updateCardsView() {
    if (!state.cardsReady) return;
    updateCardGenreChips();
    const list = filteredCards(); const shown = list.slice(0, state.cards.limit);
    const grid = $('#cardsGrid'); if (!grid) return;
    grid.innerHTML = shown.map(cardHTML).join('');
    const count = $('#cardsCount');
    if (count) count.textContent = list.length ? `共 ${fmtNum(list.length)} 项 · 显示 ${fmtNum(shown.length)}` : '没有匹配的素材';
    const empty = $('#cardsEmpty'); setCardHidden(empty, !!shown.length);
    if (!shown.length) {
      const soonCat = state.cats.find((x) => x.name === state.cards.cat && x.soon);
      if (soonCat) {
        const h3 = empty.querySelector('h3'); const p = empty.querySelector('p');
        if (h3) h3.textContent = `${soonCat.name} 待开发`;
        if (p) p.textContent = '该分类素材正在准备中，可先浏览图片素材；上架后会自动出现在这里。';
      }
    }
    const more = $('#loadMoreWrap'); setCardHidden(more, list.length <= shown.length);
    const hint = $('#loadMoreHint'); if (hint) hint.textContent = list.length > shown.length ? `已显示 ${fmtNum(shown.length)} / ${fmtNum(list.length)}，继续加载更多` : '';
    $$('[data-card-cat]').forEach((el) => el.classList.toggle('active', (el.dataset.cardCat || 'all') === state.cards.cat));
    initReveal(grid);
  }

  /* ---------------- Views ---------------- */
  function viewNotFound() {
    return `<section class="section" style="padding-top:170px"><div class="container"><div class="empty-state" style="max-width:620px;margin:0 auto"><div class="empty-icon">${ic('compass')}</div><h3>这页还没写。</h3><p>你访问的地址不存在，或者内容已经搬走了。</p><div class="empty-actions"><a class="btn btn-primary btn-sm" href="#/">回首页</a><a class="btn btn-ghost btn-sm" href="#/cards">看素材</a></div></div></div></section>`;
  }

  /* ---------------- Route ---------------- */
  function parseRoute() {
    let raw = (location.hash || '#/').replace(/^#\/?/, '');
    const qi = raw.indexOf('?'); let q = {};
    if (qi >= 0) { const qsPart = raw.slice(qi + 1); raw = raw.slice(0, qi); try { q = Object.fromEntries(new URLSearchParams(qsPart)); } catch (e) { q = {}; } }
    const parts = raw.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    const name = parts[0] || 'home';
    return { name, parts, q };
  }
  function scrollTopNow() { try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); } }

  /* ---------------- Page init ---------------- */
  function initCardsPage() {
    updateCardsView();
    const input = $('#cardSearch');
    if (input) {
      input.value = state.cards.q || '';
      const onInput = debounce(() => { state.cards.q = input.value.trim(); state.cards.limit = 24; updateCardsView(); syncCardsURL(); }, 160);
      input.addEventListener('input', onInput);
    }
    const sort = $('#cardSort');
    if (sort) { sort.value = state.cards.sort || 'default'; sort.addEventListener('change', () => { state.cards.sort = sort.value; state.cards.limit = 24; updateCardsView(); syncCardsURL(); }); }
    const more = $('#loadMoreBtn');
    if (more) more.addEventListener('click', () => { state.cards.limit += 24; updateCardsView(); });
  }
  function navFiltered() {
    const { q, cat } = state.nav;
    const kw = String(q || '').trim().toLowerCase();
    const cats = state.navCats.filter((x) => cat === 'all' || x.cat === cat).map((x) => ({ cat: x.cat, items: x.items.filter((it) => !kw || [it.name, it.desc, it.tag].some((v) => String(v || '').toLowerCase().includes(kw))) })).filter((x) => x.items.length);
    return cats;
  }
  function updateNavView() {
    const cats = navFiltered(); const total = cats.reduce((n, x) => n + x.items.length, 0);
    const list = $('#navList'); if (!list) return;
    list.innerHTML = cats.map((x) => `<div class="nav-section"><div class="nav-cat-head"><h2 class="nav-cat-title">${esc(x.cat)}</h2><span class="nav-cat-count">${x.items.length} 个入口</span></div><div class="nav-grid">${x.items.map((it, i) => navCardHTML(it, i)).join('')}</div></div>`).join('');
    const empty = $('#navEmpty'); if (empty) empty.hidden = !!cats.length;
    const count = $('#navCount'); if (count) count.textContent = total ? `共 ${fmtNum(total)} 个入口` : '没有匹配的入口';
    $$('[data-nav-cat]').forEach((el) => el.classList.toggle('active', (el.dataset.navCat || 'all') === state.nav.cat));
    initReveal(list);
  }
  function initNavPage() {
    updateNavView();
    const input = $('#navSearch');
    if (input) {
      input.value = state.nav.q || '';
      const onInput = debounce(() => { state.nav.q = input.value.trim(); updateNavView(); try { history.replaceState(null, '', '#/nav' + qs(state.nav)); } catch (e) { /* ignore */ } }, 150);
      input.addEventListener('input', onInput);
    }
  }
  function initDownloadsPage() {
    const input = $('#downloadSearch');
    const grid = $('#downloadGrid');
    const count = $('#downloadCount');
    const empty = $('#downloadEmpty');
    const cards = grid ? Array.from(grid.querySelectorAll('.release-card')) : [];
    const apply = () => {
      const q = String(state.downloadsQuery || '').trim().toLowerCase();
      let shown = 0;
      cards.forEach((card) => {
        const hay = String(card.getAttribute('data-search') || '').toLowerCase();
        const hit = !q || hay.indexOf(q) >= 0;
        card.hidden = !hit;
        if (hit) { card.classList.add('is-in'); shown++; }
      });
      if (grid) { grid.hidden = shown === 0; grid.style.display = shown === 0 ? 'none' : ''; }
      if (empty) empty.hidden = shown !== 0;
      if (count) count.textContent = q ? `匹配 ${shown} / ${cards.length} 款` : `共 ${cards.length} 款`;
    };
    if (input) {
      input.value = state.downloadsQuery || '';
      input.addEventListener('input', debounce(() => {
        state.downloadsQuery = input.value.trim();
        apply();
        try { history.replaceState(null, '', '#/downloads' + qs({ q: state.downloadsQuery })); } catch (e) { /* ignore */ }
      }, 150));
    }
    apply();
  }

  /* ---------------- Modal / card detail ---------------- */
  function setModalOpen(open) {
    const modal = $('#modal'); if (!modal) return;
    const mc = $('#modalCard');
    if (open) {
      if (mc) mc.classList.toggle('material-modal', mc.dataset.material === '1');
      modal.hidden = false; document.body.classList.add('modal-open');
      if (mc) setTimeout(() => { try { mc.focus({ preventScroll: true }); } catch (e) { } }, 30);
    } else {
      if (mc) { mc.classList.remove('material-modal'); delete mc.dataset.material; delete mc.dataset.materialId; }
      modal.hidden = true; document.body.classList.remove('modal-open');
      if (state.lastFocus && typeof state.lastFocus.focus === 'function') { try { state.lastFocus.focus({ preventScroll: true }); } catch (e) { } }
      state.lastFocus = null;
    }
  }
  function closeModal() { state.modalToken++; setModalOpen(false); closeCropOverlay(); state.phoneTarget = null; const mc = $('#modalCard'); if (mc) mc.innerHTML = ''; }
  function modalLoading(r) {
    const name = cardName(r);
    return `<button class="modal-close" type="button" data-modal-close aria-label="关闭">✕</button><div class="cm-cover">${cardCover(r) ? `<img src="${attr(cardCover(r))}" alt="">` : ''}</div><div class="cm-body"><div class="cm-kicker">${esc(cardCat(r))}${cardGenre(r) ? ' · ' + esc(cardGenre(r)) : ''}</div><h2 class="cm-title" id="modalTitle">${esc(name)}</h2><div class="cm-loading"><span class="spinner"></span><span>正在打开素材…</span></div></div>`;
  }
  function modalError(r, msg) {
    return `<button class="modal-close" type="button" data-modal-close aria-label="关闭">✕</button><div class="cm-cover">${cardCover(r) ? `<img src="${attr(cardCover(r))}" alt="">` : ''}</div><div class="cm-body"><div class="cm-kicker">${esc(cardCat(r))}</div><h2 class="cm-title" id="modalTitle">${esc(cardName(r))}</h2><div class="cm-error"><h3>内容没读出来</h3><p>${esc(msg || '素材读取失败，请刷新页面后重试。')}</p></div></div>`;
  }
  function materialPanUrl(r) {
    return safeUrl(r.url || '', '');
  }
  function isImageMaterial(r) {
    return String(r.category || '') === '图片素材' && /^mat4k-/.test(String(r.id || ''));
  }
  function isAiGenerated(r) {
    const v = r && r.aiGenerated;
    return v === true || v === 1 || v === '1' || String(v || '').toLowerCase() === 'true';
  }
  function aiLabelHTML(r) {
    if (!isAiGenerated(r)) return '';
    return `<span class="card-ai">AI生成</span>`;
  }
  function materialHost(r) {
    try { return new URL(String(r.sourceUrl || '')).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }
  function materialPreviewUrl(r) {
    return '/api/material/file?id=' + encodeURIComponent(String(r.id || '')) + '&res=preview';
  }
  function materialModalHTML(r) {
    const name = cardName(r); const id = String(r.id || '');
    const sizeText = (Number(r.width) > 0 && Number(r.height) > 0) ? `${Number(r.width)}×${Number(r.height)}` : '';
    const sourceUrl = safeUrl(r.sourceUrl || '', '');
    const sourceSite = String(r.sourceSite || '').trim() || materialHost(r) || '未标注';
    const credit = String(r.credit || '').trim() || '未标注';
    const license = String(r.license || '').trim() || '未标注';
    const commercial = String(r.commercial || '').trim() || '未标注';
    const commercialNote = String(r.commercialNote || '').trim();
    const commercialOk = /^可商用/.test(commercial) && !/不可商用/.test(commercial);
    const kicker = [cardCat(r), cardGenre(r)].filter(Boolean).join(' · ');
    return `
      <button class="modal-close" type="button" data-modal-close aria-label="关闭">✕</button>
      <div class="cm-material-stage">
        <img class="cm-material-preview" src="${attr(materialPreviewUrl(r))}" alt="${attr(name)}" decoding="async" referrerpolicy="no-referrer">
        <span class="cm-material-loading"><span class="spinner"></span><span>正在载入大图…</span></span>
        <span class="cm-material-badge">${sizeText ? '4K · ' + esc(sizeText) : '4K'}</span>
      </div>
      <div class="cm-body cm-material-body">
        ${kicker ? `<div class="cm-kicker">${esc(kicker)}</div>` : ''}
        <h2 class="cm-title" id="modalTitle">${esc(name)}</h2>
        <div class="cm-meta"><span>4K 主图${sizeText ? ' · ' + esc(sizeText) : ''}</span><span>2K / 1080P / 手机竖屏按需生成</span><span>来源：${esc(sourceSite)}</span></div>
        <div class="cm-commercial-box is-ok"><b>商用授权：可商用</b><span>${esc(commercialNote || '该素材可商用，使用时应遵守上方授权说明。')}</span></div>
        ${cardDesc(r) ? `<p class="cm-excerpt cm-material-desc">${esc(cardDesc(r))}</p>` : ''}
        <div class="cm-download">
          <div class="cm-download-head"><b>下载</b><span>4K 主图直接下载；2K、1080P 按需生成；手机竖屏先搜索手机型号匹配尺寸，再由你拖动选择裁剪位置后下载。</span></div>
          <div class="cm-download-row">
            <button class="btn btn-primary cm-dl-main" type="button" data-material-dl="4k">${ic('download')}<span>下载 4K 主图</span><em>${esc(sizeText || '3840×2160')}</em></button>
            <button class="btn btn-ghost" type="button" data-material-dl="2k">生成 2K<em>2560×1440</em></button>
            <button class="btn btn-ghost" type="button" data-material-dl="1080p">生成 1080P<em>1920×1080</em></button>
          </div>
          <div class="cm-phone-box">
            <div class="cm-phone-head"><label class="cm-phone-label" for="materialPhoneSearch">手机竖屏</label><span>搜索手机型号，自动匹配屏幕尺寸</span></div>
            <div class="cm-phone-searchrow">
              <input id="materialPhoneSearch" class="cm-phone-input" type="search" autocomplete="off" placeholder="搜索手机型号，如 iPhone 15 / 小米 14 / vivo X100">
              <button class="btn btn-ghost" type="button" data-material-dl="phone">裁剪并下载</button>
            </div>
            <div id="materialPhoneResults" class="cm-phone-results" hidden></div>
            <div id="materialPhoneMatch" class="cm-phone-match">请搜索并选择你的手机型号</div>
          </div>
        </div>
        <div class="cm-source">
          <div class="cm-source-title">来源与授权</div>
          <dl>
            <dt>来源网站</dt><dd>${sourceUrl ? `<a href="${attr(sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(sourceSite)} ↗</a>` : esc(sourceSite)}</dd>
            <dt>署名 / 制作方</dt><dd>${esc(credit)}</dd>
            <dt>商用授权</dt><dd><b>可商用</b>${commercialNote ? `<span class="cm-commercial-note">${esc(commercialNote)}</span>` : ''}</dd>
            <dt>授权说明</dt><dd>${esc(license)}</dd>
            ${r.nasaId ? `<dt>原始编号</dt><dd class="mono">${esc(r.nasaId)}</dd>` : ''}
          </dl>
        </div>
        <div class="cm-help">本图来源网站、署名与授权按实际逐图标注；该素材为可商用素材，使用时请遵守上方授权说明。</div>
      </div>`;
  }
  const MATERIAL_LABELS = { '4k': '4K 主图', '2k': '2K', '1080p': '1080P', 'phone': '手机竖屏' };
  async function downloadMaterialFile(id, res, ratio, btn, opts) {
    let url = '/api/material/file?id=' + encodeURIComponent(String(id || '')) + '&res=' + encodeURIComponent(res);
    if (res === 'phone') {
      if (opts && opts.w && opts.h) url += '&w=' + encodeURIComponent(opts.w) + '&h=' + encodeURIComponent(opts.h) + '&x=' + Number(opts.x || 0).toFixed(4);
      else url += '&ratio=' + encodeURIComponent(ratio || '9x16');
    }
    const original = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.classList.add('is-busy'); btn.textContent = res === '4k' ? '正在下载…' : (res === 'phone' ? '正在裁剪…' : '正在生成…'); }
    try {
      const resp = await fetch(url, { method: 'GET', credentials: 'same-origin', cache: 'no-store' });
      if (!resp.ok) {
        let msg = 'HTTP ' + resp.status;
        try { const j = await resp.json(); if (j && j.error) msg = j.error === 'too many requests' ? '请求太频繁，请稍后再试' : String(j.error); } catch (e) { /* ignore */ }
        throw new Error(msg);
      }
      const blob = await resp.blob();
      let filename = '';
      const cd = resp.headers.get('Content-Disposition') || '';
      const m = /filename="?([^";]+)"?/i.exec(cd);
      if (m) filename = m[1];
      if (!filename) {
        const suffix = res === 'phone'
          ? (opts && opts.w && opts.h ? ('phone-' + opts.w + 'x' + opts.h) : ('phone-' + String(ratio || '9x16').replace(/[.:]/g, 'x')))
          : res;
        filename = `jiemoai-${id}-${suffix}.${res === '4k' ? 'webp' : 'jpg'}`;
      }
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = objUrl; a.download = filename; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(objUrl); } catch (e) { /* ignore */ } }, 5000);
      showToast(res === '4k' ? '4K 主图已开始下载' : (res === 'phone' ? '已按所选位置裁剪，开始下载' : `已生成 ${MATERIAL_LABELS[res] || res}，开始下载`), 'ok');
      if (res === 'phone') closeCropOverlay();
    } catch (err) {
      showToast('下载失败：' + (err && err.message ? err.message : '网络错误'), 'warn');
    } finally {
      if (btn) { btn.disabled = false; btn.classList.remove('is-busy'); btn.innerHTML = original; }
    }
  }
  function materialTags(r) {
    const raw = Array.isArray(r.tags) ? r.tags : [];
    const extra = [r.category, r.genre].filter(Boolean);
    return [...new Set([...raw.map(String), ...extra.map(String)])];
  }
  function modalCardHTML(r, detail) {
    const name = cardName(r); const cover = cardCover(r);
    const panUrl = materialPanUrl(r);
    const code = String(r.code || '').trim();
    const tags = materialTags(r);
    const kicker = [cardCat(r), cardGenre(r)].filter(Boolean).join(' · ');
    const actions = panUrl
      ? `<a class="btn btn-primary" href="${attr(panUrl)}" target="_blank" rel="noopener">${ic('download')}前往网盘下载</a>
         <button class="btn btn-ghost" type="button" data-copy="${attr(panUrl)}">${ic('copy')}复制链接</button>`
      : `<span class="panel-note">该素材暂未上架下载，可先收藏等待更新。</span>`;
    return `
      <button class="modal-close" type="button" data-modal-close aria-label="关闭">✕</button>
      <div class="cm-cover">${cover ? `<img src="${attr(cover)}" alt="${attr(name)}">` : ''}</div>
      <div class="cm-body">
        ${kicker ? `<div class="cm-kicker">${esc(kicker)}</div>` : ''}
        <h2 class="cm-title" id="modalTitle">${esc(name)}</h2>
        <div class="cm-meta"><span>${esc(r.updated ? '更新于 ' + fmtDate(r.updated) : '在线素材')}</span><span>${esc(r.version || 'v1.0')}</span><span>${esc(r.sourceSite || '来源与授权见说明')}</span></div>
        ${tags.length ? `<div class="cm-tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
        ${cardDesc(r) ? `<p class="cm-excerpt" style="margin-top:16px;max-height:none;mask-image:none;-webkit-mask-image:none">${esc(cardDesc(r))}</p>` : ''}
        ${code ? `<div class="cm-kicker" style="margin-top:14px">网盘提取码</div><div class="cm-excerpt"><span class="mono" style="letter-spacing:1px">${esc(code)}</span> <button class="btn btn-ghost btn-sm" type="button" data-copy="${attr(code)}">${ic('copy')}复制提取码</button></div>` : ''}
        <div class="cm-actions" style="margin-top:16px">${actions}</div>
        <div class="cm-help">素材来源、署名、授权与可商用说明见上方卡片说明。</div>
      </div>`;
  }
  async function openCard(id, trigger) {
    if (!state.cardsReady) return;
    const r = state.cardsAll.find((x) => String(x.id) === String(id)); if (!r) return;
    state.lastFocus = trigger || document.activeElement;
    state.modalToken++;
    const mc = $('#modalCard'); if (!mc) return;
    if (isImageMaterial(r)) {
      closeCropOverlay(); state.phoneTarget = null;
      mc.dataset.material = '1';
      mc.dataset.materialId = String(r.id || '');
      mc.innerHTML = materialModalHTML(r);
      setModalOpen(true);
      const stage = mc.querySelector('.cm-material-stage');
      const img = mc.querySelector('.cm-material-preview');
      const markReady = () => { if (stage) stage.classList.add('is-ready'); };
      const markError = () => {
        if (!stage) return;
        stage.classList.add('is-error');
        const loading = stage.querySelector('.cm-material-loading');
        if (loading) loading.innerHTML = '<span>大图预览加载失败，可直接下载 4K 主图查看。</span>';
      };
      if (img) {
        if (img.complete && img.naturalWidth > 0) markReady();
        else {
          img.addEventListener('load', markReady, { once: true });
          img.addEventListener('error', markError, { once: true });
        }
      }
      return;
    }
    delete mc.dataset.material;
    mc.innerHTML = modalCardHTML(r, {}); setModalOpen(true);
  }

  /* ---------------- Toast / copy ---------------- */
  function showToast(msg, type = 'ok') {
    const el = $('#toast'); if (!el) return;
    el.textContent = msg; el.className = 'toast show ' + (type || 'ok');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { el.className = 'toast ' + (type || 'ok'); }, 3600);
  }
  async function copyText(text, okMsg = '已复制') {
    const s = String(text == null ? '' : text);
    let ok = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try { await navigator.clipboard.writeText(s); ok = true; } catch (e) { ok = false; }
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea'); ta.value = s; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0'; document.body.appendChild(ta);
        ta.focus(); ta.select(); ta.setSelectionRange(0, s.length);
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
      } catch (e) { ok = false; }
    }
    showToast(ok ? okMsg : '复制失败，请手动选择文本复制', ok ? 'ok' : 'warn');
  }

  /* ---------------- Drawer / menu ---------------- */
  function setDrawer(open) {
    const d = $('#drawer'); const btn = $('#menuBtn'); if (!d) return;
    d.classList.toggle('open', open); d.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.classList.toggle('drawer-open', open);
    if (open) { const a = d.querySelector('a'); if (a) setTimeout(() => { try { a.focus({ preventScroll: true }); } catch (e) { } }, 60); }
  }

  /* ---------------- Global events ---------------- */
  function initGlobal() {
    // scroll chrome
    const onScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const h = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, y / h));
      const bar = $('#progress'); if (bar) bar.style.width = (p * 100).toFixed(2) + '%';
      const header = $('#siteHeader'); if (header) header.classList.toggle('scrolled', y > 18);
      const top = $('#toTop'); if (top) top.classList.toggle('show', y > 620);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    const topBtn = $('#toTop'); if (topBtn) topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: prefersReduced() ? 'auto' : 'smooth' }));
    // menu
    const menuBtn = $('#menuBtn'); if (menuBtn) menuBtn.addEventListener('click', () => setDrawer(!$('#drawer').classList.contains('open')));
    const drawerClose = $('#drawerClose'); if (drawerClose) drawerClose.addEventListener('click', () => setDrawer(false));
    $$('[data-drawer-close]').forEach((el) => el.addEventListener('click', () => setDrawer(false)));
    $$('.drawer-nav a, .drawer-foot a').forEach((a) => a.addEventListener('click', () => setDrawer(false)));
    // 下载分流：副站为临时镜像、主站兜底；副站 HEAD 不通或非 2xx 则回退主站直链
    const dlPrimaryOk = (url) => new Promise((resolve) => {
      if (!url || /^#/.test(url)) { resolve(true); return; }
      let done = false;
      const timer = setTimeout(() => { if (!done) { done = true; resolve(false); } }, 4000);
      fetch(url, { method: 'HEAD', cache: 'no-store' })
        .then((r) => { if (done) return; done = true; clearTimeout(timer); resolve(r.ok); })
        .catch(() => { if (done) return; done = true; clearTimeout(timer); resolve(false); });
    });
    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[data-fallback]') : null;
      if (!a) return;
      const fb = a.getAttribute('data-fallback');
      if (!fb) return;
      const primary = a.href;
      e.preventDefault();
      dlPrimaryOk(primary).then((ok) => { window.location.href = ok ? primary : fb; });
    }, true);
    // error images (capture)
    document.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.classList && t.classList.contains('cover-img')) t.classList.add('broken'); }, true);
    // hash
    window.addEventListener('hashchange', () => { if (!$('#modal').hidden) closeModal(); setDrawer(false); renderRoute(); });
    if ('scrollRestoration' in history) { try { history.scrollRestoration = 'manual'; } catch (e) { /* ignore */ } }
    // keydown
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if ($('#materialCropOverlay')) { closeCropOverlay(); return; }
        if ($('#modalPhoneResults') && !$('#modalPhoneResults').hidden) { $('#modalPhoneResults').hidden = true; return; }
        if (!$('#modal').hidden) { closeModal(); return; }
        if ($('#drawer').classList.contains('open')) { setDrawer(false); return; }
      }
      if (e.key === 'Tab' && !$('#modal').hidden) {
        const mc = $('#modalCard'); if (!mc) return;
        const f = $$('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])', mc).filter((el) => el.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('[data-card-open]')) {
        if (e.target.closest('a,button')) return;
        e.preventDefault(); openCard(e.target.getAttribute('data-card-open'), e.target);
      }
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('[data-discover-open]')) {
        if (e.target.closest('a,button')) return;
        e.preventDefault();
        location.hash = '#/discover/' + encodeURIComponent(e.target.getAttribute('data-discover-open'));
      }
    });
    // 手机型号搜索与自动匹配
    document.addEventListener('focusin', (e) => {
      if (e.target && e.target.id === 'materialPhoneSearch') renderPhoneResults(e.target.value);
    });
    document.addEventListener('input', (e) => {
      if (!e.target || e.target.id !== 'materialPhoneSearch') return;
      const list = renderPhoneResults(e.target.value);
      const q = String(e.target.value || '').toLowerCase().replace(/[\s\-_+]+/g, '');
      if (q && list.length === 1) {
        setPhoneModel(list[0].idx);
      } else {
        state.phoneTarget = null;
        const match = $('#materialPhoneMatch');
        if (match) match.textContent = q ? '请从列表中选择你的手机型号' : '请搜索并选择你的手机型号';
      }
    });
    // delegated click
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (t.closest('[data-modal-close]')) { closeModal(); return; }
      if (t.closest('[data-drawer-close]')) { setDrawer(false); return; }
      if (t.closest('[data-retry]')) { location.reload(); return; }
      const phonePick = t.closest('[data-phone-pick]');
      if (phonePick) { e.preventDefault(); setPhoneModel(phonePick.getAttribute('data-phone-pick')); return; }
      if (t.closest('[data-crop-cancel]')) { e.preventDefault(); closeCropOverlay(); return; }
      const phoneBox = $('#materialPhoneResults');
      if (phoneBox && !t.closest('.cm-phone-box')) phoneBox.hidden = true;
      const matDl = t.closest('[data-material-dl]');
      if (matDl) {
        e.preventDefault();
        const mc = $('#modalCard');
        const mid = mc && mc.dataset.materialId;
        if (!mid) return;
        const res = matDl.getAttribute('data-material-dl') || '4k';
        if (res === 'phone') {
          if (!state.phoneTarget) { showToast('请先搜索并选择你的手机型号', 'warn'); const inp = $('#materialPhoneSearch'); if (inp) { inp.focus(); renderPhoneResults(inp.value); } return; }
          openPhoneCrop(state.phoneTarget);
          return;
        }
        downloadMaterialFile(mid, res, null, matDl);
        return;
      }
      const copyEl = t.closest('[data-copy]');
      if (copyEl) { e.preventDefault(); copyText(copyEl.getAttribute('data-copy'), '已复制到剪贴板'); return; }
      const expand = t.closest('[data-expand-excerpt]');
      if (expand) {
        const ex = $('#cmExcerpt'); if (ex) { const on = ex.classList.toggle('expanded'); expand.textContent = on ? '收起正文' : '展开全部正文'; }
        return;
      }
      const cardGenreEl = t.closest('[data-card-genre]');
      if (cardGenreEl) {
        state.cards.genre = cardGenreEl.getAttribute('data-card-genre') || 'all';
        state.cards.limit = 24;
        updateCardsView();
        syncCardsURL();
        return;
      }
      const cardCatEl = t.closest('[data-card-cat]');
      if (cardCatEl) {
        const val = cardCatEl.getAttribute('data-card-cat') || 'all';
        if (cardCatEl.closest('#cardsEmpty')) {
          state.cards.q = '';
          const emptySearch = $('#cardSearch');
          if (emptySearch) emptySearch.value = '';
        }
        state.cards.cat = val;
        state.cards.genre = 'all';
        state.cards.limit = 24;
        updateCardsView();
        syncCardsURL();
        return;
      }
      const navCatEl = t.closest('[data-nav-cat]');
      if (navCatEl) {
        state.nav.cat = navCatEl.getAttribute('data-nav-cat') || 'all'; updateNavView();
        try { history.replaceState(null, '', '#/nav' + qs(state.nav)); } catch (err) { /* ignore */ }
        return;
      }
      if (t.closest('[data-load-more]')) { return; }
      const cardEl = t.closest('[data-card-open]');
      if (cardEl && !t.closest('a,button')) {
        e.preventDefault(); openCard(cardEl.getAttribute('data-card-open'), cardEl); return;
      }
      const discEl = t.closest('[data-discover-open]');
      if (discEl && !t.closest('a,button')) {
        e.preventDefault();
        location.hash = '#/discover/' + encodeURIComponent(discEl.getAttribute('data-discover-open'));
        return;
      }
    });
    // modal backdrop click (also handled above via data-modal-close)
    const modal = $('#modal'); if (modal) modal.addEventListener('mousedown', (e) => { if (e.target === modal) closeModal(); });
    initTilt();
  }

  /* ---------------- Boot ---------------- */
  function renderBootError(err) {
    state.bootError = String((err && err.message) || err || '未知错误');
    const app = $('#app'); if (!app) return;
    app.innerHTML = `<div class="boot"><div class="boot-mark"><img src="/icon-192.png" alt="" width="46" height="46"></div><p class="boot-title">没能连上网站后台</p><p class="boot-sub">SITE IS OFFLINE OR CONFIG UNAVAILABLE</p><div class="boot-error">读取 <code>/api/config</code> 失败：${esc(state.bootError)}<br>请确认网站后台服务正常，或稍后重试。</div><button class="btn btn-primary boot-retry" type="button" data-retry>重新加载</button></div>`;
    const pill = $('#apiStatus'); if (pill) { pill.classList.add('err'); const t = pill.querySelector('span'); if (t) t.textContent = '后台离线'; }
  }
  async function boot() {
    initGlobal();
    try {
      const [cfgRes, healthRes, signinRes] = await Promise.allSettled([
        fetch('/api/config', { cache: 'no-store' }),
        fetch('/api/health', { cache: 'no-store' }),
        fetch('/api/signin-public', { cache: 'no-store' }),
      ]);
      if (cfgRes.status !== 'fulfilled' || !cfgRes.value.ok) throw new Error(cfgRes.status === 'fulfilled' ? 'HTTP ' + cfgRes.value.status : (cfgRes.reason && cfgRes.reason.message) || 'network error');
      const cfg = await cfgRes.value.json();
      if (!cfg || typeof cfg !== 'object') throw new Error('config 不是合法 JSON 对象');
      state.config = cfg;
      if (healthRes.status === 'fulfilled' && healthRes.value.ok) { try { const h = await healthRes.value.json(); state.apiOk = !!(h && h.ok !== false); } catch (e) { state.apiOk = true; } } else { state.apiOk = false; }
      if (signinRes.status === 'fulfilled' && signinRes.value.ok) {
        try {
          const signin = await signinRes.value.json();
          const total = Number(signin && signin.totalSignins);
          if (Number.isFinite(total) && total >= 0) state.signinTotal = total;
        } catch (e) { state.signinTotal = null; }
      }
      // 防抓取：匿名 /api/config 不携带素材条目，首页精选与总数改由 /api/cards 初始化
      const registryCards = (cfg.registry || []).filter(isCardOrMaterial);
      let cardsSeed = null;
      if (!registryCards.length) {
        try {
          const cardsRes = await fetch('/api/cards?page=1&pageSize=24', { cache: 'no-store', headers: { Accept: 'application/json' } });
          if (cardsRes.ok) {
            const data = await cardsRes.json();
            if (data && Array.isArray(data.items)) cardsSeed = data;
          }
        } catch (e) { cardsSeed = null; }
      }
      prepareData(cardsSeed);
      updateChrome();
      renderRoute();
    } catch (e) {
      console.error('[diyai-site] boot failed:', e);
      renderBootError(e);
    }
  }
  /* ============================================================
     2026-12-16 改版：前台文案来自 config.site（后台可编辑）
     + 移除 AI 记录 / 开发手记
     ============================================================ */
  function siteDeep(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }
  function siteMerge(base, over) {
    if (Array.isArray(base)) return Array.isArray(over) ? siteDeep(over) : base;
    if (base && typeof base === 'object') {
      const out = Object.assign({}, base);
      if (over && typeof over === 'object') {
        Object.keys(over).forEach((k) => { out[k] = (k in base) ? siteMerge(base[k], over[k]) : siteDeep(over[k]); });
      }
      return out;
    }
    return over === undefined ? base : over;
  }
  function siteFill(s, vars) {
    return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
  }
  function siteRich(s, mode) {
    let x = esc(siteFill(s));
    x = x.replace(/\*\*(.+?)\*\*/g, (m, t) => mode === 'strong' ? `<strong>${t}</strong>` : `<span class="grad">${t}</span>`);
    return x.replace(/\n/g, '<br>');
  }
  function siteVar(vars) {
    const navTotal = state.navCats.reduce((n, x) => n + x.items.length, 0);
    return Object.assign({ count: fmtNum(cardsTotalCount()), cats: state.navCats.length, nav: navTotal }, vars || {});
  }

  const prepareData = function (apiSeed) {
    const c = state.config || {};
    const D = window.DIYAI_SITE_DEFAULTS || {};
    state.site = siteMerge(siteDeep(D), c.site || {});
    if (!Array.isArray(state.site.features)) state.site.features = siteDeep(D.features || []);
    state.features = state.site.features;
    const md = window.DIYAI_SITE_META_DEFAULTS || {};
    state.meta = Object.assign({}, md, c.meta || {});
    if (typeof state.meta.footerTags === 'string') state.meta.footerTags = state.meta.footerTags.split(/[,，、|]/).map((s) => s.trim()).filter(Boolean);
    if (!Array.isArray(state.meta.footerTags) || !state.meta.footerTags.length) state.meta.footerTags = md.footerTags || [];
    const registryCards = (c.registry || []).filter(isCardOrMaterial);
    const seedItems = (apiSeed && Array.isArray(apiSeed.items) ? apiSeed.items : []).filter((r) => r && r.name);
    const facetCategories = apiSeed && apiSeed.facets && Array.isArray(apiSeed.facets.categories) ? apiSeed.facets.categories : null;
    if (registryCards.length) {
      state.cardsAll = registryCards;
      state.cardsTotal = registryCards.length;
    } else if (seedItems.length) {
      state.cardsAll = seedItems;
      const ftotal = apiSeed && apiSeed.facets ? Number(apiSeed.facets.total) : NaN;
      const ltotal = apiSeed ? Number(apiSeed.total) : NaN;
      state.cardsTotal = Number.isFinite(ftotal) && ftotal >= 0 ? ftotal : (Number.isFinite(ltotal) && ltotal >= 0 ? ltotal : seedItems.length);
    } else {
      state.cardsAll = [];
      state.cardsTotal = 0;
    }
    const counts = {};
    const genreCounts = {};
    state.cardsAll.forEach((r) => {
      const cat = String(r.category || '其他');
      counts[cat] = (counts[cat] || 0) + 1;
      const genre = String(r.genre || '').trim();
      if (genre) {
        if (!genreCounts[cat]) genreCounts[cat] = {};
        genreCounts[cat][genre] = (genreCounts[cat][genre] || 0) + 1;
      }
    });
    if (!registryCards.length && facetCategories && facetCategories.length) {
      facetCategories.forEach((x) => { if (x && x.name) counts[String(x.name)] = Number(x.count) || 0; });
    }
    state.cats = materialCatsList(counts);
    state.cardGenres = Object.fromEntries(Object.entries(genreCounts).map(([cat, items]) => [cat, Object.entries(items).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN')).map(([name, count]) => ({ name, count }))]));
    state.downloads = (c.downloads || []).filter((d) => d && d.status !== 'off');
    state.navCats = (c.nav || []).filter((n) => n && Array.isArray(n.items)).map((n) => ({ cat: String(n.cat || '未分类').replace(/\s+/g, ' ').trim(), items: n.items.filter((i) => i && i.name && safeUrl(i.url, '') !== '') }));
    const picked = []; const seen = new Set(); const byCat = {};
    state.cardsAll.forEach((r) => { const cat = String(r.category || '其他'); (byCat[cat] = byCat[cat] || []).push(r); });
    for (let round = 0; round < 3; round++) {
      state.cats.forEach(({ name }) => {
        const arr = byCat[name] || []; const item = arr[round];
        if (item && !seen.has(item.id) && picked.length < 8) { seen.add(item.id); picked.push(item); }
      });
    }
    if (picked.length < 8) { for (const r of state.cardsAll) { if (picked.length >= 8) break; if (!seen.has(r.id)) { seen.add(r.id); picked.push(r); } } }
    state.featured = picked;
    const order = []; let round = 0;
    while (order.length < state.cardsAll.length && round < 4000) {
      let added = false;
      for (const { name } of state.cats) { const item = (byCat[name] || [])[round]; if (item) { order.push(item); added = true; } }
      if (!added) break;
      round++;
    }
    state.cardsOrdered = order.length ? order : state.cardsAll.slice();
    state.cardsReady = true; state.blogReady = false;
  };

  const updateChrome = function () {
    const c = state.config || {}; const meta = state.meta || {}; const img = c.images || {};
    const siteName = meta.siteName || 'DIY-AI';
    document.title = `${siteName} · ${meta.tagline || '本地 AI 终端'}`;
    const md = $('meta[name="description"]'); if (md) md.setAttribute('content', meta.intro || '本地优先的 AI 创作终端。');
    const logo = safeUrl(img.logo || img.avatar || '', '/icon-192.png');
    ['brandLogo', 'footerLogo'].forEach((id) => { const el = $('#' + id); if (el) el.src = logo; });
    const bn = $('#brandName'); if (bn) bn.textContent = siteName;
    const bs = $('#brandSub'); if (bs) bs.textContent = meta.brandSub || 'WASABI LAB · 本地 AI 终端';
    const fn = $('#footerName'); if (fn) fn.textContent = siteName;
    const fi = $('#footerIntro'); if (fi) fi.textContent = meta.intro || '本地优先的 AI 创作终端。';
    const fc = $('#footerCopy'); if (fc) fc.textContent = meta.footer || `© 2024–${new Date().getFullYear()} WASABI LAB`;
    const fcm = $('#footerCardsMeta');
    if (fcm) fcm.textContent = `${fmtNum(cardsTotalCount())} 项素材 · ${state.navCats.reduce((n, x) => n + x.items.length, 0)} 个导航入口 · 实时同步`;
    const ft = $('#footerTags');
    if (ft) ft.innerHTML = (meta.footerTags || []).map((t) => `<span>${esc(t)}</span>`).join('');
    const ficp = $('#footerIcp'); if (ficp) { ficp.href = safeUrl(meta.icpHref || 'https://beian.miit.gov.cn/'); ficp.textContent = meta.icpText || '吉ICP备2026013381号'; }
    const fnote = $('#footerNote'); if (fnote) fnote.textContent = meta.footerNote || '本地优先 · 不上传 · 不追踪';
    setStatus();
    buildMainNavMenus();
    buildDrawerNavMenus();
  };

  function closeMainNavMenus(except) {
    $$('#mainNav .nav-item.open, #mainNav .nav-item.focus-open').forEach((item) => {
      if (except && item === except) return;
      item.classList.remove('open', 'focus-open');
      const caret = item.querySelector('[data-nav-caret]');
      if (caret) caret.setAttribute('aria-expanded', 'false');
    });
  }

  // 整排联动：导航内任一悬停/聚焦/点击时，所有带下拉的项一起展开，不再只展开当前项。
  function openAllMainNavMenus() {
    $$('#mainNav .nav-item.has-menu').forEach((item) => {
      item.classList.remove('dismissed');
      item.classList.add('open');
      const caret = item.querySelector('[data-nav-caret]');
      if (caret) caret.setAttribute('aria-expanded', 'true');
    });
  }

  function openMainNavMenu(item) {
    if (!item) return;
    item.classList.remove('dismissed');
    item.classList.add('open');
    const caret = item.querySelector('[data-nav-caret]');
    if (caret) caret.setAttribute('aria-expanded', 'true');
  }

  function navMenuChildren(key, includeMirrors = false) {
    if (key === 'cards') {
      return state.cats.map((x) => ({ name: x.name, meta: x.soon ? '待开发' : fmtNum(x.count), href: '#/cards/' + cardRouteKey(x.name) }));
    }
    if (key === 'nav') {
      return state.navCats.map((x) => ({ name: x.cat, meta: fmtNum(x.items.length), href: '#/nav?cat=' + encodeURIComponent(x.cat) }));
    }
    if (key === 'downloads') {
      return state.downloads.flatMap((d) => {
        const isApk = /android|apk/i.test(String(d.platform || d.id || ''));
        const baseName = d.name || (isApk ? 'Android 端' : 'PC 装载器');
        const variants = Array.isArray(d.variants) && d.variants.length
          ? d.variants
          : [{ label: d.platform || (isApk ? 'Android' : 'Windows'), url: d.url, version: d.version }];
        const items = variants
          .filter((v) => v && safeUrl(v.url, '') !== '')
          .map((v) => ({
            name: variants.length > 1 ? `${baseName} · ${v.label || '下载包'}` : baseName,
            meta: v.version || d.version || d.platform || '',
            href: safeUrl(v.url, '#/downloads'),
            fallback: v.fallbackUrl || d.fallbackUrl || '',
            download: true,
          }));
        if (includeMirrors) {
          const shortName = baseName.replace(/^DIY-AI\s*/i, '');
          downloadMirrors(d).forEach((m) => items.push({
            name: `${shortName} · ${m.label || '百度网盘（较快）'}`,
            meta: m.code ? `提取码 ${m.code}` : '较快',
            href: m.url,
            download: false,
            external: true,
          }));
        }
        return items;
      });
    }
    return [];
  }

  function buildMainNavMenus() {
    const nav = $('#mainNav');
    if (!nav || nav.dataset.menusBuilt === '1') return;
    let closeTimer = null;
    const CLOSE_DELAY = 2000;
    const cancelClose = () => { if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; } };
    const scheduleClose = (ms) => { cancelClose(); closeTimer = setTimeout(() => { closeMainNavMenus(); closeTimer = null; }, ms); };
    const defs = [
      { key: 'home', label: '首页', href: '#/' },
      { key: 'discover', label: '发现', href: '#/discover' },
      { key: 'features', label: '功能', href: '#/features' },
      { key: 'cards', label: '素材', href: '#/cards' },
      { key: 'downloads', label: '下载', href: '#/downloads' },
      { key: 'nav', label: '导航', href: '#/nav' },
    ].map((d) => ({ ...d, children: d.key === 'downloads' ? [] : navMenuChildren(d.key) }));

    nav.innerHTML = defs.map((d) => {
      if (!d.children.length) {
        return `<a href="${attr(d.href)}" data-nav="${d.key}">${esc(d.label)}</a>`;
      }
      const menuId = `main-nav-menu-${d.key}`;
      return `<div class="nav-item has-menu" data-nav-item="${d.key}">
        <a class="nav-top-link" href="${attr(d.href)}" data-nav="${d.key}">${esc(d.label)}</a>
        <button class="nav-caret" type="button" data-nav-caret aria-label="展开${esc(d.label)}分类" aria-controls="${menuId}" aria-expanded="false"><span aria-hidden="true"></span></button>
      </div>`;
    }).join('');

    // 整排 mega 面板层：素材 / 导航两个下拉并排；下载就两个安装包，直达下载页，不挂下拉。
    // 面板层挂在 nav 内部，定位参照导航按钮条，右缘对齐导航条，不贴到外层右侧按钮。
    const inner = nav.closest('.header-inner') || nav.closest('.site-header');
    defs.forEach((d) => {
      if (!d.children.length) return;
      const item = nav.querySelector(`[data-nav-item="${d.key}"]`);
      if (!item) return;
      const menuId = `main-nav-menu-${d.key}`;
      const box = document.createElement('div');
      box.className = 'nav-dropdown';
      box.id = menuId;
      box.setAttribute('role', 'menu');
      box.setAttribute('aria-label', `${d.label}分类`);
      box.dataset.ownerKey = d.key;
      box.innerHTML = d.children.map((x) => `<a href="${attr(x.href)}" role="menuitem"${x.external ? ' target="_blank" rel="noopener noreferrer"' : ''}${x.fallback ? ` data-fallback="${attr(x.fallback)}"` : ''}${x.download ? ' download' : ''}><span>${esc(x.name)}</span></a>`).join('');
      item.appendChild(box);
    });
    const ownerItem = (target) => {
      if (!target || !target.closest) return null;
      const caret = target.closest('[data-nav-caret]');
      if (caret) return caret.closest('.nav-item');
      const dd = target.closest('.nav-dropdown');
      if (dd) return nav.querySelector(`[data-nav-item="${dd.dataset.ownerKey}"]`);
      return target.closest('.nav-item');
    };
    inner.addEventListener('click', (e) => {
      const caret = e.target.closest('[data-nav-caret]');
      if (caret) {
        e.preventDefault();
        cancelClose();
        const item = caret.closest('.nav-item');
        if (item) {
          const willOpen = !item.classList.contains('open');
          closeMainNavMenus();
          if (willOpen) openMainNavMenu(item);
        }
        return;
      }
      const navLink = e.target.closest('.nav-top-link, .nav-dropdown a');
      if (navLink) {
        closeMainNavMenus();
        window.setTimeout(() => { if (nav.contains(navLink)) navLink.blur(); }, 0);
      }
    });
    inner.addEventListener('mouseover', (e) => {
      const item = ownerItem(e.target);
      if (!item) return;
      cancelClose();
      closeMainNavMenus(item);
      openMainNavMenu(item);
    });
    inner.addEventListener('mouseleave', () => scheduleClose(CLOSE_DELAY));
    inner.addEventListener('focusin', (e) => {
      const item = ownerItem(e.target);
      if (!item) return;
      cancelClose();
      closeMainNavMenus(item);
      item.classList.remove('dismissed');
      item.classList.add('focus-open');
      const caret = item.querySelector('[data-nav-caret]');
      if (caret) caret.setAttribute('aria-expanded', 'true');
    });
    inner.addEventListener('focusout', (e) => {
      if (e.relatedTarget && inner.contains(e.relatedTarget)) return;
      scheduleClose(CLOSE_DELAY);
    });
    document.addEventListener('click', (e) => {
      if (!(e.target instanceof Element)) return;
      const inside = e.target.closest('#mainNav .nav-item') || e.target.closest('.nav-dropdown');
      if (!inside) closeMainNavMenus();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const activeItem = document.activeElement && document.activeElement.closest && document.activeElement.closest('#mainNav .nav-item');
      closeMainNavMenus();
      if (activeItem) {
        activeItem.classList.remove('focus-open');
        activeItem.classList.add('dismissed');
        const caret = activeItem.querySelector('[data-nav-caret]');
        if (caret) caret.setAttribute('aria-expanded', 'false');
      }
    });
    nav.dataset.menusBuilt = '1';
  }

  function drawerNavDefinitions() {
    return [
      { key: 'home', label: '首页', num: '01', href: '#/' },
      { key: 'discover', label: '发现', num: '02', href: '#/discover' },
      { key: 'features', label: '功能介绍', num: '03', href: '#/features' },
      { key: 'cards', label: '素材', num: '04', href: '#/cards' },
      { key: 'downloads', label: '软件下载', num: '05', href: '#/downloads' },
      { key: 'nav', label: '导航', num: '06', href: '#/nav' },
    ];
  }

  function setDrawerGroupOpen(group, open) {
    if (!group) return;
    group.classList.toggle('open', !!open);
    const caret = group.querySelector('[data-drawer-caret]');
    if (caret) caret.setAttribute('aria-expanded', String(!!open));
  }

  function syncDrawerActive() {
    const nav = $('.drawer-nav');
    if (!nav || nav.dataset.menusBuilt !== '1') return;
    const route = state.route || {};
    const activeKey = { home: 'home', discover: 'discover', features: 'features', cards: 'cards', downloads: 'downloads', nav: 'nav' }[route.name] || '';
    nav.querySelectorAll('[data-drawer-group]').forEach((group) => {
      setDrawerGroupOpen(group, group.dataset.drawerGroup === activeKey);
    });
    let filterValue = null;
    if (route.name === 'cards') {
      const seg = route.parts[1] || '';
      filterValue = CARD_CAT_BY_ROUTE[seg] || '';
    }
    if (route.name === 'nav') filterValue = route.q && route.q.cat && route.q.cat !== 'all' ? route.q.cat : '';
    nav.querySelectorAll('.drawer-sub a[data-drawer-child]').forEach((link) => {
      const sameGroup = link.dataset.drawerChild === route.name;
      const itemValue = link.dataset.value || '';
      const sameValue = filterValue !== null && (itemValue === filterValue || (itemValue === '' && filterValue === ''));
      const active = sameGroup && sameValue;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function buildDrawerNavMenus() {
    const nav = $('.drawer-nav');
    if (!nav || nav.dataset.menusBuilt === '1') return;
    const defs = drawerNavDefinitions();
    nav.innerHTML = defs.map((d) => {
      const children = navMenuChildren(d.key, true);
      if (!children.length) {
        return `<a href="${attr(d.href)}" data-nav="${d.key}"><span>${esc(d.label)}</span><em>${esc(d.num)}</em></a>`;
      }
      const menuId = `drawer-menu-${d.key}`;
      return `<div class="drawer-group" data-drawer-group="${d.key}">
        <div class="drawer-group-head">
          <a class="drawer-top-link" href="${attr(d.href)}" data-nav="${d.key}"><span>${esc(d.label)}</span><em>${esc(d.num)}</em></a>
          <button class="drawer-caret" type="button" data-drawer-caret aria-label="展开${esc(d.label)}分类" aria-controls="${menuId}" aria-expanded="false"><span aria-hidden="true"></span></button>
        </div>
        <div class="drawer-sub" id="${menuId}">
          ${d.key === 'cards' ? '' : `<a class="drawer-sub-all" href="${attr(d.href)}" data-drawer-child="${d.key}" data-value=""><span>全部${esc(d.label)}</span><em>ALL</em></a>`}
          ${children.map((x) => `<a href="${attr(x.href)}" data-drawer-child="${d.key}" data-value="${attr(x.name)}"${x.external ? ' target="_blank" rel="noopener noreferrer"' : ''}${x.fallback ? ` data-fallback="${attr(x.fallback)}"` : ''}${x.download ? ' download' : ''}><span>${esc(x.name)}</span>${x.meta ? `<em>${esc(x.meta)}</em>` : ''}</a>`).join('')}
        </div>
      </div>`;
    }).join('');
    nav.addEventListener('click', (e) => {
      const caret = e.target.closest && e.target.closest('[data-drawer-caret]');
      if (caret) {
        e.preventDefault();
        const group = caret.closest('.drawer-group');
        setDrawerGroupOpen(group, !group.classList.contains('open'));
        return;
      }
      const link = e.target.closest && e.target.closest('a');
      if (link && nav.contains(link) && typeof setDrawer === 'function') setDrawer(false);
    });
    nav.dataset.menusBuilt = '1';
    syncDrawerActive();
  }

  const updateActiveNav = function (name) {
    const map = { home: 'home', discover: 'discover', features: 'features', cards: 'cards', downloads: 'downloads', nav: 'nav', notfound: '' };
    const key = map[name] || '';
    $$('[data-nav]').forEach((a) => {
      const active = !!key && a.getAttribute('data-nav') === key;
      a.classList.toggle('active', active);
      const item = a.closest('.nav-item');
      if (item) item.classList.toggle('is-active', active);
    });
    syncDrawerActive();
  };

  const featureShotHTML = function (f, cls) {
    const u = safeUrl(f && f.image ? f.image : '', '');
    if (!u) return '';
    const lazy = cls === 'card-shot' ? ' loading="lazy"' : '';
    return `<img class="${cls}" src="${attr(u)}" alt="${esc(f.title || '')}"${lazy} onerror="this.parentNode.classList.add('shot-fail');this.remove()">`;
  };

  const featureVisual = function (id, f) {
    if (id === 'model') return `<div class="mini-terminal"><div class="tl"><b>文字对话</b> 本地运行 <em>· 已就绪</em></div><div class="tl"><b>语音合成</b> 按需启用 <em>· 本地处理</em></div><div class="tl"><i>图像与视频</i> 按需启用 <em>· 本机生成</em></div></div>`;
    if (id === 'cards') {
      const cs = state.featured.slice(0, 3);
      return `<div class="mini-covers">${(cs.length ? cs : [1, 2, 3].map((n) => ({ name: '素材 ' + n, cover: '' }))).map((c, i) => `<div class="mc" style="--r:${i === 0 ? '-4deg' : i === 1 ? '2deg' : '5deg'};--y:${i === 1 ? '6px' : '0'}"><span class="cover-fallback" style="display:${cardCover(c) ? 'none' : 'flex'}">${esc(initials(c.name))}</span>${coverHTML(c)}</div>`).join('')}</div>`;
    }
    if (id === 'library') return `<div class="mini-books"><i style="--h:42%;--c1:rgba(160,196,60,.75)"></i><i style="--h:68%;--c1:rgba(224,172,60,.7)"></i><i style="--h:52%;--c1:rgba(90,160,180,.6)"></i><i style="--h:84%;--c1:rgba(160,196,60,.85)"></i><i style="--h:60%;--c1:rgba(140,110,200,.65)"></i><i style="--h:74%;--c1:rgba(200,120,90,.7)"></i></div>`;
    if (id === 'p2p') return `<div class="mini-pipe"><span class="pipe-node"><i></i>手机 App</span><span class="pipe-line"></span><span class="pipe-code">授权连接</span><span class="pipe-line"></span><span class="pipe-node pc"><i></i>电脑端</span></div>`;
    if (id === 'multimodal') return `<div class="mini-chips"><span class="chip-lg">语音合成</span><span class="chip-lg">图像生成</span><span class="chip-lg">视频生成</span><span class="chip-lg">文字对话</span></div>`;
    if (id === 'privacy') return `<div class="mini-shield"><span class="big-zero">0</span><span class="zero-txt">账号<br>追踪<br>上传</span></div>`;
    const tags = (f && f.tags) || [];
    return `<div class="mini-chips">${tags.map((t) => `<span class="chip-lg">${esc(t)}</span>`).join('')}</div>`;
  };

  const featureCardHTML = function (f, i) {
    const SPANS = ['span-5', 'span-4', 'span-3', 'span-4', 'span-4', 'span-4'];
    const span = f.span || SPANS[i % SPANS.length];
    return `
      <article class="feature ${span}" data-reveal>
        <div class="feature-inner">
          <div class="feature-top"><span class="feature-icon">${ic(f.icon || 'spark')}</span><span class="feature-num">${esc(f.num || String(i + 1).padStart(2, '0'))} / ${esc(f.kicker || '')}</span></div>
          <h3>${esc(f.title || '')}</h3>
          <p>${esc(f.short || '')}</p>
          <div class="tag-row">${(f.tags || []).map((t, j) => `<span class="tag ${j === 0 ? 'lime' : ''}">${esc(t)}</span>`).join('')}</div>
          <div class="feature-visual">${featureShotHTML(f, 'card-shot') || featureVisual(f.visual || f.id, f)}</div>
        </div>
      </article>`;
  };

  const viewHome = function () {
    const c = state.config || {};
    const meta = state.meta || {};
    const S = state.site || {}; const H = S.home || {};
    const heroText = c.heroText || {};
    const apk = state.downloads.find((d) => /android|apk/i.test(String(d.platform || d.id || '')));
    const pc = state.downloads.find((d) => !/android|apk/i.test(String(d.platform || d.id || '')));
    const apkUrl = safeUrl(apk && apk.url, '#/downloads'); const pcUrl = safeUrl(pc && pc.url, '#/downloads');
    const apkFb = (apk && apk.fallbackUrl) || ''; const pcFb = (pc && pc.fallbackUrl) || '';
    const apkVer = (state.config.mobileApp && (state.config.mobileApp.versionName || state.config.mobileApp.versionCode)) || (apk && apk.version) || '';
    const featured = state.featured;
    const phoneCards = featured.slice(0, 3);
    const face = phoneCards[0] || { name: '素材' };
    const heroImg = safeUrl((c.images || {}).hero || '', '');
    const note = [heroText.capLeft, heroText.note].filter(Boolean).join(' · ');
    const navCount = state.navCats.reduce((n, x) => n + x.items.length, 0);
    const signinTotal = Number.isFinite(state.signinTotal) ? state.signinTotal : null;
    const hero = H.hero || {};
    const heroTitles = Array.isArray(hero.title) && hero.title.length ? hero.title : ['你的模型，', '你的书库，', '你的**素材**。'];
    const heroMeta = Array.isArray(hero.meta) ? hero.meta : [];
    const heroCta = Array.isArray(hero.cta) ? hero.cta : ['下载 Android 端', '获取 Windows 电脑端', '先逛素材'];
    const heroStats = Array.isArray(hero.stats) ? hero.stats : [];
    return `
    <section class="hero hero--trimmed" id="top">
      <div class="hero-bg" aria-hidden="true"><canvas id="heroCanvas"></canvas>${heroImg ? `<div class="hero-photo" style="background-image:url('${attr(heroImg)}')"></div>` : ''}<div class="hero-glow"></div><div class="hero-glow g2"></div></div>
      <div class="container hero-grid">
        <div class="hero-copy">
          <span class="hero-eyebrow"><span class="live"><i></i>${esc(hero.eyebrow || 'LOCAL FIRST')}</span> ${esc(meta.siteName || 'DIY-AI')} · ${esc(meta.tagline || '本地 AI 终端')}</span>
          <h1>
            ${heroTitles.map((line, i) => `<span class="line"><span style="--hd:${70 + i * 100}ms">${siteRich(line)}</span></span>`).join('')}
          </h1>
          <p class="hero-lead">${siteRich(hero.lead || '', 'strong')}</p>
          ${note ? `<p class="hero-note">${esc(note)}</p>` : ''}
          <div class="hero-cta">
            <a class="btn btn-primary btn-lg" href="${attr(apkUrl)}"${apkFb ? ` data-fallback="${attr(apkFb)}"` : ''} download>${ic('download')}${esc(heroCta[0] || '下载 Android 端')}${apkVer ? ` · ${esc(apkVer)}` : ''}</a>
            <a class="btn btn-ghost btn-lg" href="${attr(pcUrl)}"${pcFb ? ` data-fallback="${attr(pcFb)}"` : ''} download>${ic('desktop')}${esc(heroCta[1] || '获取 Windows 电脑端')}</a>
            <a class="btn btn-soft btn-lg" href="#/cards">${ic('cards')}${esc(heroCta[2] || '先逛素材')}</a>
          </div>
          <div class="hero-meta">${heroMeta.map((m) => `<span><i></i>${esc(m)}</span>`).join('')}</div>
          <div class="hero-stats">
            <div class="stat"><b><span data-count="${cardsTotalCount()}">0</span></b><span>${esc(heroStats[0] || '在线素材 / ASSETS')}</span></div>
            <div class="stat"><b><span data-count="${navCount}">0</span></b><span>${esc(heroStats[1] || '导航入口 / LINKS')}</span></div>
            <div class="stat"><b><span data-count="${state.downloads.length}">0</span></b><span>${esc(heroStats[2] || '客户端 / CLIENTS')}</span></div>
            <div class="stat"><b>${signinTotal === null ? '<em>—</em>' : `<span data-count="${signinTotal}">0</span>`}</b><span>签到数 / CHECK-INS</span></div>
          </div>
        </div>
        <div class="hero-stage" aria-hidden="true">
          <div class="stage-inner">
            <div class="stage-glow"></div><div class="stage-grid"></div>
            <div class="stage-orbit o1"></div><div class="stage-orbit o2"></div>
            <div class="phone parallax" style="--depth:8">
              <div class="phone-screen">
                <div class="mini-app-head"><span class="m-brand"><img src="/icon-192.png" alt="">DIY-AI</span><span class="m-dot"><i></i>本地模型</span></div>
                <div class="mini-chat">
                  <div class="bubble"><strong>${esc(cardName(face))}</strong>${esc(String(cardDesc(face) || '风从山脊上下来，带着松脂和铁锈的味道。').slice(0, 46))}…</div>
                  <div class="bubble me">那就从这里开始。</div>
                  <div class="bubble"><strong>旁白</strong>远处的灯火一盏盏亮起来，像有人在黑暗里点名。</div>
                </div>
                <div class="phone-cards">${phoneCards.map((x) => `<span class="phone-card">${coverHTML(x)}</span>`).join('')}</div>
                <div class="phone-nav"><span class="on"><i></i>聊天</span><span><i></i>素材</span><span><i></i>书库</span><span><i></i>我</span></div>
              </div>
            </div>
            ${featured.slice(0, 3).map((r, i) => `<div class="float-card fc-${i + 1}" style="--rot:${i === 0 ? '-7deg' : i === 1 ? '6deg' : '4deg'}"><div class="fc-cover">${coverHTML(r)}</div><div class="fc-meta"><span class="fc-name">${esc(cardName(r))}</span><span class="fc-tag">预览</span></div></div>`).join('')}
            <div class="pc-float"><div class="pc-bar"><i></i><i></i><i></i><span>DIY-AI 电脑端</span></div><div class="pc-body"><div><span class="c-lime">模型</span> 本地运行 <span class="c-dim">· 已就绪</span></div><div><span class="c-amber">书库</span> 离线阅读 <span class="c-dim">· 已就绪</span></div><div><span class="c-lime">互联</span> 手机已授权 <span class="c-dim">· 已连接</span></div></div></div>
            <div class="p2p-float"><i></i>设备互联 · 已连接 · 已授权</div>
          </div>
        </div>
      </div>
      <div class="scroll-hint"><span>SCROLL</span><i></i></div>
    </section>
    `;
  };

  const viewFeatures = function () {
    const S = state.site || {}; const P = (S.pages || {}).features || {};
    const feats = state.features || [];
    const v = siteVar();
    return `
    <section class="page-head">
      <div class="container">
        <div class="crumbs"><a href="#/">首页</a><span>/</span><span>功能介绍</span></div>
        <span class="eyebrow"><span class="dot"></span>${esc(P.eyebrow || '功能介绍')}</span>
        <h1 class="page-title">${siteRich(P.title || '')}</h1>
        ${P.sub ? '<p class="page-sub">' + esc(P.sub) + '</p>' : ''}
        <div class="page-meta">${(P.meta || []).map((m, i) => `<span class="tag ${i === 0 ? 'lime' : ''}">${esc(m)}</span>`).join('')}</div>
      </div>
    </section>
    <section class="section" style="padding-top:6px">
      <div class="container">
        ${feats.length ? feats.map((f, i) => `
          <div class="detail-row">
            <div class="detail-copy" data-reveal=${i % 2 === 0 ? '"left"' : '"right"'}>
              <span class="detail-kicker">${esc(f.num || String(i + 1).padStart(2, '0'))} / ${esc(f.kicker || '')}</span>
              <h2 class="detail-title">${esc(f.title || '')}</h2>
              ${(f.long && f.long.length ? f.long : [f.short || '']).map((p) => `<p>${esc(p)}</p>`).join('')}
              <ul>${(f.bullets || []).map((b) => `<li>${esc(siteFill(b, v))}</li>`).join('')}</ul>
              <div class="tag-row">${(f.tags || []).map((t, j) => `<span class="tag ${j === 0 ? 'lime' : ''}">${esc(t)}</span>`).join('')}</div>
            </div>
            <div class="detail-visual" data-reveal=${i % 2 === 0 ? '"right"' : '"left"'}>
              <div class="visual-inner">${featureShotHTML(f, 'detail-shot') || ((f.visual || f.id) === 'p2p' ? `<div class="arch"><div class="arch-node hi"><strong>Android 手机端</strong><small>随身对话</small></div><div class="arch-link"><span>授权连接</span><i></i></div><div class="arch-node hi"><strong>Windows 电脑端</strong><small>本地模型 · 离线书库</small></div></div><div class="arch-caption">手机授权后即可使用电脑上的模型与书库</div>` : featureVisual(f.visual || f.id, f))}</div>
            </div>
          </div>`).join('') : '<div class="empty-state"><div class="empty-icon">' + ic('spark') + '</div><h3>还没有功能介绍</h3><p>在后台「功能介绍」里添加条目。</p></div>'}
      </div>
    </section>
    <section class="section" style="padding-top:20px">
      <div class="container">
        <div class="section-head" data-reveal><div class="left"><span class="eyebrow"><span class="dot"></span>${esc(P.stepsEyebrow || 'GET STARTED / 三步开始')}</span><h2 class="h2">${siteRich(P.stepsTitle || '')}</h2></div></div>
        <div class="steps">${(P.steps || []).map((st, i) => `<div class="step" data-reveal><span class="step-num">${String(i + 1).padStart(2, '0')}</span><div><h4>${esc(st.title || '')}</h4><p>${esc(st.text || '')}</p></div></div>`).join('')}</div>
        <div class="cta-actions" style="justify-content:flex-start;margin-top:26px"><a class="btn btn-primary" href="#/downloads">${ic('download')}去下载</a><a class="btn btn-ghost" href="#/cards">${ic('cards')}看素材</a><a class="btn btn-ghost" href="#/nav">${ic('compass')}逛导航</a></div>
      </div>
    </section>`;
  };

  const cardsPageHead = function () {
    const P = ((state.site || {}).pages || {}).cards || {}; const v = siteVar();
    const catName = state.cards.cat || '图片素材';
    const countToken = '\u0000CARD_TOTAL\u0000';
    let subHTML = siteRich(siteFill(P.sub || '', Object.assign({}, v, { count: countToken })), 'strong');
    const initialCount = fmtNum(cardsTotalCount());
    subHTML = subHTML
      .replace('<strong>' + countToken + '</strong>', `<strong data-cards-total="inline">${initialCount}</strong>`)
      .replace(countToken, `<span data-cards-total="inline">${initialCount}</span>`);
    return `
      <div class="crumbs"><a href="#/">首页</a><span>/</span><a href="#/cards/image">素材</a><span>/</span><span>${esc(catName)}</span></div>
      <span class="eyebrow"><span class="dot"></span>${esc(P.eyebrow || 'ASSETS / ' + catName)}</span>
      <h1 class="page-title">${siteRich(P.title || esc(catName))}</h1>
      <p class="page-sub">${subHTML}</p>
      <div class="page-meta"><span class="tag lime">4K 主图直下</span><span class="tag" data-cards-total="badge">${initialCount} 项在线</span><span class="tag">2K / 1080P / 手机竖屏按需生成</span><span class="tag">来源 / 署名 / 均可商用</span></div>`;
  };

  const viewCards = function () {
    const P = ((state.site || {}).pages || {}).cards || {};
    return `
    <section class="page-head"><div class="container">${cardsPageHead()}</div></section>
    <section class="section" style="padding-top:8px">
      <div class="container">
        <div class="load-hint">${ic('download')}<div><b>怎么下载？</b> ${esc(P.hint || '点击图片素材可完整查看大图，下方提供下载与介绍：4K 主图可直接下载；2K、1080P 由 4K 主图实时生成；手机竖屏先搜索手机型号自动匹配尺寸，再由你自己拖动裁剪后下载。每张图片的来源网站、署名与授权说明按实际信息逐图标注。')}</div></div>
        <div class="cards-toolbar">
          <label class="search-box">${ic('search')}<input id="cardSearch" type="search" placeholder="${attr(P.searchPlaceholder || '搜素材名称、简介或分类…')}" autocomplete="off" aria-label="搜索素材"></label>
          <div class="select-wrap"><select id="cardSort" aria-label="排序"><option value="default">推荐顺序</option><option value="updated">最近更新</option><option value="name">按名称</option><option value="downloads">按热度</option></select></div>
          <span class="cards-count" id="cardsCount"></span>
        </div>
        <div class="chip-row chip-row-sub" id="cardGenreChips" hidden></div>
        <div class="cards-grid" id="cardsGrid"></div>
        <div class="empty-state" id="cardsEmpty" hidden><div class="empty-icon">${ic('search')}</div><h3>${esc(P.emptyTitle || '没有找到匹配的素材')}</h3><p>${esc(P.emptyText || '')}</p><div class="empty-actions">${state.cats.find((x) => x.name === state.cards.cat && x.soon) ? `<a class="btn btn-ghost btn-sm" href="#/cards/image">浏览图片素材</a>` : ''}</div></div>
        <div class="load-more-row" id="loadMoreWrap" hidden><button class="btn btn-ghost" type="button" id="loadMoreBtn" data-load-more>${esc(P.loadMore || '加载更多')} ${ic('arrow')}</button><span class="hint" id="loadMoreHint"></span></div>
      </div>
    </section>`;
  };

  const viewDownloads = function () {
    const S = state.site || {}; const P = (S.pages || {}).downloads || {};
    const apk = state.downloads.find((d) => /android|apk/i.test(String(d.platform || d.id || '')));
    const extraApk = state.downloads.filter((d) => d !== apk && /android|apk/i.test(String(d.platform || d.id || '')));
    const pc = state.downloads.find((d) => !/android|apk/i.test(String(d.platform || d.id || '')));
    const ma = state.config.mobileApp || {};
    return `
    <section class="page-head"><div class="container">
      <div class="crumbs"><a href="#/">首页</a><span>/</span><span>软件下载</span></div>
      <span class="eyebrow"><span class="dot"></span>${esc(P.eyebrow || 'DOWNLOADS / 软件发布')}</span>
      <h1 class="page-title">${siteRich(P.title || '')}</h1>
      ${P.sub ? '<p class="page-sub">' + esc(P.sub) + '</p>' : ''}
      <div class="page-meta"><span class="tag lime">当前线上版本</span><span class="tag">APK · ${esc(apk ? apk.version : (ma.versionName || '—'))}</span>${extraApk.map((d) => `<span class="tag">${esc(d.name)}${d.version ? ' · ' + esc(d.version) : ''}</span>`).join('')}<span class="tag">PC 装载器 · ${esc(pc ? pc.version : '—')}</span><span class="tag">SHA256 可复制</span></div>
    </div></section>
    <section class="section" style="padding-top:8px"><div class="container">
      <div class="cards-toolbar">
        <label class="search-box">${ic('search')}<input id="downloadSearch" type="search" placeholder="搜索软件名称、平台或说明…" autocomplete="off" aria-label="搜索软件" value="${attr(state.downloadsQuery || '')}"></label>
        <span class="cards-count" id="downloadCount"></span>
      </div>
      <div class="release-grid" id="downloadGrid">${state.downloads.map((d) => releaseCardHTML(d, true)).join('')}</div>
      <div class="empty-state" id="downloadEmpty" hidden><div class="empty-icon">${ic('search')}</div><h3>没有找到匹配的软件</h3><p>换个关键词再试试；清空搜索框可查看全部软件。</p></div>
      <div class="load-hint" style="margin-top:22px">${ic('shield')}<div><b>校验一下更安心：</b> 下载后用命令 <code>sha256sum 文件名</code>（Windows 可用 <code>certutil -hashfile 文件名 SHA256</code>）对比上方 SHA256。APK 签名与 PC 包哈希均以本页发布记录为准。</div></div>
    </div></section>
    <section class="section" style="padding-top:10px"><div class="container">
      <div class="section-head" data-reveal><div class="left"><span class="eyebrow"><span class="dot"></span>${esc(P.installEyebrow || 'INSTALL / 安装')}</span><h2 class="h2">${siteRich(P.installTitle || '')}</h2></div></div>
      <div class="steps">${(P.steps || []).map((st) => `<div class="step" data-reveal><span class="step-num">${esc(st.num || '')}</span><div><h4>${esc(st.title || '')}</h4><p>${esc(st.text || '')}</p></div></div>`).join('')}</div>
      <div class="release-changelog" style="margin-top:22px"><details><summary>${esc(P.changelogTitle || 'DIY-AI Android 端最近更新日志')}</summary><p>${esc(ma.changelog || '后台暂无更新日志。')}</p></details></div>
      <div class="cta-actions" style="justify-content:flex-start;margin-top:24px"><a class="btn btn-primary" href="#/cards">${ic('cards')}去看素材</a><a class="btn btn-ghost" href="/tools/earn.html">${ic('phone')}DIY收益介绍</a><a class="btn btn-ghost" href="/tools/balance.html">${ic('phone')}DIY余额介绍</a><a class="btn btn-ghost" href="#/features">${ic('spark')}看功能介绍</a><a class="btn btn-ghost" href="#/nav">${ic('compass')}AI 导航</a></div>
      ${P.note ? '<p class="footer-fine" style="margin-top:18px">' + esc(P.note) + '</p>' : ''}
    </div></section>`;
  };

  const viewNav = function () {
    const P = ((state.site || {}).pages || {}).nav || {};
    const total = state.navCats.reduce((n, x) => n + x.items.length, 0);
    return `
    <section class="page-head"><div class="container">
      <div class="crumbs"><a href="#/">首页</a><span>/</span><span>导航</span></div>
      <span class="eyebrow"><span class="dot"></span>${esc(P.eyebrow || 'NAVIGATION / 导航')}</span>
      <h1 class="page-title">${siteRich(P.title || '')}</h1>
      ${P.sub ? '<p class="page-sub">' + esc(P.sub) + '</p>' : ''}
      <div class="page-meta"><span class="tag lime">${state.navCats.length} 个分类</span><span class="tag">${total} 个入口</span><span class="tag">后台实时驱动</span></div>
    </div></section>
    <section class="section" style="padding-top:8px"><div class="container">
      <div class="nav-toolbar">
        <label class="search-box">${ic('search')}<input id="navSearch" type="search" placeholder="${attr(P.searchPlaceholder || '搜导航名称或描述…')}" autocomplete="off" aria-label="搜索导航"></label>
        <span class="cards-count" id="navCount" style="margin-left:auto"></span>
      </div>
      <div class="chip-row" id="navChips"><button class="chip active" type="button" data-nav-cat="all">全部分类 <em>${total}</em></button>${state.navCats.map((x) => `<button class="chip" type="button" data-nav-cat="${attr(x.cat)}">${esc(x.cat)} <em>${x.items.length}</em></button>`).join('')}</div>
      <div class="nav-sections" id="navList"></div>
      <div class="empty-state" id="navEmpty" hidden><div class="empty-icon">${ic('compass')}</div><h3>没有找到匹配的入口</h3><p>换一个关键词，或者切回「全部分类」。</p></div>
    </div></section>`;
  };

  function discoverList() {
    const list = Array.isArray((state.config || {}).discover) ? state.config.discover : [];
    return list
      .filter((x) => x && !x.draft)
      .slice()
      .sort((a, b) => {
        if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
        return String(b.date || '').localeCompare(String(a.date || ''));
      });
  }
  function discoverCardHTML(d) {
    const cover = safeUrl(d.cover, '') ? siteRelUrl(safeUrl(d.cover, '')) : '';
    const tags = Array.isArray(d.tags) ? d.tags : [];
    return `
      <article class="card discover-card" data-discover-open="${attr(d.id)}" tabindex="0" role="button" aria-label="查看 ${attr(d.title || '')}">
        <div class="card-cover ${cover ? '' : 'no-cover'}">
          ${cover ? `<img class="cover-img" src="${attr(cover)}" alt="" loading="lazy" decoding="async"><span class="cover-fallback">${esc(initials(d.title || ''))}</span>` : `<span class="cover-fallback" style="display:flex">${esc(initials(d.title || ''))}</span>`}
          ${d.category ? `<span class="card-cat"><i></i>${esc(d.category)}</span>` : ''}
        </div>
        <div class="card-body">
          <h3 class="card-title">${esc(d.title || '')}</h3>
          <p class="card-desc">${esc(d.excerpt || '')}</p>
          <div class="card-foot"><span class="card-genre">${esc(d.author || 'WASABI LAB')}</span><span>${esc(d.date ? fmtDate(d.date) : '')}</span></div>
          ${tags.length ? `<div class="discover-tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
        </div>
      </article>`;
  }
  const viewDiscover = function () {
    const list = discoverList();
    return `
    <section class="page-head"><div class="container">
      <div class="crumbs"><a href="#/">首页</a><span>/</span><span>发现</span></div>
      <span class="eyebrow"><span class="dot"></span>DISCOVER / 发现</span>
      <h1 class="page-title">发现</h1>
      <p class="page-sub">我们自己调查、整理与观察到的内容记录。</p>
      <div class="page-meta"><span class="tag lime">${list.length} 篇记录</span><span class="tag">后台实时驱动</span></div>
    </div></section>
    <section class="section" style="padding-top:8px"><div class="container">
      ${list.length ? `<div class="cards-grid" id="discoverGrid">${list.map(discoverCardHTML).join('')}</div>` : `<div class="empty-state"><div class="empty-icon">${ic('compass')}</div><h3>暂无记录</h3><p>后台发布后会自动出现在这里。</p></div>`}
    </div></section>`;
  };
  const viewDiscoverDetail = function (id) {
    const d = discoverList().find((x) => String(x.id) === String(id));
    if (!d) return viewNotFound();
    const cover = safeUrl(d.cover, '') ? siteRelUrl(safeUrl(d.cover, '')) : '';
    const tags = Array.isArray(d.tags) ? d.tags : [];
    return `
    <section class="section"><div class="container discover-detail">
      <div class="crumbs"><a href="#/">首页</a><span>/</span><a href="#/discover">发现</a><span>/</span><span>${esc(d.title || '')}</span></div>
      ${cover ? `<div class="discover-cover"><img src="${attr(cover)}" alt="${attr(d.title || '')}" decoding="async"></div>` : ''}
      <h1 class="discover-title">${esc(d.title || '')}</h1>
      <div class="discover-meta">
        <span>${esc(d.author || 'WASABI LAB')}</span>
        <span>${esc(d.date ? fmtDate(d.date) : '')}</span>
        ${d.category ? `<span class="tag lime">${esc(d.category)}</span>` : ''}
        ${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}
      </div>
      ${d.file ? `<div class="discover-attach">
        <a class="attach-link" href="${attr(safeUrl(d.file, '#'))}" download="${attr(d.fileName || '')}">
          <span class="attach-ico">${ic('download')}</span>
          <span class="attach-name">${esc(d.fileName || d.file)}</span>
          ${d.fileSize ? `<span class="attach-size">${fmtSize(Number(d.fileSize))}</span>` : ''}
        </a>
      </div>` : ''}
      <div class="discover-body">${mdToHtml(d.body || '')}</div>
      <a class="discover-back" href="#/discover">← 返回发现列表</a>
    </div></section>`;
  };

  /* ---------------- 服务端卡片检索（SQLite）渐进增强 ---------------- */
  const CARD_API_PAGE_SIZE = 24;
  const cardApiState = {
    mode: 'server',
    unavailable: false,
    seq: 0,
    page: 1,
    items: [],
    total: 0,
    globalTotal: cardsTotalCount(),
    hasMore: false,
    loading: false,
    facets: null,
    categorySignature: '',
    genreSignature: '',
    localBound: false,
    controller: null,
  };
  state.cardById = new Map();

  const originalUpdateCardsView = updateCardsView;
  const originalInitCardsPage = initCardsPage;
  const originalOpenCard = openCard;

  function cardQueryKey() {
    const { q, cat, genre, sort } = state.cards;
    return JSON.stringify({
      q: String(q || '').trim(),
      cat: cat || 'all',
      genre: genre || 'all',
      sort: sort || 'default',
    });
  }

  function cardApiUrl(page) {
    const { q, cat, genre, sort } = state.cards;
    const params = new URLSearchParams();
    const keyword = String(q || '').trim();
    if (keyword) params.set('q', keyword);
    if (cat && cat !== 'all') params.set('category', cat);
    if (genre && genre !== 'all') params.set('genre', genre);
    if (sort && sort !== 'default') params.set('sort', sort);
    params.set('page', String(page));
    params.set('pageSize', String(CARD_API_PAGE_SIZE));
    return '/api/cards?' + params.toString();
  }

  function cardCategorySignature(active, total, categories) {
    return [active, total, categories.map((x) => x.name + ':' + x.count).join('|')].join('>');
  }

  function renderServerCategoryChips(facets) {
    const wrap = $('#cardChips');
    if (!wrap || !facets) return;
    const categories = Array.isArray(facets.categories) ? facets.categories : [];
    const counts = {};
    categories.forEach((x) => { counts[x.name] = Number(x.count) || 0; });
    const cats = materialCatsList(counts);
    const active = state.cards.cat || 'all';
    const total = cats.reduce((sum, x) => sum + x.count, 0);
    const signature = cardCategorySignature(active, total, cats);
    if (wrap.dataset.signature === signature) return;
    wrap.dataset.signature = signature;
    wrap.innerHTML = `
      <button class="chip ${active === 'all' ? 'active' : ''}" type="button" data-card-cat="all">全部 <em>${fmtNum(total)}</em></button>
      ${cats.map((x) => `
        <button class="chip ${x.soon ? 'chip-soon' : ''} ${active === x.name ? 'active' : ''}" type="button" data-card-cat="${attr(x.name)}">
          ${esc(x.name)} <em>${x.soon ? '待开发' : fmtNum(x.count)}</em>
        </button>`).join('')}`;
  }

  function renderServerGenreChips(facets) {
    const wrap = $('#cardGenreChips');
    if (!wrap || !facets) return;
    const active = state.cards.genre || 'all';
    let genres = Array.isArray(facets.genres) ? facets.genres.slice() : [];
    if (active !== 'all' && !genres.some((x) => x.name === active)) {
      genres = [{ name: active, count: cardApiState.total }].concat(genres);
    }
    const signature = [
      state.cards.cat || 'all',
      active,
      genres.map((x) => x.name + ':' + x.count).join('|'),
    ].join('>');
    if (wrap.dataset.signature === signature) {
      setCardHidden(wrap, genres.length === 0);
      return;
    }
    wrap.dataset.signature = signature;
    setCardHidden(wrap, genres.length === 0);
    if (!genres.length) {
      wrap.innerHTML = '';
      return;
    }
    wrap.innerHTML = `<span class="sub-chip-label">${state.cards.cat === 'all' ? '热门子类' : '子类'}</span>
      <button class="chip chip-sub ${active === 'all' ? 'active' : ''}" type="button" data-card-genre="all">全部</button>
      ${genres.map((x) => `
        <button class="chip chip-sub ${active === x.name ? 'active' : ''}" type="button" data-card-genre="${attr(x.name)}">
          ${esc(x.name)} <em>${fmtNum(x.count)}</em>
        </button>`).join('')}`;
  }

  function updateCardHeaderTotal(total) {
    if (!Number.isFinite(total)) return;
    document.querySelectorAll('[data-cards-total]').forEach((el) => {
      if (el.dataset.cardsTotal === 'badge') el.textContent = `${fmtNum(total)} 项在线`;
      else el.textContent = fmtNum(total);
    });
  }

  function updateServerCardChrome() {
    const total = cardApiState.total;
    const shown = cardApiState.items.length;
    const cardsQuery = state.cards || {};
    const isDefaultEmpty = !cardApiState.loading
      && total === 0
      && shown === 0
      && !String(cardsQuery.q || '').trim()
      && (!cardsQuery.cat || cardsQuery.cat === 'all')
      && (!cardsQuery.genre || cardsQuery.genre === 'all');
    const count = $('#cardsCount');
    if (count) {
      if (cardApiState.loading && shown === 0) count.textContent = '检索中…';
      else if (total > 0) count.textContent = `共 ${fmtNum(total)} 项 · 显示 ${fmtNum(shown)} 项`;
      else count.textContent = isDefaultEmpty ? '暂无素材' : '没有匹配的素材';
    }

    const empty = $('#cardsEmpty');
    setCardHidden(empty, cardApiState.loading || shown > 0);
    if (empty && !cardApiState.loading && shown === 0) {
      const emptyTitle = empty.querySelector('h3');
      const emptyDesc = empty.querySelector('p');
      const emptyActions = empty.querySelector('.empty-actions');
      const soonCat = state.cats.find((x) => x.name === state.cards.cat && x.soon);
      if (soonCat) {
        if (emptyTitle) emptyTitle.textContent = `${soonCat.name} 待开发`;
        if (emptyDesc) emptyDesc.textContent = '该分类素材正在准备中，可先浏览图片素材；上架后会自动出现在这里。';
        setCardHidden(emptyActions, true);
      } else {
        if (emptyTitle) {
          emptyTitle.textContent = isDefaultEmpty ? '素材库还是空的' : '没有找到匹配的素材';
        }
        if (emptyDesc) {
          emptyDesc.textContent = isDefaultEmpty
            ? '后台还没有发布素材；新增并同步后会自动显示在这里。'
            : '换一个关键词，或者切回「全部」分类再看看。';
        }
        setCardHidden(emptyActions, isDefaultEmpty);
      }
    }

    const moreWrap = $('#loadMoreWrap');
    const hideMore = cardApiState.loading
      ? shown === 0
      : (!cardApiState.hasMore || shown === 0);
    setCardHidden(moreWrap, hideMore);
    const moreBtn = $('#loadMoreBtn');
    if (moreBtn) moreBtn.disabled = cardApiState.loading;
    const hint = $('#loadMoreHint');
    if (hint) {
      if (cardApiState.loading && shown > 0) hint.textContent = '加载中…';
      else if (cardApiState.hasMore) hint.textContent = `已显示 ${fmtNum(shown)} / ${fmtNum(total)}，继续加载更多`;
      else hint.textContent = '';
    }

    $$('[data-card-cat]').forEach((el) => {
      el.classList.toggle('active', (el.dataset.cardCat || 'all') === (state.cards.cat || 'all'));
    });
    $$('[data-card-genre]').forEach((el) => {
      el.classList.toggle('active', (el.dataset.cardGenre || 'all') === (state.cards.genre || 'all'));
    });
    updateCardHeaderTotal(cardApiState.globalTotal);
  }

  function renderServerCardGrid() {
    const grid = $('#cardsGrid');
    if (!grid) return;
    if (cardApiState.loading && cardApiState.items.length === 0) {
      grid.innerHTML = `<div class="empty-state"><div class="cm-loading"><span class="spinner"></span><span>正在检索素材…</span></div></div>`;
    } else {
      grid.innerHTML = cardApiState.items.map(cardHTML).join('');
    }
    renderServerCategoryChips(cardApiState.facets);
    renderServerGenreChips(cardApiState.facets);
    updateServerCardChrome();
    initReveal(grid);
  }

  function appendServerCardGrid(newItems) {
    const grid = $('#cardsGrid');
    if (!grid) return;
    if (newItems.length) grid.insertAdjacentHTML('beforeend', newItems.map(cardHTML).join(''));
    renderServerCategoryChips(cardApiState.facets);
    renderServerGenreChips(cardApiState.facets);
    updateServerCardChrome();
    initReveal(grid);
  }

  function renderCardRetry(message) {
    const grid = $('#cardsGrid');
    if (!grid) return;
    grid.innerHTML = `<div class="empty-state">
      <div class="empty-icon">${ic('search')}</div>
      <h3>素材检索失败</h3>
      <p>${esc(message || '检索服务暂时不可用，请稍后重试。')}</p>
      <div class="empty-actions"><button class="btn btn-ghost btn-sm" type="button" data-card-retry>重新检索</button></div>
    </div>`;
    setCardHidden($('#cardsEmpty'), true);
    setCardHidden($('#loadMoreWrap'), true);
  }

  function rememberCards(items) {
    if (!state.cardById) state.cardById = new Map();
    items.forEach((item) => {
      if (item && item.id != null) state.cardById.set(String(item.id), item);
    });
  }

  function enableLocalCardMode(notify) {
    if (cardApiState.mode === 'local') return;
    cardApiState.mode = 'local';
    cardApiState.seq += 1;
    cardApiState.globalTotal = cardsTotalCount();
    updateCardHeaderTotal(cardApiState.globalTotal);
    if (notify) showToast('在线检索暂不可用，已切换为当前配置内筛选。', 'warn');
    if (!cardApiState.localBound) {
      cardApiState.localBound = true;
      originalInitCardsPage();
    } else {
      originalUpdateCardsView();
    }
  }

  async function requestCardPage({ append = false } = {}) {
    if (cardApiState.mode === 'local') return originalUpdateCardsView();
    if (append && cardApiState.loading) return;

    if (!append && cardApiState.controller) {
      try { cardApiState.controller.abort(); } catch (err) { /* noop */ }
    }
    const controller = new AbortController();
    cardApiState.controller = controller;

    const targetPage = append ? cardApiState.page + 1 : 1;
    const seq = ++cardApiState.seq;
    const queryKey = cardQueryKey();
    cardApiState.loading = true;
    if (!append) {
      cardApiState.page = 1;
      cardApiState.items = [];
      cardApiState.total = 0;
      cardApiState.hasMore = false;
    }
    updateServerCardChrome();
    if (!append) renderServerCardGrid();

    try {
      const res = await fetch(cardApiUrl(targetPage), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
      });
      if (res.status === 404 || res.status === 405) {
        cardApiState.unavailable = true;
        enableLocalCardMode(false);
        return;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || data.ok === false || !Array.isArray(data.items)) {
        throw new Error(data && data.error ? String(data.error) : '返回格式不正确');
      }
      if (seq !== cardApiState.seq || queryKey !== cardQueryKey()) return;

      const incoming = data.items;
      rememberCards(incoming);
      cardApiState.page = Number(data.page) || targetPage;
      cardApiState.total = Number(data.total) || 0;
      cardApiState.hasMore = !!data.hasMore;
      if (data.facets) {
        cardApiState.facets = data.facets;
        const facetTotal = Number(data.facets.total);
        if (Number.isFinite(facetTotal) && facetTotal >= 0) {
          cardApiState.globalTotal = facetTotal;
          state.cardsTotal = facetTotal;
        }
      }

      if (append) {
        const known = new Set(cardApiState.items.map((x) => String(x.id)));
        const fresh = incoming.filter((x) => !known.has(String(x.id)));
        cardApiState.items = cardApiState.items.concat(fresh);
        appendServerCardGrid(fresh);
      } else {
        cardApiState.items = incoming.slice();
        // 空结果时 renderServerCardGrid 会依据 loading 决定是否显示 spinner；
        // 必须先落 loading=false，否则 finally 只更新空态显隐，网格会永久停在“检索中”。
        cardApiState.loading = false;
        renderServerCardGrid();
      }
    } catch (err) {
      if (seq !== cardApiState.seq || queryKey !== cardQueryKey()) return;
      cardApiState.loading = false;
      if (append) {
        updateServerCardChrome();
        showToast('更多素材加载失败，请稍后重试。', 'warn');
        return;
      }
      if (Array.isArray(state.cardsAll) && state.cardsAll.length) {
        enableLocalCardMode(true);
        return;
      }
      updateServerCardChrome();
      renderCardRetry(err && err.name === 'AbortError'
        ? '检索已取消，请重新检索。'
        : (err && err.message ? err.message : '网络错误'));
      return;
    } finally {
      if (cardApiState.controller === controller) cardApiState.controller = null;
      if (seq === cardApiState.seq) {
        cardApiState.loading = false;
        updateServerCardChrome();
      }
    }
  }

  function refreshServerCards() {
    cardApiState.page = 1;
    cardApiState.items = [];
    cardApiState.total = 0;
    cardApiState.hasMore = false;
    return requestCardPage({ append: false });
  }

  updateCardsView = function () {
    if (cardApiState.mode === 'local') return originalUpdateCardsView();
    return refreshServerCards();
  };

  initCardsPage = function () {
    const input = $('#cardSearch');
    const sort = $('#cardSort');
    const more = $('#loadMoreBtn');
    const grid = $('#cardsGrid');

    if (cardApiState.unavailable) {
      enableLocalCardMode(false);
      return;
    }

    if (cardApiState.controller) {
      try { cardApiState.controller.abort(); } catch (err) { /* noop */ }
      cardApiState.controller = null;
    }
    cardApiState.mode = 'server';
    cardApiState.localBound = false;
    cardApiState.seq += 1;
    cardApiState.page = 1;
    cardApiState.items = [];
    cardApiState.total = 0;
    cardApiState.globalTotal = cardsTotalCount();
    cardApiState.hasMore = false;
    cardApiState.loading = false;
    cardApiState.facets = null;

    if (input) {
      input.value = state.cards.q || '';
      const onInput = debounce(() => {
        if (cardApiState.mode !== 'server') return;
        state.cards.q = input.value.trim();
        state.cards.limit = CARD_API_PAGE_SIZE;
        syncCardsURL();
        refreshServerCards();
      }, 160);
      input.addEventListener('input', onInput);
    }
    if (sort) {
      sort.value = state.cards.sort || 'default';
      sort.addEventListener('change', () => {
        if (cardApiState.mode !== 'server') return;
        state.cards.sort = sort.value;
        state.cards.limit = CARD_API_PAGE_SIZE;
        syncCardsURL();
        refreshServerCards();
      });
    }
    if (more) {
      more.addEventListener('click', () => {
        if (cardApiState.mode !== 'server') return;
        requestCardPage({ append: true });
      });
    }
    if (grid) {
      grid.addEventListener('click', (e) => {
        if (cardApiState.mode !== 'server') return;
        if (e.target.closest('[data-card-retry]')) refreshServerCards();
      });
    }
    refreshServerCards();
  };

  openCard = function (id, trigger) {
    const cardId = String(id);
    const serverCard = state.cardById ? state.cardById.get(cardId) : null;
    if (serverCard && !state.cardsAll.some((x) => String(x.id) === cardId)) {
      state.cardsAll.push(serverCard);
    }
    return originalOpenCard(id, trigger);
  };

  const renderRoute = function (opts = {}) {
    if (!state.config) return;
    runCleanups();
    const route = parseRoute(); state.route = route;
    const app = $('#app'); if (!app) return;
    let html = '';
    switch (route.name) {
      case 'home': html = viewHome(); break;
      case 'features': html = viewFeatures(); break;
      case 'cards': {
        const seg = route.parts[1] || '';
        let cat = CARD_CAT_BY_ROUTE[seg] || '';
        if (!cat) cat = route.q.cat && MATERIAL_CATEGORIES.includes(route.q.cat) ? route.q.cat : '图片素材';
        state.cards = { q: route.q.q || '', cat, genre: route.q.genre || 'all', sort: route.q.sort || 'default', limit: 24 };
        html = viewCards(); break;
      }
      case 'downloads': state.downloadsQuery = route.q.q || ''; html = viewDownloads(); break;
      case 'nav': state.nav = { q: route.q.q || '', cat: route.q.cat || 'all' }; html = viewNav(); break;
      case 'discover': html = route.parts[1] ? viewDiscoverDetail(route.parts[1]) : viewDiscover(); break;
      default: html = viewNotFound();
    }
    app.innerHTML = html;
    app.classList.remove('page-enter'); void app.offsetWidth; app.classList.add('page-enter');
    updateActiveNav(route.name);
    initReveal(app); initCounters(app);
    if (route.name === 'home') initHero();
    if (route.name === 'cards') initCardsPage();
    if (route.name === 'nav') initNavPage();
    if (route.name === 'downloads') initDownloadsPage();
    if (opts.scroll !== false) scrollTopNow();
    const titles = { home: '', discover: '发现', features: '功能介绍', cards: '素材库', downloads: '软件下载', nav: '导航' };
    const base = (state.meta && state.meta.siteName) || 'DIY-AI';
    let titleLabel = route.name === 'cards' ? (state.cards.cat || '素材库') : (titles[route.name] || '未找到');
    if (route.name === 'discover' && route.parts[1]) {
      const d = discoverList().find((x) => String(x.id) === String(route.parts[1]));
      if (d && d.title) titleLabel = d.title;
    }
    document.title = route.name === 'home' ? `${base} · ${(state.meta && state.meta.tagline) || '本地 AI 终端'}` : `${titleLabel} · ${base}`;
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
