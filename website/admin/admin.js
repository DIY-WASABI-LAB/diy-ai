/* ============================================================
   DIY-AI 控制台 · 2026-12-16
   - 内容：基础设置 / 首页文案 / 页面文案 / 功能介绍 / 素材 / 导航 / 软件发布
   - 手机端运营：版本与关于 / 广告投放 / 签到统计
   - 信令管理：信令与房间 / 信令监控 / 备用信令
   - 服务器监控 / 数据与配置
   - 旧版手记（posts）已下线，保存配置时清理该字段
   ============================================================ */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const D = window.DIYAI_SITE_DEFAULTS || {};
  const SCHEMA = window.DIYAI_SITE_SCHEMA || [];
  const META_FIELDS = window.DIYAI_META_FIELDS || [];
  const SITE_META_D = window.DIYAI_SITE_META_DEFAULTS || {};
  const TABS = [
    { group: '内容', items: [['site', '基础设置'], ['copy-home', '首页文案'], ['copy-pages', '页面文案'], ['features', '功能介绍'], ['cards', '素材'], ['discover', '发现'], ['nav', '导航'], ['downloads', '软件发布']] },
    { group: '手机端运营', items: [['mobile', '版本与关于'], ['ads', '广告投放'], ['moli', '余额 / 收益'], ['signin', '签到统计'], ['invite', '邀请激活']] },
    { group: '信令管理', items: [['link', '信令与房间'], ['link-monitor', '信令监控'], ['link-backup', '备用信令']] },
    { group: '服务器监控', items: [['server', '服务器监控']] },
    { group: '数据', items: [['data', '数据与配置']] },
  ];
  const TITLES = {
    site: ['基础设置', '站点信息 · 页头页脚 · 图片 · 主视觉小字'],
    'copy-home': ['首页文案', '主视觉 / 标语 / 统计'],
    'copy-pages': ['页面文案', '功能页 / 素材页 / 下载页 / 导航页'],
    features: ['功能介绍', '功能 Bento 与功能页模块；可增删、排序'],
    cards: ['素材', '在线素材库（registry）；图片 / 3D / 其他素材，支持搜索、分类、编辑、封面与网盘链接'],
    discover: ['发现', '自调查文章：标题、摘要、封面、分类、标签、作者与 Markdown 正文；前台「发现」栏目读取'],
    nav: ['导航', '导航分类与站点；前台导航页读取'],
    downloads: ['软件发布', '下载条目与子包；APK / PC 装载器版本、SHA、链接、说明'],
    mobile: ['版本与关于', '手机端版本下发、更新日志、作者与联系信息'],
    ads: ['广告投放', '统一图片/多图轮播广告（3D/装载器/录屏/变音）、全站广告总开关与手机端广告'],
    moli: ['余额 / 收益 / 副业', 'DIY余额、DIY收益与DIY副业：开屏直链 / SDK 切换与 ID 修改、作者信息、合规信息与相关链接'],
    signin: ['签到统计', '近 7 天日活与签到设备数'],
    invite: ['邀请激活', '分享免广告：DIY余额 / DIY收益 / DIY副业 激活码、激活记录与手动补天数'],
    link: ['信令与房间', '接入点清单、STUN、信令策略与接入 JSON'],
    'link-monitor': ['信令监控', '主/备信令在线房间、设备与连接'],
    'link-backup': ['备用信令', '旧服务器备用节点的状态、启停与日志'],
    server: ['服务器监控', '主/备服务器 CPU、内存、磁盘、负载与在线情况'],
    data: ['数据与配置', '完整 JSON、导入导出、预览重置'],
  };
  const MOLI_APP_KEYS = ['balance', 'earn', 'diyfuye'];
  const MOLI_APP_NAMES = { balance: 'DIY余额', earn: 'DIY收益', diyfuye: 'DIY副业' };
  const MOBILE_APP_KEYS = ['earn', 'balance', 'fuye', 'eryuan'];
  const MOBILE_APP_NAMES = { earn: 'DIY收益', balance: 'DIY余额', fuye: 'DIY副业', eryuan: '二元铺子' };
  const MOLI_SDK_PROVIDERS = [['guijing', '灰鲸聚合（客户端已实现）']];
  function moliDefaults(key) {
    const base = {
      appId: key, name: MOLI_APP_NAMES[key] || key, version: 1, updatedAt: '',
      splash: {
        enabled: true,
        mode: key === 'diyfuye' ? 'direct' : 'off',
        sdk: { enabled: false, provider: 'guijing', appId: '', posId: '', fullPosId: '', fullscreenPosId: '', testMode: false },
        direct: { url: '' },
        fallbackBuiltin: key === 'diyfuye', cooldownSeconds: 300,
      },
      author: {
        name: '芥末（个人开发者）', desc: '', url: '',
        links: [
          { label: 'QQ', value: '1057787214', url: 'mqqwpa://im/chat?chat_type=wpa&uin=1057787214' },
          { label: '邮箱', value: '1057787214@qq.com', url: 'mailto:1057787214@qq.com' },
          { label: '哔哩哔哩', value: '454168353', url: 'https://space.bilibili.com/454168353' },
          { label: '赞助联系', value: '1057787214@qq.com（邮件联系，标题写「赞助」即可）', url: 'mailto:1057787214@qq.com?subject=%E8%B5%9E%E5%8A%A9' },
        ],
      },
    };
    if (key === 'diyfuye') {
      base.author = {
        name: '芥末', desc: '独立开发者 · 上海｜DIY-AI 模型装载器 / 本地书库 / 副业工具链', url: 'https://jiemoai.work',
        links: [
          { label: '官方网站', value: 'jiemoai.work', url: 'https://jiemoai.work' },
          { label: '下载中心', value: '软件下载', url: 'https://jiemoai.work/download/' },
        ],
      };
      base.legal = { developer: '芥末', icp: '', contact: '', privacy: 'https://jiemoai.work/diyfuye/privacy.html', terms: 'https://jiemoai.work/diyfuye/terms.html' };
      base.pages = [
        { title: '行情', url: 'https://jiemoai.work/diyfuye/market.html' },
        { title: '副业', url: 'https://jiemoai.work/diyfuye/sidejob.html' },
      ];
    }
    return base;
  }
  function moliModeOf(sp) {
    const m = String((sp && sp.mode) || '').trim();
    if (m === 'sdk' || m === 'direct' || m === 'off') return m;
    if (m === 'builtin') return 'off';
    return (sp && sp.sdk && sp.sdk.enabled === true) ? 'sdk' : 'off';
  }
  function moliDiyMode(sp) {
    const m = String((sp && sp.mode) || '').trim();
    if (m === 'sdk' || m === 'direct' || m === 'off') return m;
    if (m === 'none' || m === 'close' || m === 'closed') return 'off';
    if (sp && sp.enabled === false) return 'off';
    return (sp && sp.sdk && sp.sdk.enabled === true) ? 'sdk' : 'direct';
  }
  function moliDirectUrlOk(v) {
    const s = String(v || '').trim();
    return /^https:\/\/\S+$/i.test(s) || /^http:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i.test(s);
  }
  function syncMoliMode(card) {
    if (!card) return;
    const sel = card.querySelector('[data-moli-k="splash.mode"]');
    if (!sel) return;
    const mode = ['sdk', 'direct', 'off'].includes(sel.value) ? sel.value : 'off';
    card.querySelectorAll('[data-moli-mode-block]').forEach((el) => {
      el.style.display = el.getAttribute('data-moli-mode-block') === mode ? '' : 'none';
    });
  }
  const ACTS = {
    features: ['chip', 'cards', 'shield', 'book', 'link', 'image', 'spark', 'puzzle', 'compass', 'terminal', 'desktop', 'phone'],
    visuals: [['', '跟随 id / 无'], ['model', '模型装载器'], ['cards', '素材封面'], ['privacy', '隐私 0'], ['library', '书库柱状'], ['p2p', 'P2P 连线'], ['multimodal', '多模态标签']],
  };

  const state = { inviteApp: 'all', signinApp: 'all', token: '', config: null, version: '', preview: false, tab: 'site', cards: { q: '', cat: 'all', page: 1, size: 10, selected: new Set(), showTypes: false }, srvTimer: null, srvPaused: false, srvInterval: 10, overview: null, linkDaily: null, linkFilter: '', policy: null, backup: null, signin: null, adStatsDays: 7, sideOpen: false, loading: false };
  let pbExLast = ''; /* 最近一次在后台生成的签名示例 GET URL（供一键复制） */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const attr = esc;
  // U-P3-06：数值解析保留显式 0；区分“未填/空串”与“显式 0”，避免 0 被 `|| 默认值` 顶替
  const numOr = (v, def) => { const n = Number(v); return Number.isFinite(n) && String(v).trim() !== '' ? n : def; };
  const deep = (o) => { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } };
  const merge = (base, over) => {
    if (Array.isArray(base)) return Array.isArray(over) ? deep(over) : base;
    if (base && typeof base === 'object') {
      const out = Object.assign({}, base);
      if (over && typeof over === 'object') Object.keys(over).forEach((k) => { out[k] = (k in base) ? merge(base[k], over[k]) : deep(over[k]); });
      return out;
    }
    return over === undefined ? base : over;
  };
  const getp = (obj, path) => String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  const setp = (obj, path, val) => { const ks = String(path).split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) { const k = ks[i]; if (o[k] == null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; } o[ks[ks.length - 1]] = val; };
  const lines = (s) => String(s == null ? '' : s).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const list = (s) => String(s == null ? '' : s).split(/[,，、|]/).map((x) => x.trim()).filter(Boolean);
  const genId = (p) => p + '-' + Date.now().toString(36);
  const fmt = (n) => new Intl.NumberFormat('zh-CN').format(Number(n) || 0);
  const today = () => new Date().toISOString().slice(0, 10);

  /* PB-HELPERS:BEGIN —— 对端回传签名（与后端 server.py _postback_sign 同口径：canonical=click_id|event|value(%.2f)|ts，HMAC-SHA256 小写 hex） */
  function pbNormalizeEvent(ev) { return String(ev == null ? '' : ev).trim().toLowerCase() === 'banner' ? 'banner' : 'reward'; }
  function pbFormatValue(v) { var n = Number(v); if (!isFinite(n) || n < 0) n = 0; return n.toFixed(2); }
  function pbCanonical(clickId, event, value, ts) {
    return String(clickId == null ? '' : clickId).trim() + '|' + pbNormalizeEvent(event) + '|' + pbFormatValue(value) + '|' + String(ts == null ? '' : ts).trim();
  }
  async function pbSign(secret, canonical) {
    if (!(window.crypto && window.crypto.subtle && typeof TextEncoder === 'function')) throw new Error('webcrypto unavailable');
    var enc = new TextEncoder();
    var key = await window.crypto.subtle.importKey('raw', enc.encode(String(secret || '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    var buf = await window.crypto.subtle.sign('HMAC', key, enc.encode(String(canonical || '')));
    return Array.from(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  function pbAdminOrigin() {
    try {
      var h = String(location.hostname || '');
      if (h && h !== 'localhost' && h !== '127.0.0.1') return String(location.origin || 'https://jiemoai.work');
    } catch (e) {}
    return 'https://jiemoai.work';
  }
  function pbBuildTemplates(base) {
    var b = String(base || 'https://jiemoai.work').replace(/\/+$/, '');
    var ep = b + '/api/mobile-ad-postback';
    return {
      get: ep + '?click_id={click_id}&event=reward&value={value}&ts={ts}&sig={sig}',
      post: '{"click_id":"{click_id}","event":"reward","value":{value},"ts":{ts},"sig":"{sig}"}',
      headers: 'GET ' + ep + '?click_id={click_id}&event=reward&value={value}\nX-Ad-Ts: {ts}\nX-Ad-Sig: {sig}'
    };
  }
  function pbBuildExamples(base, clickId, event, value, ts, sig) {
    var b = String(base || 'https://jiemoai.work').replace(/\/+$/, '');
    var ep = b + '/api/mobile-ad-postback';
    var ev = pbNormalizeEvent(event);
    var v = pbFormatValue(value);
    var cid = String(clickId == null ? '' : clickId).trim();
    var q = 'click_id=' + encodeURIComponent(cid) + '&event=' + ev + '&value=' + v + '&ts=' + encodeURIComponent(String(ts)) + '&sig=' + encodeURIComponent(String(sig));
    return {
      canonical: pbCanonical(cid, ev, value, ts),
      get: ep + '?' + q,
      post: JSON.stringify({ click_id: cid, event: ev, value: Number(v), ts: Number(ts), sig: String(sig) }),
      headerUrl: ep + '?click_id=' + encodeURIComponent(cid) + '&event=' + ev + '&value=' + v,
      headerTs: String(ts),
      headerSig: String(sig),
      curl: "curl -sS '" + ep + '?' + q + "'"
    };
  }
  /* PB-HELPERS:END */
  async function copyText(txt) {
    var s = String(txt == null ? '' : txt);
    try { await navigator.clipboard.writeText(s); return true; } catch (e) { /* fallback */ }
    try {
      var ta = document.createElement('textarea');
      ta.value = s; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-9999px'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, s.length);
      var ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove(); return ok;
    } catch (e3) { return false; }
  }

  function toast(msg, type) {
    const el = $('#toast'); if (!el) return;
    el.textContent = msg; el.className = 'toast show ' + (type || 'ok');
    clearTimeout(toast._t); toast._t = setTimeout(() => { el.className = 'toast ' + (type || 'ok'); }, 3800);
  }
  async function api(path, opts = {}) {
    const headers = Object.assign({}, opts.headers || {});
    if (state.token) headers['X-Admin-Token'] = state.token;
    let body = opts.body;
    if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
    const res = await fetch(path, { method: opts.method || 'GET', headers, body, cache: 'no-store' });
    if (res.status === 401) { doLogout(true); throw new Error('登录已过期，请重新登录'); }
    let data = null; try { data = await res.json(); } catch (e) { /* ignore */ }
    return { ok: res.ok, status: res.status, data, headers: res.headers };
  }
  async function isPreview() {
    if (!['localhost', '127.0.0.1'].includes(window.location.hostname)) return false;
    try { const r = await fetch('/__preview/health', { cache: 'no-store' }); if (r.ok) { const j = await r.json(); return !!(j && j.preview); } } catch (e) { /* ignore */ }
    return false;
  }
  function stopTimers() { if (state.srvTimer) { clearTimeout(state.srvTimer); state.srvTimer = null; } }
  function showLogin(msg) {
    stopTimers(); $('#loginView').hidden = false; $('#adminApp').hidden = true;
    $('#loginNote').textContent = state.preview ? '预览模式：登录后只读取线上配置，保存会写入本地预览（不改线上）。' : '登录后可管理前台内容与手机端运营 / 信令管理 / 服务器监控。';
    if (msg) { const e = $('#loginError'); e.textContent = msg; e.hidden = false; }
    setTimeout(() => { try { $('#adminPwd').focus(); } catch (e) { } }, 60);
  }
  function showApp() {
    $('#loginView').hidden = true; $('#adminApp').hidden = false;
    const hm = location.hash.match(/^#\/([a-z-]+)/); if (hm && TITLES[hm[1]]) state.tab = hm[1];
    const mb = $('#modeBadge'), sb = $('#sideMode');
    if (mb) { mb.textContent = state.preview ? '预览模式 · 本地保存' : '线上模式 · 保存即生效'; mb.className = 'mode-badge ' + (state.preview ? 'preview' : 'live'); }
    if (sb) { sb.className = 'side-mode ' + (state.preview ? 'preview' : 'ok'); sb.querySelector('span').textContent = state.preview ? '预览模式 · 不改线上' : '线上模式'; }
    renderSide(); render();
  }
  function doLogout(expired) {
    stopTimers();
    state.token = ''; state.config = null;
    try { sessionStorage.removeItem('diyai.admin.token'); } catch (e) { }
    $('#adminApp').hidden = true; $('#loginView').hidden = false;
    $('#adminPwd').value = '';
    showLogin(expired ? '登录已过期，请重新输入口令。' : '');
  }
  async function login(password) {
    const btn = $('#loginBtn'); btn.disabled = true; btn.textContent = '正在验证…';
    const err = $('#loginError'); err.hidden = true;
    try {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
      if (!res.ok) { err.textContent = res.status === 429 ? '试得太密，等一分钟再试。' : '口令不对，或登录接口不可用。'; err.hidden = false; return; }
      const obj = await res.json();
      if (!obj || !obj.token) throw new Error('no token');
      state.token = obj.token;
      try { sessionStorage.setItem('diyai.admin.token', state.token); } catch (e) { }
      if (await loadConfig()) { showApp(); if (!location.hash || location.hash === '#/login') location.hash = '#/site'; toast('已进入控制台', 'ok'); }
      else { err.textContent = '配置读取失败，请检查后台服务。'; err.hidden = false; }
    } catch (e) { err.textContent = '登录失败：' + (e.message || e); err.hidden = false; }
    finally { btn.disabled = false; btn.textContent = '进入控制台'; }
  }
  function normalizeConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') cfg = {};
    if (!cfg.meta || typeof cfg.meta !== 'object') cfg.meta = {};
    if (!cfg.heroText || typeof cfg.heroText !== 'object') cfg.heroText = {};
    if (!cfg.images || typeof cfg.images !== 'object') cfg.images = {};
    if (!cfg.mobileApp || typeof cfg.mobileApp !== 'object') cfg.mobileApp = {};
    if (!cfg.mobileAds || typeof cfg.mobileAds !== 'object') cfg.mobileAds = {};
    if (cfg.mobileAds.fillMode !== 'self') cfg.mobileAds.fillMode = 'sdk';
    if (!cfg.mobileAds.directFill || typeof cfg.mobileAds.directFill !== 'object') cfg.mobileAds.directFill = {};
    ['banner', 'reward'].forEach((k) => { if (!cfg.mobileAds.directFill[k] || typeof cfg.mobileAds.directFill[k] !== 'object') cfg.mobileAds.directFill[k] = {}; });
    if (!cfg.mobileAds.postback || typeof cfg.mobileAds.postback !== 'object') cfg.mobileAds.postback = { requireSig: true, secret: '' };
    if (!cfg.loaderAds || typeof cfg.loaderAds !== 'object') cfg.loaderAds = {};
    if (!cfg.screenrecAds || typeof cfg.screenrecAds !== 'object') cfg.screenrecAds = {};
    if (!cfg.syncSplashAd || typeof cfg.syncSplashAd !== 'object') cfg.syncSplashAd = {};
    cfg.syncSplashAd = Object.assign({ enabled: false, mode: 'image', image: '', url: '', title: '', buttonText: '查看详情', durationSeconds: 5, closeButton: true, version: 1, updatedAt: '' }, cfg.syncSplashAd);
    if (!cfg.adMaster || typeof cfg.adMaster !== 'object') cfg.adMaster = { enabled: true };
    if (cfg.adMaster.enabled === undefined) cfg.adMaster.enabled = true;
    if (!cfg.imageAds || typeof cfg.imageAds !== 'object') cfg.imageAds = emptyImageAds();
    if (!cfg.imageAds.slots || typeof cfg.imageAds.slots !== 'object') cfg.imageAds.slots = {};
    ['ad3d', 'loader', 'screenrec', 'voice'].forEach((key) => {
      const cur = (cfg.imageAds.slots[key] && typeof cfg.imageAds.slots[key] === 'object') ? cfg.imageAds.slots[key] : {};
      const merged = Object.assign(emptyImageAdSlot(), cur);
      if (!Array.isArray(merged.slides)) merged.slides = [];
      cfg.imageAds.slots[key] = merged;
    });
    if (!cfg.moliApps || typeof cfg.moliApps !== 'object') cfg.moliApps = {};
    if (!cfg.mobileApps || typeof cfg.mobileApps !== 'object') cfg.mobileApps = {};
    MOBILE_APP_KEYS.forEach((key) => {
      const base = mobileAppDefaults(key);
      const cur = (cfg.mobileApps[key] && typeof cfg.mobileApps[key] === 'object') ? cfg.mobileApps[key] : {};
      cfg.mobileApps[key] = Object.assign(base, cur);
    });
    MOLI_APP_KEYS.forEach((key) => {
      const base = moliDefaults(key);
      const cur = (cfg.moliApps[key] && typeof cfg.moliApps[key] === 'object') ? cfg.moliApps[key] : {};
      const merged = merge(base, cur);
      if (!Array.isArray(merged.author.links)) merged.author.links = deep(base.author.links);
      cfg.moliApps[key] = merged;
    });
    if (!cfg.handshake || typeof cfg.handshake !== 'object') cfg.handshake = {};
    if (!cfg.handshake.iceServers) cfg.handshake.iceServers = [];
    if (!cfg.linkEndpoints || typeof cfg.linkEndpoints !== 'object') cfg.linkEndpoints = { enabled: true, endpoints: [] };
    if (!Array.isArray(cfg.linkEndpoints.endpoints)) cfg.linkEndpoints.endpoints = [];
    cfg.nav = Array.isArray(cfg.nav) ? cfg.nav : [];
    cfg.downloads = Array.isArray(cfg.downloads) ? cfg.downloads : [];
    cfg.registry = Array.isArray(cfg.registry) ? cfg.registry : [];
    cfg.discover = Array.isArray(cfg.discover) ? cfg.discover : [];
    delete cfg.posts;
    cfg.site = merge(deep(D), cfg.site || {});
    if (!Array.isArray(cfg.site.features)) cfg.site.features = deep(D.features || []);
    return cfg;
  }
  async function loadConfig() {
    try {
      const res = await fetch('/api/config', { cache: 'no-store', headers: { 'X-Admin-Token': state.token } });
      if (!res.ok) return false;
      const v = res.headers.get('X-Config-Version') || res.headers.get('ETag') || '';
      const cfg = await res.json();
      state.version = v.replace(/^W\//, '').replace(/"/g, '');
      state.config = normalizeConfig(cfg);
      return true;
    } catch (e) { return false; }
  }
  async function saveConfig(msg) {
    delete state.config.posts;
    const headers = { 'X-Admin-Token': state.token };
    if (state.version) headers['X-Config-Version'] = state.version;
    try {
      const res = await fetch('/api/config', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers), body: JSON.stringify(state.config) });
      if (res.status === 401) { doLogout(true); return false; }
      if (res.status === 409) { toast('配置已被其他会话修改，请先点「刷新配置」再改。', 'warn'); return false; }
      if (!res.ok) { let e = ''; try { const j = await res.json(); e = j.error || j.message || ''; } catch (_) { } toast('保存失败：' + (e || ('HTTP ' + res.status)), 'warn'); return false; }
      const v = res.headers.get('X-Config-Version') || res.headers.get('ETag') || '';
      if (v) state.version = v.replace(/^W\//, '').replace(/"/g, '');
      toast((msg || '已保存') + (state.preview ? '（预览已保存，线上未改）' : '（已保存并生效）'), 'ok');
      return true;
    } catch (e) { toast('保存失败：接口没响应', 'warn'); return false; }
  }
  function collectMeta() {
    $$('[data-meta]').forEach((el) => { state.config.meta[el.dataset.meta] = el.value; });
    $$('[data-herotext]').forEach((el) => { state.config.heroText[el.dataset.herotext] = el.value; });
    $$('[data-imgurl]').forEach((el) => { state.config.images[el.dataset.imgurl] = el.value.trim(); });
    if (typeof state.config.meta.footerTags === 'string') state.config.meta.footerTags = list(state.config.meta.footerTags);
  }
  function collectSiteFields() { $$('[data-sitepath]').forEach((el) => { setp(state.config.site, el.dataset.sitepath, el.value); }); }
  function collectFeatures() {
    const out = [];
    $$('.feat-card').forEach((card) => {
      const i = Number(card.dataset.i); const old = (state.config.site.features || [])[i] || {};
      const g = (k) => { const el = card.querySelector('[data-fk="' + k + '"]'); return el ? el.value : ''; };
      out.push(Object.assign({}, old, {
        id: old.id || genId('feature'), visual: g('visual'), icon: g('icon'), num: g('num'), kicker: g('kicker'),
        title: g('title'), short: g('short'), image: g('image'), tags: list(g('tags')), long: lines(g('long')), bullets: lines(g('bullets')),
      }));
    });
    state.config.site.features = out;
  }
  function collectCards() {
    $$('.reg-card').forEach((card) => {
      const orig = card.dataset.orig;
      const item = state.config.registry.find((x) => String(x.id) === String(orig)); if (!item) return;
      const g = (k) => { const el = card.querySelector('[data-rk="' + k + '"]'); return el ? el.value : ''; };
      item.id = g('id').trim() || item.id;
      item.name = g('name').trim() || item.name;
      item.category = g('category').trim();
      item.genre = g('genre').trim();
      item.version = g('version').trim();
      item.updated = g('updated').trim();
      item.cover = g('cover').trim();
      item.tags = list(g('tags'));
      item.downloads = Number(g('downloads')) || 0;
      item.url = g('url').trim();
      item.code = g('code').trim();
      item.desc = g('desc').trim();
      item.kind = 'material'; item.installType = 'material';
      item.group = item.category || '素材';
      // 素材不使用旧角色卡字段，保存时清理，避免私密字段残留
      delete item.pkg; delete item.compat; delete item.runtime; delete item.sha; delete item.cmd;
    });
  }
  function collectNav() {
    const nav = [];
    $$('.nav-cat-block').forEach((cb) => {
      const cat = (cb.querySelector('[data-navcat]') || {}).value || '';
      const items = $$('.nav-item-row', cb).map((row) => ({
        name: (row.querySelector('[data-ni="name"]') || {}).value || '',
        url: (row.querySelector('[data-ni="url"]') || {}).value || '',
        desc: (row.querySelector('[data-ni="desc"]') || {}).value || '',
        tag: (row.querySelector('[data-ni="tag"]') || {}).value || '',
      }));
      nav.push({ cat: cat.trim() || '未分类', items });
    });
    state.config.nav = nav;
  }
  function collectDiscover() {
    const out = [];
    const oldById = {};
    (state.config.discover || []).forEach((x) => { oldById[x.id] = x; });
    $$('.discover-row').forEach((row) => {
      const val = (k) => { const el = row.querySelector('[data-dk="' + k + '"]'); return el ? el.value : ''; };
      const pinnedEl = row.querySelector('[data-dk="pinned"]');
      const draftEl = row.querySelector('[data-dk="draft"]');
      const tags = String(val('tags') || '').split(',').map((s) => s.trim()).filter(Boolean);
      const id = row.dataset.id || genId('disc');
      const old = oldById[id] || {};
      out.push({
        id,
        title: val('title').trim(),
        excerpt: val('excerpt').trim(),
        cover: val('cover').trim(),
        file: val('file').trim(),
        fileName: val('fileName').trim(),
        fileSize: Number(old.fileSize) || 0,
        date: val('date').trim() || today(),
        category: val('category').trim(),
        author: val('author').trim() || 'WASABI LAB',
        tags,
        body: val('body'),
        pinned: !!(pinnedEl && pinnedEl.checked),
        draft: !!(draftEl && draftEl.checked),
      });
    });
    state.config.discover = out;
  }
  function collectDownloads() {
    $$('.dl-item').forEach((card) => {
      const i = Number(card.dataset.di); const d = state.config.downloads[i]; if (!d) return;
      const g = (k) => { const el = card.querySelector('[data-dk="' + k + '"]'); return el ? el.value : ''; };
      d.name = g('name').trim(); d.platform = g('platform').trim(); d.version = g('version').trim();
      const sz = g('size').trim(); d.size = sz; d.sizeText = sz; d.sha = g('sha').trim(); d.sha256 = d.sha; d.url = g('url').trim();
      d.note = g('note'); d.hint = g('hint'); d.downloads = Number(g('downloads')) || 0;
      const vars = [];
      $$('.dl-var', card).forEach((v) => {
        const old = (d.variants || []).find((x) => x && x.key === v.dataset.vkey) || {};
        const vg = (k) => { const el = v.querySelector('[data-vk="' + k + '"]'); return el ? el.value : ''; };
        vars.push(Object.assign({}, old, { key: old.key || v.dataset.vkey, label: vg('label') || old.label || vg('platform'), platform: vg('platform'), ext: old.ext || '', version: vg('version'), size: vg('size'), sha: vg('sha'), url: vg('url') }));
      });
      if (vars.length) d.variants = vars;
    });
  }
  function collectMobileApp() {
    $$('[data-app]').forEach((el) => {
      const k = el.dataset.app;
      state.config.mobileApp[k] = ['versionCode', 'refreshHours'].includes(k) ? (Number(el.value) || 0) : (['forceUpdate', 'autoDownload', 'enabled'].includes(k) ? el.value === 'true' : el.value);
    });
    state.config.mobileApp.updatedAt = new Date().toISOString();
  }
  function mobileAppDefaults(key) {
    return {
      enabled: true, appKey: key, name: MOBILE_APP_NAMES[key] || key, packageName: '',
      versionName: '', versionCode: 0, downloadUrl: '', sha256: '', size: 0, changelog: '',
      forceUpdate: false, autoDownload: false, minVersionCode: 0, latestVersionCode: 0,
      refreshHours: 6, authorName: '芥末', siteUrl: 'https://jiemoai.work',
      contactEmail: '1057787214@qq.com', contactNote: '', updatedAt: '',
    };
  }
  function collectMobileApps() {
    MOBILE_APP_KEYS.forEach((key) => {
      const card = document.querySelector('[data-ma="' + key + '"]');
      if (!card) return;
      const app = state.config.mobileApps[key] = (state.config.mobileApps[key] && typeof state.config.mobileApps[key] === 'object') ? state.config.mobileApps[key] : mobileAppDefaults(key);
      const g = (k) => { const el = card.querySelector('[data-ma-k="' + k + '"]'); return el ? String(el.value || '').trim() : ''; };
      const num = (k) => Number(g(k)) || 0;
      app.enabled = g('enabled') === 'true';
      app.packageName = g('packageName');
      app.versionName = g('versionName');
      app.versionCode = num('versionCode');
      app.downloadUrl = g('downloadUrl');
      app.sha256 = g('sha256');
      app.size = num('size');
      app.changelog = g('changelog');
      app.forceUpdate = g('forceUpdate') === 'true';
      app.autoDownload = g('autoDownload') === 'true';
      app.minVersionCode = num('minVersionCode');
      app.latestVersionCode = num('latestVersionCode');
      app.refreshHours = num('refreshHours') || 6;
      app.authorName = g('authorName') || app.authorName || '芥末';
      app.siteUrl = g('siteUrl') || app.siteUrl || 'https://jiemoai.work';
      app.contactEmail = g('contactEmail') || app.contactEmail || '';
      app.contactNote = g('contactNote') || app.contactNote || '';
      app.updatedAt = new Date().toISOString();
    });
  }
  function collectMoli() {
    MOLI_APP_KEYS.forEach((key) => {
      const card = document.querySelector('[data-moli="' + key + '"]');
      if (!card) return;
      const app = state.config.moliApps[key] = (state.config.moliApps[key] && typeof state.config.moliApps[key] === 'object') ? state.config.moliApps[key] : moliDefaults(key);
      const g = (k) => { const el = card.querySelector('[data-moli-k="' + k + '"]'); return el ? String(el.value || '').trim() : ''; };
      app.splash = app.splash || {}; app.splash.sdk = app.splash.sdk || {}; app.author = app.author || {};
      if (key === 'diyfuye') {
        const mode = ['sdk', 'direct', 'off'].includes(g('splash.mode')) ? g('splash.mode') : 'sdk';
        app.splash.mode = mode;
        app.splash.enabled = mode !== 'off';
        app.splash.sdk.enabled = mode === 'sdk';
      } else {
        const mode = ['sdk', 'direct', 'off'].includes(g('splash.mode')) ? g('splash.mode') : 'off';
        app.splash.mode = mode;
        app.splash.sdk.enabled = mode === 'sdk';
        app.splash.direct = (app.splash.direct && typeof app.splash.direct === 'object') ? app.splash.direct : {};
        app.splash.direct.url = g('splash.direct.url');
      }
      app.splash.sdk.provider = g('splash.sdk.provider') || 'guijing';
      app.splash.sdk.appId = g('splash.sdk.appId');
      app.splash.sdk.posId = g('splash.sdk.posId');
      const fullPosId = g('splash.sdk.fullPosId');
      app.splash.sdk.fullPosId = fullPosId;
      app.splash.sdk.fullscreenPosId = fullPosId;
      app.splash.sdk.testMode = g('splash.sdk.testMode') === 'true';
      app.splash.fallbackBuiltin = false;
      app.splash.cooldownSeconds = Math.max(0, Math.min(3600, numOr(g('splash.cooldownSeconds'), 300)));
      app.author.name = g('author.name') || '芥末（个人开发者）';
      app.author.desc = g('author.desc');
      if (key === 'diyfuye') {
        app.author.url = g('author.url');
        app.legal = app.legal || {};
        app.legal.developer = g('legal.developer') || '芥末';
        app.legal.icp = g('legal.icp');
        app.legal.contact = g('legal.contact');
        app.legal.privacy = g('legal.privacy');
        app.legal.terms = g('legal.terms');
        app.pages = app.pages || [];
        [0, 1].forEach((i) => {
          app.pages[i] = app.pages[i] || {};
          app.pages[i].title = g('pages.' + i + '.title') || (i === 0 ? '行情' : '副业');
          app.pages[i].url = g('pages.' + i + '.url');
        });
      }
      const links = [];
      if (key !== 'diyfuye') {
        $$('.moli-link-row', card).forEach((row) => {
          const f = (k) => { const el = row.querySelector('[data-moli-link="' + k + '"]'); return el ? String(el.value || '').trim() : ''; };
          const label = f('label'), value = f('value'), url = f('url');
          if (label || value || url) links.push({ label: label || '链接', value: value, url: url });
        });
        app.author.links = links;
      }
    });
  }
  function collectMobileAds() {
    const m = state.config.mobileAds = state.config.mobileAds || {};
    const rw = m.reward = m.reward || {}; const fd = m.feed = m.feed || {}; const sg = m.signin = m.signin || {};
    const g = (sel) => { const el = $(sel); return el ? String(el.value || '').trim() : ''; };
    m.enabled = g('[data-ur="enabled"]') !== 'false';
    fd.enabled = g('[data-ur="feedEnabled"]') === 'true';
    rw.enabled = g('[data-ur="rewardEnabled"]') === 'true';
    sg.enabled = g('[data-ur="signinEnabled"]') !== 'false';
    rw.watchSeconds = numOr(g('[data-ur="watchSeconds"]'), 8);
    rw.grantMinutes = numOr(g('[data-ur="grantMinutes"]'), 60);
    rw.successCooldownSeconds = numOr(g('[data-ur="successCooldownSeconds"]'), 60);
    rw.failCooldownSeconds = numOr(g('[data-ur="failCooldownSeconds"]'), 5);
    rw.failGrantAfter = numOr(g('[data-ur="failGrantAfter"]'), 2);
    rw.failGrantBelowMinutes = numOr(g('[data-ur="failGrantBelowMinutes"]'), 10);
    rw.failGrantMinutes = numOr(g('[data-ur="failGrantMinutes"]'), 60);
    fd.refreshSeconds = numOr(g('[data-ur="refreshSeconds"]'), 60);
    sg.rewardMinutes = numOr(g('[data-ur="signinRewardMinutes"]'), 30);
    // 对端回传安全（postback）：requireSig 开关；secret 留空时服务端合并沿用旧值或自动生成 48 位 hex
    const pb = m.postback = (m.postback && typeof m.postback === 'object') ? m.postback : {};
    pb.requireSig = g('[data-ur="pbRequireSig"]') === 'true';
    const pbSecret = g('[data-ur="pbSecret"]');
    if (pbSecret) pb.secret = pbSecret; else delete pb.secret;
    const appId = g('[data-ua="appId"]'); if (appId) m.appId = appId; else delete m.appId;
    const bid = g('[data-ua="bannerId"]'); if (bid) fd.adUnitId = bid; else delete fd.adUnitId;
    const iid = g('[data-ua="interstitialId"]'); if (iid) rw.adUnitId = iid; else delete rw.adUnitId;
    const ib = g('[data-ua="interstitialBackupId"]'); if (ib) rw.backupAdUnitId = ib; else delete rw.backupAdUnitId;
    m.fillMode = g('[data-ur="fillMode"]') === 'self' ? 'self' : 'sdk';
    const df = m.directFill = (m.directFill && typeof m.directFill === 'object') ? m.directFill : {};
    ['banner', 'reward'].forEach((k) => {
      const d = df[k] = (df[k] && typeof df[k] === 'object') ? df[k] : {};
      d.image = g('[data-mfill="' + k + '.image"]');
      d.title = g('[data-mfill="' + k + '.title"]');
      d.subtitle = g('[data-mfill="' + k + '.subtitle"]');
      d.buttonText = g('[data-mfill="' + k + '.buttonText"]');
      d.url = g('[data-mfill="' + k + '.url"]');
    });
    m.version = Number(m.version || 1) + 1; m.updatedAt = new Date().toISOString();
  }
  function collectLoaderAds() {
    const L = state.config.loaderAds = state.config.loaderAds || {};
    const g = (k) => { const el = $('[data-loadr="' + k + '"]'); return el ? String(el.value || '').trim() : ''; };
    const slots = [{ text: g('textA'), url: g('urlA'), webUrl: g('webA') }, { text: g('textB'), url: g('urlB'), webUrl: g('webB') }].filter((s) => s.text || s.url || s.webUrl);
    L.enabled = g('enabled') === 'true'; L.mode = g('mode') === 'two' ? 'two' : 'one'; L.slots = slots;
    const sdk = Object.assign({}, L.sdk || {});
    $$('[data-lsdk]').forEach((el) => { const k = el.dataset.lsdk; sdk[k] = ['enabled', 'testMode'].includes(k) ? el.value === 'true' : el.value; });
    L.sdk = sdk;
    const sb = {}; $$('[data-lsdkb]').forEach((el) => { sb[el.dataset.lsdkb] = el.value; });
    if (Object.values(sb).some((v) => String(v).trim())) L.sdkB = sb; else delete L.sdkB;
    L.version = Number(L.version || 1) + 1; L.updatedAt = new Date().toISOString();
  }
  function collectScreenrecAds() {
    const R = state.config.screenrecAds = state.config.screenrecAds || {};
    const g = (k) => { const el = $('[data-reca="' + k + '"]'); return el ? String(el.value || '').trim() : ''; };
    R.enabled = g('enabled') === 'true';
    const labelEl = $('[data-reca="label"]');
    if (labelEl) R.label = String(labelEl.value || '').trim() || '赞助';
    R.text = g('text');
    R.url = g('url');
    R.version = Number(R.version || 1) + 1;
    R.updatedAt = new Date().toISOString();
  }
  function collectSyncSplash() {
    const S = state.config.syncSplashAd = state.config.syncSplashAd || {};
    const g = (k) => { const el = document.querySelector('[data-ssa="' + k + '"]'); return el ? String(el.value || '').trim() : ''; };
    S.enabled = g('enabled') === 'true';
    S.mode = 'image';
    S.image = g('image');
    S.url = g('url');
    S.title = g('title');
    S.buttonText = g('buttonText') || '查看详情';
    S.durationSeconds = numOr(g('durationSeconds'), 5);
    S.closeButton = true;
    S.version = Number(S.version || 1) + 1;
    S.updatedAt = new Date().toISOString();
  }
  function collectLinkSettings() {
    const eps = [];
    $$('.link-ep-row').forEach((row, i) => {
      const name = (row.querySelector('[data-ep="name"]') || {}).value || ''; const url = (row.querySelector('[data-ep="url"]') || {}).value || '';
      if (name.trim() || url.trim()) eps.push({ id: 'l' + (i + 1), name: name.trim() || ('信令 ' + (i + 1)), url: url.trim() });
    });
    state.config.linkEndpoints = state.config.linkEndpoints || {};
    state.config.linkEndpoints.enabled = !!($('[data-ep-enabled]') && $('[data-ep-enabled]').checked);
    state.config.linkEndpoints.endpoints = eps;
    const ice = lines($('#linkIce') && $('#linkIce').value).filter((x) => /^stuns?:/i.test(x));
    state.config.handshake = state.config.handshake || {};
    state.config.handshake.iceServers = ice.map((url) => ({ urls: url }));
  }
  function linkJSON() {
    const l = state.config.linkEndpoints || {};
    const h = state.config.handshake || {};
    return JSON.stringify({ linkEndpoints: { enabled: l.enabled !== false, endpoints: l.endpoints || [] }, iceServers: h.iceServers || [] }, null, 2);
  }
  function setTab(tab) { if (!TITLES[tab]) tab = 'site'; state.tab = tab; if (location.hash !== '#/' + tab) { try { history.replaceState(null, '', '#/' + tab); } catch (e) { } } render(); }
  function renderSide() {
    const nav = $('#sideNav'); if (!nav) return;
    nav.innerHTML = TABS.map((g) => `<div class="side-group">${esc(g.group)}</div>` + g.items.map(([k, label], i) => `<a class="side-item ${state.tab === k ? 'active' : ''}" href="#/${k}"><em>${String(i + 1).padStart(2, '0')}</em>${esc(label)}</a>`).join('')).join('');
  }
  function render() {
    stopTimers();
    const app = $('#adminApp'); if (app) app.classList.remove('side-open');
    if (!state.config) return;
    if (!TITLES[state.tab]) state.tab = 'site';
    renderSide();
    const t = TITLES[state.tab] || TITLES.site;
    $('#pageTitle').textContent = t[0]; $('#pageSub').textContent = t[1];
    const view = $('#view');
    let html = '';
    switch (state.tab) {
      case 'site': html = viewSite(); break;
      case 'copy-home': html = viewCopy('home'); break;
      case 'copy-pages': html = viewCopy('pages'); break;
      case 'features': html = viewFeatures(); break;
      case 'cards': html = viewCards(); break;
      case 'discover': html = viewDiscover(); break;
      case 'nav': html = viewNav(); break;
      case 'downloads': html = viewDownloads(); break;
      case 'mobile': html = viewMobile(); break;
      case 'ads': html = viewAds(); break;
      case 'moli': html = viewMoli(); break;
      case 'signin': html = viewSignin(); break;
      case 'invite': html = viewInvite(); break;
      case 'link': html = viewLink(); break;
      case 'link-monitor': html = viewLinkMonitor(); break;
      case 'link-backup': html = viewLinkBackup(); break;
      case 'server': html = viewServer(); break;
      case 'data': html = viewData(); break;
      default: html = viewSite();
    }
    view.innerHTML = html;
    view.classList.remove('is-in'); void view.offsetWidth; view.classList.add('is-in');
    initView();
  }

  /* ================= views ================= */
  function viewSite() {
    const m = state.config.meta || {}; const ht = state.config.heroText || {}; const im = state.config.images || {};
    const mf = META_FIELDS.map(([k, label, type]) => {
      const val = Array.isArray(m[k]) ? m[k].join(', ') : (m[k] == null ? '' : m[k]);
      return type === 'textarea' ? `<div class="field" style="grid-column:1/-1"><label>${esc(label)}</label><textarea data-meta="${attr(k)}">${esc(val)}</textarea></div>` : `<div class="field"><label>${esc(label)}</label><input data-meta="${attr(k)}" value="${attr(val)}"></div>`;
    }).join('');
    const imgSlot = (key, title, hint, square) => {
      const val = im[key] || ''; const src = val || '/icon-192.png';
      return `<div class="field"><label>${esc(title)}</label><div class="img-preview ${square ? 'square' : ''}"><img id="imgPrev-${key}" src="${attr(src)}" alt=""></div><input data-imgurl="${key}" class="mono" value="${attr(val)}" placeholder="/files/images/… 或 https://…"><div class="upload-row"><label class="adm-btn adm-btn-ghost adm-btn-xs file-btn">上传图片<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-upload-img="${key}"></label><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="img-clear" data-key="${key}">清空</button></div><div class="hint">${esc(hint || '')}</div></div>`;
    };
    return `
    <div class="panel">
      <div class="panel-head"><div><h2>站点与版头</h2><p>站名、副标题、简介、页脚与备案信息；这些字段会进入浏览器标题、页头、首页和页脚。</p><div class="panel-sub">META</div></div></div>
      <div class="grid3">${mf}</div>
    </div>
    <div class="panel">
      <div class="panel-head"><div><h2>主视觉小字</h2><p>首页主标题下方的手写感批注；留空则不显示。</p><div class="panel-sub">HERO TEXT</div></div></div>
      <div class="grid3">
        <div class="field"><label>capLeft</label><input data-herotext="capLeft" value="${attr(ht.capLeft || '')}"></div>
        <div class="field"><label>capRight（未使用）</label><input data-herotext="capRight" value="${attr(ht.capRight || '')}"></div>
        <div class="field"><label>note</label><input data-herotext="note" value="${attr(ht.note || '')}"></div>
      </div>
    </div>
    <div class="panel">
      <div class="panel-head"><div><h2>界面图片</h2><p>站点标志（页头/页脚/后台）、首页主视觉背景、头像。上传后自动写入 /files/images/ 并填入地址；点「保存基础设置」生效。</p><div class="panel-sub">IMAGES</div></div></div>
      <div class="grid3">${imgSlot('logo', '站点标志', '页头、页脚与后台使用；建议正方形。', true)}${imgSlot('hero', '首页主视觉背景', '可选；会以低透明度垫在首页主视觉右侧/背景。', false)}${imgSlot('avatar', '头像', '可留空；logo 为空时作为兜底。', true)}</div>
      <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-meta">保存基础设置</button><span class="panel-note" style="margin:0">已下线旧版手记模块，不再展示手记页面。</span></div>
    </div>`;
  }
  function viewCopy(which) {
    const groups = SCHEMA.filter((g) => which === 'home' ? g.group.indexOf('首页') === 0 : g.group.indexOf('首页') !== 0);
    const body = groups.map((g) => `<div class="panel"><div class="panel-head"><div><h2>${esc(g.group)}</h2></div></div><div class="grid2">${g.fields.map(([path, label, type]) => {
      const val = getp(state.config.site, path); const sval = val == null ? '' : val;
      return type === 'textarea' ? `<div class="field" style="grid-column:1/-1"><label>${esc(label)}</label><textarea data-sitepath="${attr(path)}" rows="3">${esc(sval)}</textarea></div>` : `<div class="field"><label>${esc(label)}</label><input data-sitepath="${attr(path)}" value="${attr(sval)}"></div>`;
    }).join('')}</div></div>`).join('');
    return `<div class="notice">支持 <b>**高亮**</b>（标题转渐变，正文转加粗）、换行；可用占位符 <code>{count}</code> 素材数、<code>{cats}</code> 导航分类数。改完点底部保存。</div>${body}<div class="panel"><div class="panel-foot" style="border:0;padding:0;margin:0"><button class="adm-btn adm-btn-primary" type="button" data-act="save-copy">保存${which === 'home' ? '首页' : '页面'}文案</button><span class="panel-note" style="margin:0">保存后刷新前台即可看到。</span></div></div>`;
  }
  function viewFeatures() {
    const feats = state.config.site.features || [];
    const iconOpts = (cur) => ACTS.features.map((i) => `<option value="${i}" ${i === cur ? 'selected' : ''}>${i}</option>`).join('');
    const visOpts = (cur) => ACTS.visuals.map(([v, label]) => `<option value="${v}" ${v === (cur || '') ? 'selected' : ''}>${label}</option>`).join('');
    return `<div class="notice">功能模块同时用于首页 Bento 和「功能介绍」页。可增删、上下移动；标题中的 <b>**文字**</b> 会在前台转成渐变高亮。</div>
      <div class="feat-list">${feats.map((f, i) => `
        <div class="feat-card" data-i="${i}">
          <div class="feat-head"><span class="swatch">${String(i + 1).padStart(2, '0')}</span><strong>${esc(f.title || '未命名功能')}</strong><div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="feat-up" data-i="${i}" ${i === 0 ? 'disabled' : ''}>↑ 上移</button><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="feat-down" data-i="${i}" ${i === feats.length - 1 ? 'disabled' : ''}>↓ 下移</button><button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="feat-del" data-i="${i}">删除</button></div></div>
          <div class="feat-body">
            <div class="grid3">
              <div class="field"><label>标题</label><input data-fk="title" value="${attr(f.title || '')}"></div>
              <div class="field"><label>编号</label><input data-fk="num" value="${attr(f.num || '')}"></div>
              <div class="field"><label>小标签 / KICKER</label><input data-fk="kicker" value="${attr(f.kicker || '')}"></div>
            </div>
            <div class="grid3">
              <div class="field"><label>图标</label><select data-fk="icon">${iconOpts(f.icon || 'spark')}</select></div>
              <div class="field"><label>右侧视觉</label><select data-fk="visual">${visOpts(f.visual || '')}</select></div>
              <div class="field"><label>标签（逗号分隔）</label><input data-fk="tags" value="${attr((f.tags || []).join(', '))}"></div>
            </div>
            <div class="field"><label>配图 URL（可空，留空则用上方示意视觉）</label><input data-fk="image" value="${attr(f.image || '')}" placeholder="/diyai-assets/xxx.webp 或 https://…"></div>
            <div class="field"><label>一句话简介（首页卡片）</label><textarea data-fk="short" rows="2">${esc(f.short || '')}</textarea></div>
            <div class="field"><label>正文段落（空行 / 一行一段）</label><textarea data-fk="long" rows="4">${esc((f.long || []).join('\n'))}</textarea></div>
            <div class="field"><label>要点（一行一条）</label><textarea data-fk="bullets" rows="4">${esc((f.bullets || []).join('\n'))}</textarea></div>
          </div>
        </div>`).join('') || '<div class="empty"><strong>还没有功能模块</strong>点「新增功能」添加第一条。</div>'}</div>
      <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-features">保存功能介绍</button><button class="adm-btn adm-btn-ghost" type="button" data-act="feat-add">+ 新增功能</button><span class="panel-note" style="margin:0">功能页的正文、要点与首页卡片共用同一份数据。</span></div>`;
  }
  function isMaterialCard(r) {
    if (!r || !r.name) return false;
    const kind = String(r.kind || r.installType || '').toLowerCase();
    const group = String(r.group || '');
    const category = String(r.category || '');
    const materialCats = ['图片素材', '3D素材', '其他素材'];
    if (kind === 'material' || group.includes('素材') || materialCats.includes(category)) return true;
    return (r.kind || r.installType || 'mod') === 'mod' || /角色/.test(group);
  }
  function filteredCards() {
    const reg = state.config.registry || [];
    let arr = reg.filter(isMaterialCard);
    if (state.cards.cat !== 'all') arr = arr.filter((r) => String(r.category || '') === state.cards.cat);
    const q = String(state.cards.q || '').trim().toLowerCase();
    if (q) arr = arr.filter((r) => [r.name, r.id, r.desc, r.genre, r.category].some((v) => String(v || '').toLowerCase().includes(q)));
    return arr;
  }
  function viewCards() {
    const all = state.config.registry || [];
    const mods = all.filter(isMaterialCard);
    const counts = {}; mods.forEach((r) => { const c = String(r.category || '其他'); counts[c] = (counts[c] || 0) + 1; });
    const cats = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const genress = Array.from(new Set(mods.map((r) => String(r.genre || '').trim()).filter(Boolean))).sort();
    const sel = state.cards.selected;
    const modIds = new Set(mods.map((r) => String(r.id)));
    const selCount = Array.from(sel).filter((id) => modIds.has(String(id))).length;
    const arr = filteredCards(); const pages = Math.max(1, Math.ceil(arr.length / state.cards.size));
    if (state.cards.page > pages) state.cards.page = pages; if (state.cards.page < 1) state.cards.page = 1;
    const start = (state.cards.page - 1) * state.cards.size; const slice = arr.slice(start, start + state.cards.size);

    const typeRows = cats.map((c) => `<div class="type-row" data-type-old="${attr(c)}"><input data-type-input="${attr(c)}" value="${attr(c)}" aria-label="类型名称"><span class="badge">${fmt(counts[c])} 项</span><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="card-type-rename" data-old="${attr(c)}">重命名</button>${c === '其他' ? '' : `<button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="card-type-del" data-old="${attr(c)}">删除并归入其他</button>`}<button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="card-type-pick" data-cat="${attr(c)}">只看此类型</button></div>`).join('');

    const rows = slice.map((r) => {
      const id = String(r.id);
      return `<div class="reg-item">
        <label class="reg-check" title="选择这项素材"><input type="checkbox" class="reg-sel" data-id="${attr(id)}" ${sel.has(id) ? 'checked' : ''} aria-label="选择 ${attr(r.name || id)}"></label>
        <details class="details reg-card" data-orig="${attr(id)}">
        <summary><img class="thumb" src="${attr(r.cover || '/icon-192.png')}" alt="" loading="lazy"><strong style="font-family:var(--serif);font-size:13.5px">${esc(r.name || id)}</strong><span class="badge">${esc(r.category || '未分类')}</span><span class="badge">${esc(r.id)}</span><span class="mono" style="margin-left:auto">${esc(r.version || '')}</span></summary>
        <div class="details-body">
          <div class="grid3">
            <div class="field"><label>名称</label><input data-rk="name" value="${attr(r.name || '')}"></div>
            <div class="field"><label>ID</label><input data-rk="id" class="mono" value="${attr(id)}"></div>
            <div class="field"><label>一级分类</label><input data-rk="category" value="${attr(r.category || '')}" list="dl-cats" placeholder="图片素材 / 3D素材 / 其他素材"></div>
          </div>
          <div class="grid3">
            <div class="field"><label>分辨率子类（仅图片素材）</label><input data-rk="genre" value="${attr(r.genre || '')}" list="dl-genres" placeholder="1080p / 手机分辨率 / 2K / 4K"></div>
            <div class="field"><label>版本</label><input data-rk="version" class="mono" value="${attr(r.version || '')}"></div>
            <div class="field"><label>更新时间</label><input data-rk="updated" class="mono" value="${attr(r.updated || '')}" placeholder="2026-12-16"></div>
          </div>
          <div class="grid3">
            <div class="field"><label>下载量</label><input data-rk="downloads" type="number" value="${attr(String(r.downloads || 0))}"></div>
            <div class="field"><label>网盘链接（百度网盘）</label><input data-rk="url" class="mono" value="${attr(r.url || '')}" placeholder="https://pan.baidu.com/s/…"></div>
            <div class="field"><label>提取码</label><input data-rk="code" class="mono" value="${attr(r.code || '')}" placeholder="4 位提取码"></div>
          </div>
          <div class="grid2">
            <div class="field"><label>封面 / 展示图地址（cover）</label><input data-rk="cover" class="mono" value="${attr(r.cover || '')}" placeholder="/files/images/…"><div class="upload-row"><label class="adm-btn adm-btn-ghost adm-btn-xs file-btn">上传封面<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-upload-cover="${attr(id)}"></label><span class="hint">上传后填回 cover 字段</span></div></div>
            <div class="field"><label>标签（逗号分隔）</label><input data-rk="tags" value="${attr((r.tags || []).join(', '))}"></div>
          </div>
          <div class="field"><label>一句话说明</label><input data-rk="desc" value="${attr(r.desc || '')}"></div>
        </div>
      </details></div>`;
    }).join('');

    return `<div class="notice">共 <b>${fmt(mods.length)}</b> 项素材；当前筛选 <b>${fmt(arr.length)}</b> 条；已选 <b>${fmt(selCount)}</b> 项。单项编辑后点「保存当前页」；批量操作会立即保存。搜索 / 翻页前请先保存，否则未保存改动会丢失。</div>
      <datalist id="dl-cats">${cats.map((c) => `<option value="${attr(c)}">`).join('')}</datalist>
      <datalist id="dl-genres">${genress.map((c) => `<option value="${attr(c)}">`).join('')}</datalist>
      ${state.cards.showTypes ? `<div class="panel" style="margin-bottom:14px">
        <div class="panel-head"><div><h2>类型管理</h2><p>类型就是素材上的「分类」字段；前台的筛选标签与数量由它自动生成，没有单独的类型表。</p></div><div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="card-types">收起</button></div></div>
        <div>${typeRows || '<div class="empty">还没有类型</div>'}</div>
        <div class="notice" style="margin:12px 0 0"><b>怎么新增：</b>给素材设置一个新分类就会自动出现新类型——可以单项改分类，或勾选后在下方的「批量改类型」里直接输入新名字。<br><b>重命名：</b>把该类型下所有素材一次性改到新名字（目标类型已存在会合并）。<b>删除：</b>素材归入「其他」，不会删素材和文件。</div>
      </div>` : ''}
      <div class="bulkbar" id="bulkBar">
        <div class="bulk-head"><b>批量管理</b><span class="badge ${selCount ? 'on' : ''}" id="bulkCount">已选 ${fmt(selCount)} 项</span><span class="panel-note" style="margin:0">可跨页、跨筛选勾选；批量操作立即写入配置。</span><span class="spacer"></span><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="card-select-page">全选当前页</button><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="card-select-all">全选当前筛选（${fmt(arr.length)}）</button><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="card-select-none" ${selCount ? '' : 'disabled'}>清空选择</button></div>
        <div class="bulk-actions">
          <span class="bulk-label">批量改类型</span><input id="bulkCat" list="dl-cats" placeholder="已有或新类型名"><button class="adm-btn adm-btn-soft adm-btn-xs" type="button" data-act="card-bulk-cat">应用</button>
          <span class="bulk-label">批量改分辨率子类</span><input id="bulkGenre" list="dl-genres" placeholder="1080p / 手机分辨率 / 2K / 4K"><button class="adm-btn adm-btn-soft adm-btn-xs" type="button" data-act="card-bulk-genre">应用</button>
          <span class="bulk-label">标签</span><select id="bulkTagMode"><option value="add">添加</option><option value="remove">移除</option></select><input id="bulkTags" placeholder="标签，逗号分隔"><button class="adm-btn adm-btn-soft adm-btn-xs" type="button" data-act="card-bulk-tags">应用</button>
          <span class="spacer"></span><button class="adm-btn adm-btn-danger adm-btn-sm" type="button" data-act="card-bulk-del">删除所选</button>
        </div>
      </div>
      <div class="toolbar"><div class="search"><input id="cardQ" type="search" placeholder="搜名称 / ID / 简介 / 分类…" value="${attr(state.cards.q)}"></div><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="card-search">检索</button><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="card-clear">清空</button><span class="spacer"></span><button class="adm-btn ${state.cards.showTypes ? 'adm-btn-soft' : 'adm-btn-ghost'} adm-btn-sm" type="button" data-act="card-types">${state.cards.showTypes ? '收起类型管理' : '类型管理'}</button><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="card-add">+ 新增素材</button></div>
      <div class="chips"><button class="chip ${state.cards.cat === 'all' ? 'active' : ''}" type="button" data-card-cat="all">全部 <em>${fmt(mods.length)}</em></button>${cats.map((c) => `<button class="chip ${state.cards.cat === c ? 'active' : ''}" type="button" data-card-cat="${attr(c)}">${esc(c)} <em>${fmt(counts[c])}</em></button>`).join('')}</div>
      <div id="cardsGrid">${rows || '<div class="empty"><strong>没有匹配的素材</strong>换个关键词或切回「全部」分类。</div>'}</div>
      <div class="pager"><span>第 ${state.cards.page} / ${pages} 页 · 共 ${fmt(arr.length)} 条</span><span class="spacer"></span><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="card-page" data-page="${Math.max(1, state.cards.page - 1)}" ${state.cards.page <= 1 ? 'disabled' : ''}>上一页</button><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="card-page" data-page="${Math.min(pages, state.cards.page + 1)}" ${state.cards.page >= pages ? 'disabled' : ''}>下一页</button></div>
      <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="card-save">保存当前页</button><span class="panel-note" style="margin:0">素材原文件存百度网盘，站内只展示封面与简介、不提供原文件直链；分类/子类改名会立即同步到前台筛选与素材显示。</span></div>`;
  }

  function viewNav() {
    const nav = state.config.nav || [];
    return `<div class="notice">分类与站点均按顺序渲染到前台「导航」页；改完点保存；增删、移动会自动保存。</div>
      ${nav.map((c, ci) => `<div class="panel nav-cat-block">
        <div class="panel-head"><div style="flex:1"><div class="field"><label>分类名</label><input data-navcat value="${attr(c.cat || '')}" style="max-width:280px"></div></div><div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="nav-upcat" data-i="${ci}" ${ci === 0 ? 'disabled' : ''}>↑ 上移</button><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="nav-downcat" data-i="${ci}" ${ci === nav.length - 1 ? 'disabled' : ''}>↓ 下移</button><button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="nav-delcat" data-i="${ci}">删分类</button></div></div>
        <div class="panel-foot" style="margin-top:0;border:0;padding-top:0"><button class="adm-btn adm-btn-soft adm-btn-xs" type="button" data-act="nav-additem" data-i="${ci}">+ 添加站点</button><span class="panel-note" style="margin:0">${(c.items || []).length} 个站点</span></div>
        ${(c.items || []).map((it, ii) => `<div class="nav-item-row" style="border-top:1px dashed var(--line);margin-top:10px;padding-top:10px"><div class="grid4"><div class="field"><label>名称</label><input data-ni="name" value="${attr(it.name || '')}"></div><div class="field" style="grid-column:span 2"><label>链接</label><input data-ni="url" class="mono" value="${attr(it.url || '')}"></div><div class="field"><label>标签</label><input data-ni="tag" value="${attr(it.tag || '')}"></div></div><div class="grid2" style="margin-top:8px"><div class="field"><label>说明（可空）</label><input data-ni="desc" value="${attr(it.desc || '')}"></div><div class="item-actions" style="align-self:end;padding-bottom:3px"><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="nav-upitem" data-i="${ci}" data-j="${ii}" ${ii === 0 ? 'disabled' : ''}>↑</button><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="nav-downitem" data-i="${ci}" data-j="${ii}" ${ii === (c.items || []).length - 1 ? 'disabled' : ''}>↓</button><button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="nav-delitem" data-i="${ci}" data-j="${ii}">删除</button></div></div></div>`).join('')}
      </div>`).join('')}
      ${nav.length ? '' : '<div class="empty"><strong>还没有导航分类</strong>点「新增分类」开始。</div>'}
      <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-nav">保存导航</button><button class="adm-btn adm-btn-ghost" type="button" data-act="nav-addcat">+ 新增分类</button></div>`;
  }
  function viewDiscover() {
    const list = state.config.discover || [];
    return `<div class="notice">在前台「发现」栏目发布自调查文章；正文支持 Markdown（标题、加粗、列表、引用、代码块、链接）。草稿不在前台显示；置顶排在列表最前。</div>
      ${list.map((d, i) => `<div class="panel discover-row" data-id="${attr(d.id || '')}">
        <div class="panel-head"><div style="flex:1"><div class="item-head" style="padding:0"><div class="nm">${esc(d.title || '未命名文章')} <span class="badge ${d.draft ? 'off' : 'on'}">${d.draft ? '草稿' : '已发布'}</span>${d.pinned ? ' <span class="badge on">置顶</span>' : ''}</div></div></div><div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="disc-up" data-i="${i}" ${i === 0 ? 'disabled' : ''}>↑ 上移</button><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="disc-down" data-i="${i}" ${i === list.length - 1 ? 'disabled' : ''}>↓ 下移</button><button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="disc-del" data-i="${i}">删除</button></div></div>
        <div class="grid4" style="margin-top:10px">
          <div class="field" style="grid-column:span 2"><label>标题</label><input data-dk="title" value="${attr(d.title || '')}"></div>
          <div class="field"><label>分类</label><input data-dk="category" value="${attr(d.category || '')}"></div>
          <div class="field"><label>日期</label><input type="date" data-dk="date" value="${attr(d.date || '')}"></div>
        </div>
        <div class="grid2" style="margin-top:8px">
          <div class="field"><label>作者</label><input data-dk="author" value="${attr(d.author || 'WASABI LAB')}"></div>
          <div class="field"><label>标签（逗号分隔）</label><input data-dk="tags" value="${attr((d.tags || []).join(', '))}"></div>
        </div>
        <div class="field" style="margin-top:8px"><label>封面图 URL（可空）</label><input data-dk="cover" class="mono" value="${attr(d.cover || '')}"></div>
        <div class="grid2" style="margin-top:8px">
          <div class="field"><label>附件 URL（可空）</label><input data-dk="file" class="mono" value="${attr(d.file || '')}" placeholder="/files/xxx.xlsx 或 https://…"></div>
          <div class="field"><label>附件文件名（可空）</label><input data-dk="fileName" class="mono" value="${attr(d.fileName || '')}" placeholder="展示用文件名"></div>
        </div>
        <div class="field" style="margin-top:8px"><label>摘要（列表卡片简介）</label><textarea data-dk="excerpt" rows="2">${attr(d.excerpt || '')}</textarea></div>
        <div class="field" style="margin-top:8px"><label>正文（Markdown）</label><textarea data-dk="body" rows="10" style="font-family:var(--mono);font-size:12px">${attr(d.body || '')}</textarea></div>
        <div class="grid2" style="margin-top:8px">
          <label class="checkline"><input type="checkbox" data-dk="pinned" ${d.pinned ? 'checked' : ''}> 置顶</label>
          <label class="checkline"><input type="checkbox" data-dk="draft" ${d.draft ? 'checked' : ''}> 草稿（不在前台显示）</label>
        </div>
      </div>`).join('')}
      ${list.length ? '' : '<div class="empty"><strong>还没有文章</strong>点「新增文章」开始。</div>'}
      <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-discover">保存发现文章</button><button class="adm-btn adm-btn-ghost" type="button" data-act="disc-add">+ 新增文章</button></div>`;
  }
  function viewDownloads() {
    const ds = state.config.downloads || [];
    return `<div class="notice">与前台「软件发布 / 下载」页对应：名称、版本、体积、SHA、URL、说明与子包都在这里。手机端版本号与更新日志在「手机端运营 → 版本与关于」；两处请保持一致。</div>
      ${ds.map((d, i) => `<div class="panel dl-item" data-di="${i}">
        <div class="panel-head"><div><div class="item-head" style="padding:0"><div class="nm">${esc(d.name || '未命名')} <span class="badge ${d.status === 'on' ? 'on' : 'off'}">${d.status === 'on' ? 'ON' : 'OFF'}</span><span class="badge">${esc(d.platform || '')}</span></div><div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="dl-toggle" data-i="${i}">${d.status === 'on' ? '下架' : '上架'}</button><button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="dl-del" data-i="${i}">删除条目</button></div></div></div></div>
        <div class="grid3">
          <div class="field"><label>名称</label><input data-dk="name" value="${attr(d.name || '')}"></div>
          <div class="field"><label>平台</label><input data-dk="platform" value="${attr(d.platform || '')}"></div>
          <div class="field"><label>版本</label><input data-dk="version" class="mono" value="${attr(d.version || '')}"></div>
        </div>
        <div class="grid4" style="margin-top:10px">
          <div class="field"><label>体积（文字）</label><input data-dk="size" class="mono" value="${attr(d.sizeText || (typeof d.size === 'number' ? d.size : (d.size || '')))}"></div>
          <div class="field"><label>SHA-256</label><input data-dk="sha" class="mono" value="${attr(d.sha256 || d.sha || '')}"></div>
          <div class="field"><label>基础下载数</label><input data-dk="downloads" type="number" value="${attr(String(d.downloads || 0))}"></div>
          <div class="field"><label>下载地址</label><input data-dk="url" class="mono" value="${attr(d.url || '')}"></div>
        </div>
        <div class="grid2" style="margin-top:10px"><div class="field"><label>备注 / 更新说明</label><textarea data-dk="note" rows="3">${esc(d.note || '')}</textarea></div><div class="field"><label>安装提示（可空）</label><textarea data-dk="hint" rows="3">${esc(d.hint || '')}</textarea></div></div>
        <div style="margin-top:10px"><div class="panel-sub">子包 / VARIANTS</div>${(d.variants || []).map((v, j) => `<div class="dl-var" data-vkey="${attr(v.key || ('v' + j))}" style="border:1px dashed var(--line);border-radius:10px;padding:10px;margin-top:8px"><div class="grid4"><div class="field"><label>平台</label><input data-vk="platform" value="${attr(v.platform || '')}"></div><div class="field"><label>版本</label><input data-vk="version" class="mono" value="${attr(v.version || '')}"></div><div class="field"><label>体积</label><input data-vk="size" class="mono" value="${attr(v.size || '')}"></div><div class="field"><label>SHA</label><input data-vk="sha" class="mono" value="${attr(v.sha || '')}"></div></div><div class="grid2" style="margin-top:8px"><div class="field"><label>下载地址</label><input data-vk="url" class="mono" value="${attr(v.url || '')}"></div><div class="field"><label>标签</label><input data-vk="label" value="${attr(v.label || '')}"></div></div><button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="dl-delvar" data-i="${i}" data-vkey="${attr(v.key || ('v' + j))}" style="margin-top:8px">删除子包</button></div>`).join('')}<button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="dl-addvar" data-i="${i}" style="margin-top:8px">+ 添加子包</button></div>
      </div>`).join('')}
      ${ds.length ? '' : '<div class="empty"><strong>还没有下载条目</strong>点「新增条目」添加。</div>'}
      <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-downloads">保存下载条目</button><button class="adm-btn adm-btn-ghost" type="button" data-act="dl-add">+ 新增条目</button></div>`;
  }
  function viewMobile() {
    const a = state.config.mobileApp || {};
    return `<div class="notice">手机端启动后会读取 <code>/api/mobile-version</code>（即 mobileApp）。保存后会更新 <code>updatedAt</code>；与「软件发布」里的 Android 条目请保持一致。</div>
      <div class="panel"><div class="panel-head"><div><h2>版本与更新</h2><p>版本号、下载地址、SHA-256、更新日志与强更/自动下载策略。</p></div></div>
        <div class="grid3">
          <div class="field"><label>启用更新下发</label><select data-app="enabled"><option value="true" ${a.enabled !== false ? 'selected' : ''}>开启</option><option value="false" ${a.enabled === false ? 'selected' : ''}>关闭</option></select></div>
          <div class="field"><label>versionName</label><input data-app="versionName" class="mono" value="${attr(a.versionName || '1.28')}"></div>
          <div class="field"><label>versionCode</label><input data-app="versionCode" type="number" class="mono" value="${attr(String(a.versionCode || 264))}"></div>
        </div>
        <div class="grid2" style="margin-top:10px"><div class="field"><label>下载地址 downloadUrl</label><input data-app="downloadUrl" class="mono" value="${attr(a.downloadUrl || '')}"></div><div class="field"><label>SHA-256</label><input data-app="sha256" class="mono" value="${attr(a.sha256 || '')}"></div></div>
        <div class="field" style="margin-top:10px"><label>更新日志 changelog</label><textarea data-app="changelog" rows="4">${esc(a.changelog || '')}</textarea></div>
        <div class="grid4" style="margin-top:10px">
          <div class="field"><label>强制更新</label><select data-app="forceUpdate"><option value="false" ${!a.forceUpdate ? 'selected' : ''}>否</option><option value="true" ${a.forceUpdate ? 'selected' : ''}>是</option></select></div>
          <div class="field"><label>自动下载</label><select data-app="autoDownload"><option value="false" ${!a.autoDownload ? 'selected' : ''}>否</option><option value="true" ${a.autoDownload ? 'selected' : ''}>是</option></select></div>
          <div class="field"><label>检查间隔（小时）</label><input data-app="refreshHours" type="number" class="mono" value="${attr(String(a.refreshHours || 6))}"></div>
          <div class="field"><label>最后下发</label><input value="${attr(a.updatedAt || '—')}" readonly class="mono"></div>
        </div>
      </div>
      <div class="panel"><div class="panel-head"><div><h2>作者信息（手机端关于页）</h2><p>只影响手机端「关于」与联系入口，不动版本。</p></div></div>
        <div class="grid2"><div class="field"><label>作者名称</label><input data-app="authorName" value="${attr(a.authorName || 'DIY-AI')}"></div><div class="field"><label>作者网址</label><input data-app="siteUrl" class="mono" value="${attr(a.siteUrl || '')}"></div></div>
        <div class="grid2" style="margin-top:10px"><div class="field"><label>联系邮箱</label><input data-app="contactEmail" class="mono" value="${attr(a.contactEmail || '')}"></div><div class="field"><label>联系方式备注</label><input data-app="contactNote" value="${attr(a.contactNote || '')}"></div></div>
      </div>
      ${MOBILE_APP_KEYS.map((key) => {
        const m = state.config.mobileApps[key] || mobileAppDefaults(key);
        return `<div class="panel" data-ma="${key}">
          <div class="panel-head"><div><h2>${esc(m.name || MOBILE_APP_NAMES[key])} · 版本与更新</h2><p>包名、版本、下载地址、SHA-256 与强更策略，与主包独立配置。</p></div></div>
          <div class="grid4">
            <div class="field"><label>启用更新下发</label><select data-ma-k="enabled"><option value="true" ${m.enabled !== false ? 'selected' : ''}>开启</option><option value="false" ${m.enabled === false ? 'selected' : ''}>关闭</option></select></div>
            <div class="field"><label>versionName</label><input data-ma-k="versionName" class="mono" value="${attr(m.versionName || '')}"></div>
            <div class="field"><label>versionCode</label><input data-ma-k="versionCode" type="number" class="mono" value="${attr(String(m.versionCode || 0))}"></div>
            <div class="field"><label>latestVersionCode（0=用 versionCode）</label><input data-ma-k="latestVersionCode" type="number" class="mono" value="${attr(String(m.latestVersionCode || 0))}"></div>
          </div>
          <div class="grid2" style="margin-top:10px"><div class="field"><label>包名 packageName</label><input data-ma-k="packageName" class="mono" value="${attr(m.packageName || '')}"></div><div class="field"><label>下载地址 downloadUrl</label><input data-ma-k="downloadUrl" class="mono" value="${attr(m.downloadUrl || '')}"></div></div>
          <div class="grid2" style="margin-top:10px"><div class="field"><label>SHA-256</label><input data-ma-k="sha256" class="mono" value="${attr(m.sha256 || '')}"></div><div class="field"><label>体积（字节 size）</label><input data-ma-k="size" type="number" class="mono" value="${attr(String(m.size || 0))}"></div></div>
          <div class="field" style="margin-top:10px"><label>更新日志 changelog</label><textarea data-ma-k="changelog" rows="3">${esc(m.changelog || '')}</textarea></div>
          <div class="grid4" style="margin-top:10px">
            <div class="field"><label>强制更新</label><select data-ma-k="forceUpdate"><option value="false" ${!m.forceUpdate ? 'selected' : ''}>否</option><option value="true" ${m.forceUpdate ? 'selected' : ''}>是</option></select></div>
            <div class="field"><label>自动下载</label><select data-ma-k="autoDownload"><option value="false" ${!m.autoDownload ? 'selected' : ''}>否</option><option value="true" ${m.autoDownload ? 'selected' : ''}>是</option></select></div>
            <div class="field"><label>检查间隔（小时）</label><input data-ma-k="refreshHours" type="number" class="mono" value="${attr(String(m.refreshHours || 6))}"></div>
            <div class="field"><label>最低版本码 minVersionCode</label><input data-ma-k="minVersionCode" type="number" class="mono" value="${attr(String(m.minVersionCode || 0))}"></div>
          </div>
        </div>`;
      }).join('')}
      <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-mobile-app">保存手机端信息</button></div>`;
  }
  const DIY_MGR_URL = 'https://jiemoai.work/diyfuye/mgr-diy-4b8e13.html';
  function diyPageActions(idx, url) {
    return `<div class="item-actions diy-page-actions" style="margin-top:8px">
      <button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="diy-page-preview" data-idx="${idx}">预览手机效果</button>
      <button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="diy-page-open" data-idx="${idx}" data-url="${attr(url)}">新窗口打开 ↗</button>
      <button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="diy-page-copy" data-idx="${idx}" data-url="${attr(url)}">复制地址</button>
      <button class="adm-btn adm-btn-primary adm-btn-xs" type="button" data-act="diy-page-edit" data-idx="${idx}">编辑页面内容</button>
    </div>`;
  }
  function diyPageUrl(idx, el) {
    const inp = document.querySelector(`[data-moli-k="pages.${idx}.url"]`);
    const v = String((inp && inp.value) || '').trim();
    return v || String((el && el.getAttribute('data-url')) || '').trim();
  }
  function closePagePreview() {
    const ov = document.getElementById('diyPagePreview');
    if (ov) ov.remove();
    document.body.style.overflow = '';
  }
  function openPagePreview(url, title) {
    closePagePreview();
    const ov = document.createElement('div');
    ov.id = 'diyPagePreview';
    ov.className = 'pgm-overlay';
    ov.innerHTML = `<div class="pgm-box">
      <div class="pgm-head"><b>${esc(title || '页面预览')}</b><span class="pgm-url mono">${esc(url)}</span>
        <button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="diy-page-reload">刷新</button>
        <button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="diy-page-open2">新窗口 ↗</button>
        <button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="diy-page-close">关闭</button>
      </div>
      <div class="pgm-body"><iframe class="pgm-frame" src="${attr(url)}" title="页面预览"></iframe></div>
    </div>`;
    ov.addEventListener('click', (e) => { if (e.target === ov) closePagePreview(); });
    ov.querySelector('[data-act="diy-page-reload"]').onclick = () => { const f = ov.querySelector('.pgm-frame'); if (f) f.src = f.src; };
    ov.querySelector('[data-act="diy-page-open2"]').onclick = () => window.open(url, '_blank', 'noopener');
    ov.querySelector('[data-act="diy-page-close"]').onclick = closePagePreview;
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
  }
  function viewMoli() {
    const sels = (pairs, val) => pairs.map(([v, t]) => `<option value="${attr(v)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
    const foldBtns = '<div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="ads-fold-all">展开全部</button><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="ads-fold-none">折叠全部</button></div>';
    const cards = MOLI_APP_KEYS.map((key) => {
      const a = state.config.moliApps[key] || moliDefaults(key);
      const sp = a.splash || {}; const sdk = sp.sdk || {}; const direct = sp.direct || {}; const au = a.author || {}; const links = Array.isArray(au.links) ? au.links : [];
      const lg = a.legal || {}; const pagesArr = Array.isArray(a.pages) ? a.pages : [];
      const pg0 = pagesArr[0] || {}; const pg1 = pagesArr[1] || {};
      const linkRows = links.map((l, i) => `<div class="moli-link-row" style="display:grid;grid-template-columns:0.8fr 1.5fr 2fr auto;gap:8px;margin-top:8px;align-items:end">
        <div class="field"><label>名称</label><input data-moli-link="label" value="${attr(l.label || '')}" placeholder="QQ / 邮箱 / 哔哩哔哩"></div>
        <div class="field"><label>展示文本</label><input data-moli-link="value" value="${attr(l.value || '')}" placeholder="1057787214"></div>
        <div class="field"><label>跳转 URL（可空）</label><input data-moli-link="url" class="mono" value="${attr(l.url || '')}" placeholder="https://… / mailto:…"></div>
        <button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="moli-dellink" data-app="${key}" data-i="${i}">删除</button>
      </div>`).join('');
      const isDiy = key === 'diyfuye';
      const mode = isDiy ? moliDiyMode(sp) : moliModeOf(sp);
      const sdkFull = sdk.fullPosId || sdk.fullscreenPosId || '';
      const modeState = isDiy
        ? (mode === 'off' ? '开屏已关闭（直接进首页）' : (mode === 'direct' ? '直链开屏（DIY副业开屏图 + 点击链接）' : ('SDK 开屏开启' + (sdkFull ? '（开屏位 → 全屏插屏位两级）' : ''))))
        : (mode === 'direct' ? ('直链开屏' + (direct.url ? '（已配直链）' : '（未配直链）')) : (mode === 'sdk' ? ('SDK 开屏开启' + (sdkFull ? '（开屏主 + 全屏辅）' : '')) : '开屏已关闭（不展示）'));
      const sdkState = modeState;
      const cooldownSec = sp.cooldownSeconds == null ? 300 : sp.cooldownSeconds;
      const foldMeta = esc(`${sdkState} · 冷却 ${cooldownSec}s · 作者 ${au.name || '未填'} · 链接 ${links.length} 条 · v${String(a.version || 1)}`);
      const diySplashControls = `
          <div class="panel-sub" style="margin-top:12px">开屏形式（后台一键切换，三选一互不兜底）</div>
          <div class="grid4">
            <div class="field"><label>开屏形式</label><select data-moli-k="splash.mode">${sels([['sdk', 'SDK 广告（开屏位 → 全屏插屏位两级）'], ['direct', '直链开屏（DIY副业开屏图 + 点击链接）'], ['off', '关（不展示开屏，直接进首页）']], mode)}</select></div>
            <div class="field"><label>当前选择</label><div class="hint" style="padding-top:6px;line-height:1.45">直链：只放 DIY副业 自己的开屏图 imageUrl 与点击链接 clickUrl，不请求 SDK；SDK：先开屏位、失败再全屏插屏位，两级都没出就直接进首页；关：不展示开屏、不请求 SDK。</div></div>
          </div>
          <div data-moli-mode-block="sdk" style="${mode === 'sdk' ? '' : 'display:none'}">
            <div class="panel-sub" style="margin-top:12px">SDK 开屏广告（ID 可在此修改）</div>
            <div class="grid4">
              <div class="field"><label>广告 SDK 供应商</label><select data-moli-k="splash.sdk.provider">${sels(MOLI_SDK_PROVIDERS, sdk.provider || 'guijing')}</select></div>
              <div class="field"><label>SDK App ID（可改）</label><input data-moli-k="splash.sdk.appId" class="mono" maxlength="120" value="${attr(sdk.appId || '')}"></div>
              <div class="field"><label>开屏位 ID（posId，首选，可改）</label><input data-moli-k="splash.sdk.posId" class="mono" maxlength="120" value="${attr(sdk.posId || '')}"></div>
              <div class="field"><label>全屏插屏位 ID（SDK 第二级，开屏位失败时用，可改）</label><input data-moli-k="splash.sdk.fullPosId" class="mono" maxlength="120" value="${attr(sdkFull)}" placeholder="6610418752764618"></div>
            </div>
            <div class="grid4" style="margin-top:10px">
              <div class="field"><label>测试模式</label><select data-moli-k="splash.sdk.testMode">${sels([['false', '关闭'], ['true', '开启']], sdk.testMode === true)}</select></div>
              <div class="field"><label>填充策略</label><div class="hint" style="padding-top:6px;line-height:1.45">SDK 形态内部两级：先请求开屏位，无填充 / 超时 / 加载失败自动改请求全屏插屏位；两级都没出就直接进首页，不拿开屏图补位。</div></div>
            </div>
          </div>
          <div data-moli-mode-block="direct" style="${mode === 'direct' ? '' : 'display:none'}">
            <div class="hint" style="margin-top:12px;line-height:1.45">直链开屏：不初始化、不请求灰鲸 SDK，直接使用 DIY副业 自己的开屏图（imageUrl）与点击链接（clickUrl）展示；开屏图 / 点击链接 / 时长在 DIY副业 控制台维护，本页只切换开屏形式与 SDK 参数。</div>
          </div>
          <div data-moli-mode-block="off" style="${mode === 'off' ? '' : 'display:none'}">
            <div class="hint" style="margin-top:12px;line-height:1.45">关：不展示任何开屏、不初始化 SDK，冷启动直接进入首页（不请求图片、也不请求广告）。</div>
          </div>
          <div class="grid4" style="margin-top:10px">
            <div class="field"><label>开屏冷却（秒，0–3600）</label><input data-moli-k="splash.cooldownSeconds" type="number" min="0" max="3600" class="mono" value="${attr(String(cooldownSec))}"></div>
            <div class="field"><label>说明</label><div class="hint" style="padding-top:6px;line-height:1.45">保存后同步到客户端配置；直链 / SDK / 关三种形态互不兜底。</div></div>
          </div>`;
      const newSplashControls = `
          <div class="panel-sub" style="margin-top:12px">开屏广告来源（后台切换，三选一互不兜底）</div>
          <div class="grid4">
            <div class="field"><label>开屏广告来源</label><select data-moli-k="splash.mode">${sels([['direct', '直链广告'], ['sdk', 'SDK 广告（灰鲸聚合）'], ['off', '关（不展示开屏）']], mode)}</select></div>
            <div class="field"><label>当前选择</label><div class="hint" style="padding-top:6px;line-height:1.45">直链：不请求 SDK，点击用系统浏览器打开；SDK：在下方直接改 App ID / 开屏位 / 全屏位 ID；关：不展示开屏、不请求 SDK。</div></div>
          </div>
          <div data-moli-mode-block="sdk" style="${mode === 'sdk' ? '' : 'display:none'}">
            <div class="panel-sub" style="margin-top:12px">SDK 开屏广告（ID 可在此修改）</div>
            <div class="grid4">
              <div class="field"><label>广告 SDK 供应商</label><select data-moli-k="splash.sdk.provider">${sels(MOLI_SDK_PROVIDERS, sdk.provider || 'guijing')}</select></div>
              <div class="field"><label>SDK App ID（可改）</label><input data-moli-k="splash.sdk.appId" class="mono" maxlength="120" value="${attr(sdk.appId || '')}" placeholder="252226"></div>
              <div class="field"><label>开屏位 ID（主 · posId，可改）</label><input data-moli-k="splash.sdk.posId" class="mono" maxlength="120" value="${attr(sdk.posId || '')}" placeholder="0711851643918473"></div>
              <div class="field"><label>全屏插屏位 ID（辅 · fullPosId，可改）</label><input data-moli-k="splash.sdk.fullPosId" class="mono" maxlength="120" value="${attr(sdkFull)}" placeholder="9788826470817818"></div>
            </div>
            <div class="grid4" style="margin-top:10px">
              <div class="field"><label>测试模式</label><select data-moli-k="splash.sdk.testMode">${sels([['false', '关闭'], ['true', '开启']], sdk.testMode === true)}</select></div>
              <div class="field"><label>填充策略</label><div class="hint" style="padding-top:6px;line-height:1.45">开屏为主、全屏为辅：先请求开屏位（主），无填充 / 超时 / 加载失败自动尝试全屏位（辅）；辅位也未填充则本次不展示开屏，不回落直链或内置素材。</div></div>
            </div>
          </div>
          <div data-moli-mode-block="direct" style="${mode === 'direct' ? '' : 'display:none'}">
            <div class="panel-sub" style="margin-top:12px">直链开屏</div>
            <div class="field"><label>直链地址（https://…；本机联调可用 http://localhost / 127.0.0.1）</label><input data-moli-k="splash.direct.url" class="mono" maxlength="400" value="${attr(direct.url || '')}" placeholder="https://example.com/landing"></div>
            <div class="hint" style="margin-top:8px;line-height:1.45">直链模式不初始化、不请求灰鲸 SDK：客户端显示「直链」开屏创意，点击按钮用系统浏览器打开该地址，5 秒后自动进入主页。地址留空或非法时直接不展示开屏（不兜底 SDK 或内置素材）。</div>
          </div>
          <div data-moli-mode-block="off" style="${mode === 'off' ? '' : 'display:none'}">
            <div class="hint" style="margin-top:12px;line-height:1.45">关：不展示任何开屏、不初始化 SDK；冷启动与回到前台直接进入页面。</div>
          </div>
          <div class="grid4" style="margin-top:10px">
            <div class="field"><label>开屏冷却（秒，0–3600）</label><input data-moli-k="splash.cooldownSeconds" type="number" min="0" max="3600" class="mono" value="${attr(String(cooldownSec))}"></div>
            <div class="field"><label>说明</label><div class="hint" style="padding-top:6px;line-height:1.45">保存后客户端下次启动生效；直链仅允许 https（本机调试 localhost）；直链 / SDK / 关互不兜底。</div></div>
          </div>`;
      const splashControls = isDiy ? diySplashControls : newSplashControls;
      const open = adFoldOpen('moli-' + key, key === 'balance');
      return `<details class="details ad-fold moli-fold" data-adfold="moli-${attr(key)}" data-moli="${attr(key)}"${open ? ' open' : ''}>
        <summary><span class="ad-fold-title">${esc(MOLI_APP_NAMES[key] || key)} <span class="badge">${esc(key)}</span></span><span class="ad-fold-meta">${foldMeta}</span></summary>
        <div class="details-body">
          <p class="ad-fold-hint">客户端启动且用户同意隐私说明后读取 <code>/api/moli-config?app=${esc(key)}</code>；配置版本 v${esc(String(a.version || 1))}，最近下发 ${esc(a.updatedAt || '—')}。</p>
          ${splashControls}
          <div class="panel-sub" style="margin-top:16px">作者信息（客户端「关于作者 / 联系作者」）</div>
          <div class="grid2">
            <div class="field"><label>作者名称</label><input data-moli-k="author.name" value="${attr(au.name || '')}"></div>
            <div class="field"><label>补充说明（可空）</label><input data-moli-k="author.desc" value="${attr(au.desc || '')}"></div>
          </div>
          ${key === 'diyfuye' ? `
          <div class="notice" style="margin-top:10px">相关链接沿用 DIY副业 控制台里已有的「相关链接」（现在是 ${links.length} 条：${esc(links.map((l) => l.label).join(' / ') || '无')}），这里不另建一份，避免两边数据打架。</div>` : `
          <div style="margin-top:10px"><div class="panel-sub">相关链接（展示文本仅用于显示；填了 URL 客户端点击可跳转，留空则只展示文本）</div>
            ${linkRows || '<div class="hint" style="margin-top:8px">暂无相关链接；客户端将不显示链接条目。</div>'}
            <button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="moli-addlink" data-app="${key}" style="margin-top:10px">+ 添加相关链接</button>
          </div>`}
          ${key === 'diyfuye' ? `
          <div class="panel-sub" style="margin-top:16px">合规信息（App 关于页 / 隐私政策 / 用户协议）</div>
          <div class="grid2">
            <div class="field"><label>开发者主体</label><input data-moli-k="legal.developer" value="${attr(lg.developer || '')}" placeholder="芥末"></div>
            <div class="field"><label>备案号（可空，留空则该行隐藏）</label><input data-moli-k="legal.icp" class="mono" value="${attr(lg.icp || '')}" placeholder="京ICP备00000000号-1X（仅示例）"></div>
          </div>
          <div class="grid2" style="margin-top:10px">
            <div class="field"><label>联系邮箱（可空，留空则该行隐藏）</label><input data-moli-k="legal.contact" class="mono" value="${attr(lg.contact || '')}" placeholder="hi@example.com（仅示例）"></div>
            <div class="field"><label>作者主页</label><input data-moli-k="author.url" class="mono" value="${attr(au.url || '')}" placeholder="https://jiemoai.work"></div>
          </div>
          <div class="grid2" style="margin-top:10px">
            <div class="field"><label>隐私政策地址</label><input data-moli-k="legal.privacy" class="mono" value="${attr(lg.privacy || '')}"></div>
            <div class="field"><label>用户协议地址</label><input data-moli-k="legal.terms" class="mono" value="${attr(lg.terms || '')}"></div>
          </div>
          <div class="panel-sub" style="margin-top:16px">底部两个页面（Tab 名称与地址）</div>
          <div class="grid2">
            <div class="field"><label>页面一 · Tab 名称</label><input data-moli-k="pages.0.title" value="${attr(pg0.title || '')}" placeholder="行情"></div>
            <div class="field"><label>页面一 · 地址</label><input data-moli-k="pages.0.url" class="mono" value="${attr(pg0.url || '')}"></div>
          </div>
          ${diyPageActions(0, pg0.url || '')}
          <div class="grid2" style="margin-top:10px">
            <div class="field"><label>页面二 · Tab 名称</label><input data-moli-k="pages.1.title" value="${attr(pg1.title || '')}" placeholder="副业"></div>
            <div class="field"><label>页面二 · 地址</label><input data-moli-k="pages.1.url" class="mono" value="${attr(pg1.url || '')}"></div>
          </div>
          ${diyPageActions(1, pg1.url || '')}
          <div class="notice" style="margin-top:10px">这两个页面就是 App 前两个 Tab 里显示的网页（页面一是「${esc(pg0.title || '行情')}」，页面二是「${esc(pg1.title || '副业')}」）。<b>预览</b>按手机尺寸看当前效果；<b>编辑页面内容</b>跳到 DIY副业 控制台改标题 / 副标题 / 卡片并「一键下发」；这里只改 Tab 名称与地址。保存由站点后台写入 <code>/diyfuye/config.json</code>，App 下次启动生效。</div>` : ''}
        </div>
      </details>`;
    }).join('');
    return `<div class="notice">三套应用各自独立配置：<code>DIY余额</code>（balance）、<code>DIY收益</code>（earn）、<code>DIY副业</code>（diyfuye）。余额 / 收益客户端读取 <code>/api/moli-config?app=…</code>；DIY副业的作者 / 合规 / 两页 / 开屏保存后由站点后台写入 <code>/diyfuye/config.json</code>，App 下次启动生效。保存后自动递增对应应用的版本号，未改配置的应用不受影响。下方各应用可单独展开 / 收起。三款 APK 默认优先内置 SDK；如 SDK 失效，可在对应应用“开屏广告来源/形式”中手动切到直链，不会自动回落；全站广告总开关关闭时三端开屏一并停用。</div>
      <div class="panel"><div class="panel-head"><div><h2>余额 / 收益 / 副业应用配置</h2><p>按应用折叠：DIY余额（balance）、DIY收益（earn）、DIY副业（diyfuye）；折叠状态会记忆在本机浏览器。</p></div>${foldBtns}</div>
        ${cards}
        <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-moli-apps">保存应用配置</button></div>
      </div>`;
  }
const AD_FOLD_KEY = 'diyai.admin.adFolds.v1';
  function adFoldRead() { try { const m = JSON.parse(localStorage.getItem(AD_FOLD_KEY) || '{}'); return (m && typeof m === 'object') ? m : {}; } catch (e) { return {}; } }
  function adFoldOpen(id, defOpen) { const m = adFoldRead(); return Object.prototype.hasOwnProperty.call(m, id) ? !!m[id] : !!defOpen; }
  function adFoldPersist() {
    try {
      const m = adFoldRead();
      document.querySelectorAll('details[data-adfold]').forEach((d) => { m[d.getAttribute('data-adfold')] = !!d.open; });
      localStorage.setItem(AD_FOLD_KEY, JSON.stringify(m));
    } catch (e) { /* ignore */ }
  }
  function adFoldShell(id, title, metaHtml, body, defOpen) {
    return `<details class="details ad-fold" data-adfold="${attr(id)}"${adFoldOpen(id, defOpen) ? ' open' : ''}><summary><span class="ad-fold-title">${esc(title)}</span><span class="ad-fold-meta">${metaHtml}</span></summary><div class="details-body">${body}</div></details>`;
  }
  function adSlotBadge(o) {
    o = o || {};
    const hasMat = !!(String(o.title || '').trim() || String(o.subtitle || '').trim() || String(o.image || '').trim());
    if (!hasMat) return '<span class="badge off">未配置</span>';
    if (!String(o.url || '').trim()) return '<span class="badge warn">缺跳转链接</span>';
    return '<span class="badge on">已配齐</span>';
  }
  function syncAdFoldStatus() {
    const val = (sel) => { const el = $(sel); return el ? String(el.value || '').trim() : ''; };
    const fill = val('[data-ur="fillMode"]') === 'self' ? 'self' : 'sdk';
    const en = val('[data-ur="enabled"]') !== 'false';
    const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
    const slot = (k) => ({ title: val('[data-mfill="' + k + '.title"]'), subtitle: val('[data-mfill="' + k + '.subtitle"]'), image: val('[data-mfill="' + k + '.image"]'), url: val('[data-mfill="' + k + '.url"]') });
    const b = slot('banner'), r = slot('reward');
    set('adFoldBadge-fill', esc('当前：' + (fill === 'self' ? '自己填充（直客）' : 'SDK（灰鲸聚合）') + ' · 总开关' + (en ? '开启' : '关闭')));
    set('adFoldBadge-sdk', esc('当前模式' + (fill === 'sdk' ? '已启用' : '未启用') + ' · App ID ' + (val('[data-ua="appId"]') ? '已填' : '未填')));
    set('adFoldBadge-direct', (fill === 'self' ? '<span class="badge on">当前启用</span>' : '<span class="badge warn">备用</span>') + ' Banner ' + adSlotBadge(b) + ' · 奖励 ' + adSlotBadge(r));
    set('adFoldBadge-rules', esc('满 ' + (val('[data-ur="watchSeconds"]') || '8') + ' 秒 → 赠 ' + (val('[data-ur="grantMinutes"]') || '60') + ' 分钟 · 连败 ' + (val('[data-ur="failGrantAfter"]') || '2') + ' 次(<' + (val('[data-ur="failGrantBelowMinutes"]') || '10') + '分)补 ' + (val('[data-ur="failGrantMinutes"]') || '60') + ' 分钟'));
    set('adFoldBadge-signin', esc((val('[data-ur="signinEnabled"]') !== 'false' ? '开启' : '关闭') + ' · 每日 +' + (val('[data-ur="signinRewardMinutes"]') || '30') + ' 分钟'));
    set('mfillBadge-banner', adSlotBadge(b));
    set('mfillBadge-reward', adSlotBadge(r));
  }

  function emptyImageAdSlot() {
    return { enabled: false, intervalSeconds: 8, buttonText: '查看详情', slides: [] };
  }
  function emptyImageAds() {
    return { slots: { ad3d: emptyImageAdSlot(), loader: emptyImageAdSlot(), screenrec: emptyImageAdSlot(), voice: emptyImageAdSlot() } };
  }
  function collectAdMaster() {
    const el = document.querySelector('[data-admaster="enabled"]');
    state.config.adMaster = state.config.adMaster || {};
    state.config.adMaster.enabled = !el || String(el.value) !== 'false';
  }
  function collectImageAds() {
    const I = state.config.imageAds = state.config.imageAds || {};
    I.slots = I.slots || {};
    ['ad3d', 'loader', 'screenrec', 'voice'].forEach((key) => {
      const s = I.slots[key] = (I.slots[key] && typeof I.slots[key] === 'object') ? I.slots[key] : emptyImageAdSlot();
      const val = (field) => { const el = document.querySelector('[data-iad-slot="' + key + '"][data-iad-field="' + field + '"]'); return el ? String(el.value || '').trim() : ''; };
      s.enabled = val('enabled') === 'true';
      s.intervalSeconds = numOr(val('intervalSeconds'), 8);
      s.buttonText = val('buttonText') || '查看详情';
      const slides = [];
      const count = document.querySelectorAll('[data-iad-slot="' + key + '"][data-iad-field="image"]').length;
      for (let i = 0; i < count; i++) {
        const gi = (field) => { const el = document.querySelector('[data-iad-slot="' + key + '"][data-iad-index="' + i + '"][data-iad-field="' + field + '"]'); return el ? String(el.value || '').trim() : ''; };
        const image = gi('image'); const url = gi('url');
        const prev = (Array.isArray(s.slides) && s.slides[i]) || {};
        const title = (prev && typeof prev.title === 'string') ? prev.title : '';
        if (!image && !url) { slides.push({ image: '', url: '', title, width: 0, height: 0, aspectRatio: '' }); continue; }
        const img = document.getElementById('iadPrev-' + key + '-' + i);
        let width = 0, height = 0, aspect = '';
        if (img && img.naturalWidth && img.naturalHeight && !/\/icon-192\.png$/.test(img.getAttribute('src') || '')) {
          width = img.naturalWidth; height = img.naturalHeight;
          let a = width, b = height; while (b) { const t = a % b; a = b; b = t; }
          aspect = (width / a) + ':' + (height / a);
        }
        slides.push({ image, url, title, width, height, aspectRatio: aspect });
      }
      s.slides = slides;
      if (key === 'screenrec') {
        const lbl = document.querySelector('[data-iad-label="screenrec"]');
        if (lbl) {
          state.config.screenrecAds = state.config.screenrecAds || {};
          state.config.screenrecAds.label = String(lbl.value || '').trim() || '赞助';
        }
      }
    });
  }
  function updateAdImageMeta(img) {
    if (!img || !img.getAttribute) return;
    const id = img.getAttribute('data-admeta'); if (!id) return;
    const el = document.getElementById(id); if (!el) return;
    const src = img.getAttribute('src') || '';
    if (!src || /\/icon-192\.png$/.test(src)) { el.textContent = '图片尺寸：未配置图片'; return; }
    if (!img.complete) { el.textContent = '图片尺寸：加载中…'; return; }
    if (!img.naturalWidth || !img.naturalHeight) { el.textContent = '图片尺寸：加载失败'; return; }
    const w = img.naturalWidth, h = img.naturalHeight; let a = w, b = h; while (b) { const t = a % b; a = b; b = t; }
    el.textContent = '图片尺寸：' + w + ' × ' + h + ' px · 宽高比 ' + (w / a) + ':' + (h / a);
  }
  function refreshAdImageMeta() {
    document.querySelectorAll('img[data-admeta]').forEach((img) => updateAdImageMeta(img));
  }
  function imageAdsPanelHtml() {
    const cfg = state.config || {};
    const masterOn = !cfg.adMaster || cfg.adMaster.enabled !== false;
    const IA = cfg.imageAds || {}; const slots = IA.slots || {};
    const defs = [
      ['ad3d', '3D生成器条幅', '3D 文件生成器四步流程条下面；容器默认约 1332×120，推荐图片 1360×120（约 11.3:1），最小约 1200×106；按比例缩放/居中、不裁切，右下角留约 160×48 给统一按钮'],
      ['loader', '模型装载器条幅', 'PC 模型装载器 / DIY-GO 同步端底部横条；独立单槽图片轮播（不沿用旧 mode one/two），建议 1600×128（约 12.5:1）、重要内容放中央安全区；新客户端优先 imageBanner，旧字段兼容'],
      ['screenrec', '录屏工作台（底部）广告位', '主窗口底部广告带（录制控制/结果栏下方），约 970×90（10.78:1），支持 2–6 张；建议 6 秒/张，不弹窗、不覆盖录制画面'],
      ['voice', '麦克风美声（桌面端）广告位', 'WinForms 软件底部广告带；单槽 708×64（约 11.1:1），建议上传 2x 图 1400×128（约 10.9:1）；按自身界面调整，不弹窗']
    ];
    const slotHtml = defs.map(([key, label, hint]) => {
      const s = slots[key] || emptyImageAdSlot();
      const n = Math.max(3, Math.min(10, Array.isArray(s.slides) ? s.slides.length : 0));
      const rows = [];
      for (let i = 0; i < n; i++) {
        const sl = (Array.isArray(s.slides) && s.slides[i]) || {};
        const img = sl.image || ''; const url = sl.url || '';
        rows.push(`<div class="grid2" style="margin-top:10px">
          <div class="field"><label>图片 ${i + 1}（/files/images/…、/diyai-assets/… 或 https）</label>
            <input data-iad-slot="${attr(key)}" data-iad-index="${i}" data-iad-field="image" class="mono" value="${attr(img)}" placeholder="/files/images/... 或 https://...">
            <div class="upload-row"><label class="adm-btn adm-btn-ghost adm-btn-xs file-btn">上传图片<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-upload-iad="${attr(key)}|${i}"></label><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="iad-clear" data-slot="${attr(key)}" data-index="${i}">清空图片</button></div>
            <div class="hint">上传/修改地址后，预览下方显示实际像素尺寸和宽高比</div>
          </div>
          <div class="field"><label>点击链接 ${i + 1}（仅 http/https）</label>
            <input data-iad-slot="${attr(key)}" data-iad-index="${i}" data-iad-field="url" class="mono" value="${attr(url)}" placeholder="https://...">
            <div class="field" style="margin-top:8px"><label>预览</label><div class="img-preview" style="max-width:220px"><img id="iadPrev-${attr(key)}-${i}" data-admeta="iadDims-${attr(key)}-${i}" src="${attr(img || '/icon-192.png')}" alt=""></div><div class="hint mono" id="iadDims-${attr(key)}-${i}">图片尺寸：—</div></div>
          </div>
        </div>`);
      }
      const meta = esc((s.enabled === true ? '启用' : '关闭') + ' · ' + (Array.isArray(s.slides) ? s.slides.filter((x) => x && (x.image || x.url)).length : 0) + ' 张图 · ' + String(s.intervalSeconds || 8) + 's');
      const screenrecLabelField = key === 'screenrec'
        ? `<div class="field" style="margin-top:0;max-width:360px"><label>底部标识（广告/赞助，最多 8 字）</label><input maxlength="8" data-iad-label="screenrec" value="${attr((cfg.screenrecAds && cfg.screenrecAds.label) || '赞助')}"><div class="hint">此标识同时同步到旧端 top-level label 和 imageBanner.label。</div></div>`
        : '';
      const body = `${screenrecLabelField}<div class="grid3">
        <div class="field"><label>启用该图片轮播位</label><select data-iad-slot="${attr(key)}" data-iad-field="enabled"><option value="true"${s.enabled === true ? ' selected' : ''}>开启</option><option value="false"${s.enabled === true ? '' : ' selected'}>关闭</option></select></div>
        <div class="field"><label>轮播间隔（秒，3-60）</label><input type="number" min="3" max="60" data-iad-slot="${attr(key)}" data-iad-field="intervalSeconds" value="${attr(String(s.intervalSeconds || 8))}"></div>
        <div class="field"><label>统一按钮文案（≤12 字，默认「查看详情」）</label><input maxlength="12" data-iad-slot="${attr(key)}" data-iad-field="buttonText" value="${attr(s.buttonText || '查看详情')}"></div>
      </div>
      <div class="notice" style="margin-top:10px">${esc(hint)}。每张图片必须配一个 http/https 点击链接；同组图片请保持相同宽高比，客户端按自身软件界面调整展示尺寸、不弹窗、不遮挡主功能；按钮统一为站点同款胶囊样式，叠加在图片右下角、不增加容器高度。</div>
      ${rows.join('')}${n < 6 ? `<div class="upload-row" style="margin-top:10px"><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="iad-add" data-slot="${attr(key)}">添加图片（最多 6 张）</button></div>` : ''}`;
      return adFoldShell('iad-' + key, label, meta, body, key === 'ad3d');
    }).join('');
    return `<div class="panel">
      <div class="panel-head"><div><h2>统一图片广告</h2><p>网站后台统一控制图片/多图轮播广告；每张图可各自设置点击链接，统一按钮文案；各软件按自己的界面调整展示尺寸，避免弹窗/遮挡。</p><div class="panel-sub">IMAGE ADS</div></div><div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="ads-fold-all">展开全部</button><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="ads-fold-none">折叠全部</button></div></div>
      <div class="grid3">
        <div class="field"><label>全站广告总开关（关闭后所有广告位停止下发）</label><select data-admaster="enabled"><option value="true"${masterOn ? ' selected' : ''}>开启</option><option value="false"${masterOn ? '' : ' selected'}>关闭</option></select></div>
        <div class="field" style="grid-column:span 2"><label>总开关说明</label><div class="hint" style="padding-top:6px;line-height:1.45">关闭后 <code>/api/3d-ad</code>、<code>/api/loader-ad</code>、<code>/api/screenrec-ad</code>、<code>/api/mobile-ads</code> 等接口都返回停用，各广告位配置保留；重新开启后按各广告位自己的开关恢复。</div></div>
      </div>
      <div class="notice" style="margin-top:10px">3D 生成器条幅支持图片/多图轮播；每张图片配一个跳转链接，点击图片或按钮用系统浏览器打开。各软件的广告条幅高度/宽度由对应软件按自身界面自行调整，后台不强制统一尺寸；避免弹窗、全屏、自动跳转或遮挡操作。后台会显示图片实际像素尺寸和宽高比，方便按目标比例准备素材。</div>
      ${slotHtml}
      <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-image-ads">保存统一图片广告与总开关</button><button class="adm-btn adm-btn-ghost" type="button" data-act="reset-image-ads">清空图片广告</button></div>
    </div>`;
  }

  function syncSplashPanelHtml() {
    const S = state.config.syncSplashAd || {};
    const img = S.image || '';
    return `<div class="panel">
      <div class="panel-head"><div><h2>DIY-GO 同步端开屏广告</h2><p>同步端专用独立开屏位（独立于模型装载器 imageBanner，互不影响）；接口 <code>GET /api/sync-splash-ad</code>。同步端启动时全屏展示，始终提供醒目红色关闭按钮；关闭仅本次运行生效，不写持久配置，下次启动恢复展示。</p><div class="panel-sub">SYNC SPLASH AD</div></div><span class="badge ${S.enabled ? 'on' : 'off'}">${S.enabled ? '已启用' : '已关闭'}</span></div>
      <div class="grid3">
        <div class="field"><label>启用同步端开屏</label><select data-ssa="enabled"><option value="true"${S.enabled === true ? ' selected' : ''}>开启</option><option value="false"${S.enabled === true ? '' : ' selected'}>关闭</option></select></div>
        <div class="field"><label>自动关闭倒计时（秒，1-15）</label><input type="number" min="1" max="15" data-ssa="durationSeconds" value="${attr(String(S.durationSeconds || 5))}"><div class="hint">倒计时结束自动进入主界面；倒计时期间红色关闭按钮始终可见，点击立即关闭。</div></div>
        <div class="field"><label>按钮文案（≤12 字，默认「查看详情」）</label><input maxlength="12" data-ssa="buttonText" value="${attr(S.buttonText || '查看详情')}"></div>
      </div>
      <div class="grid2" style="margin-top:10px">
        <div class="field"><label>开屏图片（/files/images/ads/… 或 https）</label>
          <input data-ssa="image" class="mono" value="${attr(img)}" placeholder="/files/images/ads/sync-splash.png 或 https://...">
          <div class="upload-row"><label class="adm-btn adm-btn-ghost adm-btn-xs file-btn">上传开屏图<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-upload-ssa="1"></label><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="ssa-clear">清空图片</button></div>
          <div class="hint">建议 16:9（1920×1080）横版，适配桌面居中卡片；其他比例由同步端等比自适应、不拉伸；右上角留约 64×64 空白给红色关闭按钮；上传/修改地址后自动显示实际像素尺寸和宽高比</div>
          <div class="field" style="margin-top:8px"><label>预览</label><div class="img-preview" style="max-width:220px"><img id="ssaPrev" data-admeta="ssaDims" src="${attr(img || '/icon-192.png')}" alt=""></div><div class="hint mono" id="ssaDims">图片尺寸：—</div></div>
        </div>
        <div class="field"><label>点击链接（仅 http/https，可留空）</label><input data-ssa="url" class="mono" value="${attr(S.url || '')}" placeholder="https://...">
          <div class="field" style="margin-top:8px"><label>标题/说明（≤60 字，可留空）</label><input maxlength="60" data-ssa="title" value="${attr(S.title || '')}"></div>
          <div class="notice" style="margin-top:10px">接口返回字段：<code>enabled</code>、<code>mode</code>(image)、<code>image</code>、<code>url</code>、<code>title</code>、<code>buttonText</code>、<code>durationSeconds</code>、<code>closeButton</code>(恒 true)、<code>version</code>、<code>updatedAt</code>。全站广告总开关关闭时接口同样返回 <code>enabled=false</code>；<code>/api/loader-ad</code> 保持原样不受影响。</div>
        </div>
      </div>
      <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-sync-splash-ad">保存同步端开屏广告</button><button class="adm-btn adm-btn-ghost" type="button" data-act="reset-sync-splash-ad">清空并关闭</button></div>
    </div>`;
  }

  function viewAds() {
    const m = state.config.mobileAds || {}; const L = state.config.loaderAds || {};
    const R = state.config.screenrecAds || {};
    const rw = m.reward || {}, feed = m.feed || {}, sg = m.signin || {};
    const pb = m.postback || {};
    const pbRequireSig = pb.requireSig !== false;
    const pbSecret = pb.secret || '';
    const pbTpl = pbBuildTemplates(pbAdminOrigin());
    const df = m.directFill || {}; const dfBanner = df.banner || {}, dfReward = df.reward || {};
    const fillMode = m.fillMode === 'self' ? 'self' : 'sdk';
    const appId = m.appId || rw.appId || feed.appId || '';
    const unitId = rw.adUnitId || m.rewardId || '';
    const backupId = rw.backupAdUnitId || m.rewardBackupId || '';
    const feedId = feed.adUnitId || m.feedAdUnitId || m.bannerId || '';
    const watchSec = rw.watchSeconds != null ? rw.watchSeconds : 8;
    const grantMin = rw.grantMinutes != null ? rw.grantMinutes : 60;
    const failAfter = rw.failGrantAfter != null ? rw.failGrantAfter : 2;
    const failBelowMin = rw.failGrantBelowMinutes != null ? rw.failGrantBelowMinutes : 10;
    const failGrantMin = rw.failGrantMinutes != null ? rw.failGrantMinutes : 60;
    const signinMin = sg.rewardMinutes != null ? sg.rewardMinutes : 30;
    const sdk = L.sdk || {}; const sdkB = L.sdkB || {};
    const slots = Array.isArray(L.slots) ? L.slots : [];
    const sel = (cur, opts) => opts.map(([v, l]) => `<option value="${v}" ${String(cur) === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
    const foldBtns = '<div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="ads-fold-all">展开全部</button><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="ads-fold-none">折叠全部</button></div>';
    const mfillBlock = (slot, label, hint, obj) => {
      const openSub = adFoldOpen('ads-direct-' + slot, slot === 'banner');
      return `<details class="details ad-fold ad-subfold" data-adfold="ads-direct-${attr(slot)}"${openSub ? ' open' : ''}>
        <summary><span class="ad-fold-title">${esc(label)}</span><span class="ad-fold-meta" id="mfillBadge-${attr(slot)}">${adSlotBadge(obj)}</span></summary>
        <div class="details-body">
          <p class="ad-fold-hint">${esc(hint)}</p>
          <div class="grid2" style="margin-top:10px"><div class="field"><label>${esc(label)}标题（≤40 字）</label><input data-mfill="${slot}.title" value="${attr(obj.title || '')}" placeholder="例如：新品限时体验"></div><div class="field"><label>${esc(label)}副标题（≤80 字）</label><input data-mfill="${slot}.subtitle" value="${attr(obj.subtitle || '')}" placeholder="一句话卖点或落地页说明（可空）"></div></div>
          <div class="grid2" style="margin-top:10px"><div class="field"><label>${esc(label)}按钮文案（≤12 字，默认“查看详情”）</label><input data-mfill="${slot}.buttonText" value="${attr(obj.buttonText || '')}" placeholder="查看详情"></div><div class="field"><label>${esc(label)}跳转链接（直链，仅 http/https）</label><input data-mfill="${slot}.url" class="mono" value="${attr(obj.url || '')}" placeholder="https://...（留空则只展示不跳转）"></div></div>
          <div class="grid2" style="margin-top:10px"><div class="field"><label>${esc(label)}素材图地址（https 或 /files/images/…）</label><input data-mfill="${slot}.image" class="mono" value="${attr(obj.image || '')}" placeholder="https://... 或 /files/images/..."><div class="upload-row"><label class="adm-btn adm-btn-ghost adm-btn-xs file-btn">上传${esc(label)}图<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-upload-mfill="${slot}"></label><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="mfill-clear" data-slot="${slot}">清空图片</button></div></div><div class="field"><label>预览</label><div class="img-preview" style="max-width:280px"><img id="mfillPrev-${slot}" data-admeta="mfillDims-${slot}" src="${attr(obj.image || '/icon-192.png')}" alt=""></div><div class="hint mono" id="mfillDims-${slot}">图片尺寸：—</div></div></div>
          <div class="notice" style="margin-top:10px">投放必填：至少填写<b>标题、副标题或素材图</b>之一，手机端才会展示此广告；<b>跳转链接（直链）</b>决定点击后去哪，留空则只展示不跳转、不计点击。按钮文案留空默认「查看详情」；素材图和链接仅允许 https 或站内 /files/images/…。</div>
        </div>
      </details>`;
    };
    const basicMeta = esc('当前：' + (fillMode === 'self' ? '自己填充（直客）' : 'SDK（灰鲸聚合）') + ' · 总开关' + (m.enabled !== false ? '开启' : '关闭'));
    const sdkMeta = esc('当前模式' + (fillMode === 'sdk' ? '已启用' : '未启用') + ' · App ID ' + (appId ? '已填' : '未填'));
    const rulesMeta = esc('满 ' + watchSec + ' 秒 → 赠 ' + grantMin + ' 分钟 · 连败 ' + failAfter + ' 次(<' + failBelowMin + '分)补 ' + failGrantMin + ' 分钟');
    const signinMeta = esc((sg.enabled !== false ? '开启' : '关闭') + ' · 每日 +' + signinMin + ' 分钟');
    const directMeta = (fillMode === 'self' ? '<span class="badge on">当前启用</span>' : '<span class="badge warn">备用</span>') + ' Banner ' + adSlotBadge(dfBanner) + ' · 奖励 ' + adSlotBadge(dfReward);
    const pbMeta = esc('强制校验：' + (pbRequireSig ? '开启' : '关闭') + ' · 密钥' + (pbSecret ? '已配置' : '未配置'));

    const basicBody = `<div class="grid4">
        <div class="field"><label>总开关（关=全部关闭）</label><select data-ur="enabled">${sel(m.enabled !== false ? 'true' : 'false', [['true', '开启'], ['false', '关闭']])}</select></div>
        <div class="field"><label>填充方式</label><select data-ur="fillMode">${sel(fillMode, [['sdk', 'SDK（灰鲸聚合）'], ['self', '自己填充（直客）']])}</select></div>
        <div class="field"><label>Banner 开关</label><select data-ur="feedEnabled">${sel(feed.enabled ? 'true' : 'false', [['true', '开启'], ['false', '关闭']])}</select></div>
        <div class="field"><label>奖励插屏开关</label><select data-ur="rewardEnabled">${sel(rw.enabled ? 'true' : 'false', [['true', '开启'], ['false', '关闭']])}</select></div>
      </div>
      <div class="grid4" style="margin-top:10px"><div class="field"><label>当前版本 / 最后下发</label><input value="${attr('v' + String(m.version || 1) + ' · ' + (m.updatedAt ? String(m.updatedAt).replace('T', ' ').slice(0, 19) : '尚未下发'))}" readonly class="mono"></div></div>
      <div class="notice" style="margin-top:10px">总开关关闭 = 手机端全部广告关闭；填充方式二选一（SDK 或直客）。保存后写回 <code>mobileAds</code>，并同步信令策略里的 adRewardMinutes / dailyFreeMinutes。</div>`;

    const sdkBody = `<div class="notice">仅在填充方式为「SDK（灰鲸聚合）」时使用；切到「自己填充（直客）」后手机端不会初始化灰鲸 SDK。</div>
      <div class="grid4"><div class="field"><label>App ID（纯数字 3-12 位，SDK 用）</label><input data-ua="appId" class="mono" value="${attr(appId)}"></div><div class="field"><label>Banner 位（SDK 用）</label><input data-ua="bannerId" class="mono" value="${attr(feedId)}"></div><div class="field"><label>插屏首选位（SDK 用）</label><input data-ua="interstitialId" class="mono" value="${attr(unitId)}"></div><div class="field"><label>插屏备用位（SDK 用）</label><input data-ua="interstitialBackupId" class="mono" value="${attr(backupId)}"></div></div>
      <div class="grid4" style="margin-top:10px"><div class="field"><label>Banner 刷新（秒）</label><input data-ur="refreshSeconds" type="number" value="${attr(String(feed.refreshSeconds != null ? feed.refreshSeconds : 60))}"></div></div>`;

    const rulesBody = `<div class="grid4">
        <div class="field"><label>满 N 秒（3-60，两种填充共用）</label><input data-ur="watchSeconds" type="number" value="${attr(String(watchSec))}"></div>
        <div class="field"><label>赠 N 分钟（两种填充共用）</label><input data-ur="grantMinutes" type="number" value="${attr(String(grantMin))}"></div>
        <div class="field"><label>成功冷却（秒）</label><input data-ur="successCooldownSeconds" type="number" value="${attr(String(rw.successCooldownSeconds != null ? rw.successCooldownSeconds : 60))}"></div>
        <div class="field"><label>失败冷却（秒）</label><input data-ur="failCooldownSeconds" type="number" value="${attr(String(rw.failCooldownSeconds != null ? rw.failCooldownSeconds : 5))}"></div>
      </div>
      <div class="grid3" style="margin-top:10px">
        <div class="field"><label>连续失败达 N 次触发补偿（0 = 关闭）</label><input data-ur="failGrantAfter" type="number" min="0" max="10" value="${attr(String(failAfter))}"></div>
        <div class="field"><label>当前剩余时间小于 M 分钟才补偿</label><input data-ur="failGrantBelowMinutes" type="number" min="0" max="1440" value="${attr(String(failBelowMin))}"></div>
        <div class="field"><label>补偿赠送 G 分钟（默认 60 = 1 小时）</label><input data-ur="failGrantMinutes" type="number" min="0" max="1440" value="${attr(String(failGrantMin))}"></div>
      </div>
      <div class="notice" style="margin-top:10px">「满 N 秒 / 赠 N 分钟 / 冷却」同时适用于直客全屏奖励广告；服务端会按满 N 秒复核观看时长，不足不计发奖。<br>失败补偿：广告播放失败后先进入「失败冷却（默认 5 秒）」才能再试；连续播放失败达到 N 次（默认 2 次），且当前免费时长剩余小于 M 分钟（默认 10 分钟）时，自动补赠 G 分钟（默认 60 分钟）。用户提前关闭广告只进冷却，不计入失败次数。三项任一填 0 即关闭对应条件。</div>`;

    const signinBody = `<div class="grid2">
        <div class="field"><label>签到开关</label><select data-ur="signinEnabled">${sel(sg.enabled !== false ? 'true' : 'false', [['true', '开启'], ['false', '关闭']])}</select></div>
        <div class="field"><label>签到赠送（分钟）</label><input data-ur="signinRewardMinutes" type="number" value="${attr(String(signinMin))}"></div>
      </div>
      <div class="notice" style="margin-top:10px">每日签到赠送的试用时长会真实写入试用时长，并在手机端设置页显示到账提示与当前剩余时间。</div>`;

    const pbBody = `<div class="notice" style="margin-top:10px">广告主服务端回调 <code>/api/mobile-ad-postback</code> 时按 HMAC-SHA256 签名复核；密钥仅保存在后台配置，不会下发到公开接口（<code>/api/mobile-ads</code>、<code>/api/config</code> 匿名访问只返回 requireSig，不含 secret）。</div>
        <div class="grid3" style="margin-top:10px"><div class="field"><label>强制校验签名（关闭后兼容旧对端）</label><select data-ur="pbRequireSig">${sel(pbRequireSig ? 'true' : 'false', [['true', '开启（推荐）'], ['false', '关闭（兼容模式）']])}</select></div><div class="field"><label>签名密钥（32-128 位 hex）</label><input data-ur="pbSecret" class="mono" autocomplete="off" spellcheck="false" value="${attr(pbSecret)}" placeholder="留空沿用旧密钥 / 保存时自动生成 48 位 hex"></div><div class="field"><label>重新生成密钥（需点下方「保存手机端广告」生效）</label><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="pb-regen-secret" style="margin-top:26px">生成 48 位 hex 密钥</button></div></div>
        <div class="notice" id="pbStateLine" style="margin-top:10px">当前保存状态：${pbSecret ? ('密钥已配置（' + esc(String(pbSecret).length) + ' 位 hex）') : '未配置密钥（回传按旧版兼容，全部记为未签名）'} · ${pbRequireSig ? '强制校验签名：开启' : '强制校验签名：关闭（兼容模式）'}。修改后点「保存手机端广告」，页面会回读服务器保存结果（含自动生成的密钥）。</div>
        <div class="notice" style="margin-top:10px"><b>签名规则</b>：<code>canonical = click_id|event|value(两位小数)|ts</code>，<code>sig = HMAC-SHA256(secret, canonical)</code> 小写 hex；<code>ts</code> 为 Unix 秒，±600 秒内有效；event 仅允许 <code>reward</code> / <code>banner</code>（缺省 reward）；<code>value</code> 固定两位小数（例如 0.01、12.50）；ts/sig 可放 query 或 POST body，也可放请求头 <code>X-Ad-Ts</code> / <code>X-Ad-Sig</code>（头优先）。</div>
        <div class="notice" style="margin-top:10px"><b>签名模板（广告主按此接入）</b><br>
          GET（query 携带 ts/sig）：<br><code id="pbTplGet">${esc(pbTpl.get)}</code> <button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="pb-copy" data-pb-copy="tpl-get">复制 GET 模板</button><br>
          POST body（JSON）：<br><code id="pbTplPost">${esc(pbTpl.post)}</code> <button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="pb-copy" data-pb-copy="tpl-post">复制 POST 模板</button><br>
          请求头方式（URL 不带 ts/sig，头优先）：<br><code id="pbTplHdr" style="white-space:pre-wrap">${esc(pbTpl.headers)}</code> <button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="pb-copy" data-pb-copy="tpl-hdr">复制请求头模板</button></div>
        <div class="notice" style="margin-top:10px"><b>生成签名示例</b>（使用上面输入的密钥在浏览器本地计算，不会上传服务器；ts 默认当前时间，±600 秒内有效）
          <div class="grid4" style="margin-top:8px"><div class="field"><label>click_id</label><input id="pbExClick" class="mono" value="demo-click-id-001"></div><div class="field"><label>event</label><select id="pbExEvent">${sel('reward', [['reward', 'reward（奖励发奖）'], ['banner', 'banner（Banner）']])}</select></div><div class="field"><label>value（两位小数）</label><input id="pbExValue" class="mono" value="0.01"></div><div class="field"><label>ts（Unix 秒）</label><input id="pbExTs" class="mono" value="${Math.floor(Date.now() / 1000)}"></div></div>
          <div class="item-actions" style="margin-top:8px"><button class="adm-btn adm-btn-primary adm-btn-sm" type="button" data-act="pb-make-example">生成签名示例</button><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="pb-copy" data-pb-copy="ex">复制 GET 示例</button></div>
          <pre id="pbExOut" class="mono" style="white-space:pre-wrap;word-break:break-all;margin:8px 0 0;font-size:12px">点「生成签名示例」后在此显示 canonical、GET URL、POST body、请求头与 curl。</pre></div>`;

    const directBody = `<div id="mfillFields">
        <div class="notice" style="margin-top:10px">当前为 <b>自己填充（直客）</b>：手机端不初始化、不请求灰鲸广告 SDK，直接用下面的直客素材填充。对应广告位的开关（Banner / 奖励插屏）仍生效；素材缺失的广告位会自动隐藏。直链（跳转链接）不是单独生效的广告：还需按广告位配套填写标题 / 副标题 / 按钮文案 / 素材图，至少填标题、副标题或素材图之一才会展示。</div>
        ${mfillBlock('banner', '直客 Banner', '只在手机端浏览器页底部展示，不占聊天页高度；建议横版 2:1～3:1 小图。', dfBanner)}
        ${mfillBlock('reward', '直客奖励插屏', '点击设置页「看广告 +N 分钟」后全屏展示；满 N 秒后关闭才发放时长。', dfReward)}
        <div class="notice" style="margin-top:10px">直客跳转链接会自动追加 <code>diyai_click_id=&lt;点击ID&gt;</code>；同一 click_id 只记一次转化。对端回传的签名模板与签名示例见上方「对端回传安全（postback）」区块（两种填充方式通用）。</div>
      </div>`;

    return `${imageAdsPanelHtml()}${syncSplashPanelHtml()}<div class="notice">手机端广告支持两种填充方式：<b>SDK（灰鲸聚合）</b> 与 <b>自己填充（直客）</b>；总开关关闭 = 手机端全部广告关闭。填充方式与直客素材均由后台一处配置，保存后写回 <code>mobileAds</code>。手机端广告保存后会同步信令策略里的 adRewardMinutes / dailyFreeMinutes。下方各分类可单独点开 / 收起。</div>
      <div class="panel"><div class="panel-head"><div><h2>手机端广告</h2><p>按分类折叠：基础开关、SDK 配置、奖励规则、签到、对端回传、直客填充（直链素材）。</p></div>${foldBtns}</div>
        ${adFoldShell('ads-basic', '① 基础开关与填充方式', `<span id="adFoldBadge-fill">${basicMeta}</span>`, basicBody, true)}
        ${adFoldShell('ads-sdk', '② SDK 配置（灰鲸聚合）', `<span id="adFoldBadge-sdk">${sdkMeta}</span>`, sdkBody, fillMode === 'sdk')}
        ${adFoldShell('ads-rules', '③ 奖励规则与冷却', `<span id="adFoldBadge-rules">${rulesMeta}</span>`, rulesBody, false)}
        ${adFoldShell('ads-signin', '④ 签到赠送', `<span id="adFoldBadge-signin">${signinMeta}</span>`, signinBody, false)}
        ${adFoldShell('ads-postback', '⑤ 对端回传安全（postback）', `<span id="adFoldBadge-postback">${pbMeta}</span>`, pbBody, false)}
        ${adFoldShell('ads-direct', '⑥ 直客填充（直链素材）', `<span id="adFoldBadge-direct">${directMeta}</span>`, directBody, fillMode === 'self')}
        <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-mobile-ads">保存手机端广告</button><button class="adm-btn adm-btn-ghost" type="button" data-act="reset-mobile-ads">恢复默认策略</button></div>
      </div>
      <div class="panel"><div class="panel-head"><div><h2>直客广告数据</h2><p>直客 Banner / 全屏奖励的展示、点击、跳转返回、发奖与对端回传；按 UTC+8 日切，仅统计自己填充（直客）事件。发奖数已按服务端 <code>reward.watchSeconds</code> 复核 <code>watchMs</code>，不足阈值不计发奖；回传列表标注是否已签名（verified）。</p><div class="panel-sub">DIRECT AD STATS</div></div><div class="item-actions"><select data-adstat-days>${sel(String(state.adStatsDays || 7), [['1', '今日'], ['7', '近 7 天'], ['30', '近 30 天']])}</select><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="ad-stats-refresh">刷新</button></div></div>
        <details class="details ad-fold" data-adfold="ads-stats"${adFoldOpen('ads-stats', true) ? ' open' : ''}><summary><span class="ad-fold-title">统计数据明细</span><span class="ad-fold-meta">按 UTC+8 日切 · 仅直客事件</span></summary><div class="details-body"><div id="adStatsBox"><div class="empty">正在读取直客广告数据…</div></div></div></details></div>
      <div class="panel"><div class="panel-head"><div><h2>录屏工作台旧版文字广告（兼容）</h2><p>只下发给 Windows 录屏工作台主窗口底部（录制控制与结果栏下方）；用户主动打开主窗口时显示，不弹窗、不接管焦点。</p></div><span class="badge ${R.enabled ? 'on' : 'off'}">${R.enabled ? '已启用' : '未启用'}</span></div>
        <div class="grid2">
          <div class="field"><label>总开关</label><select data-reca="enabled">${sel(R.enabled ? 'true' : 'false', [['false', '关（不展示）'], ['true', '开（展示）']])}</select></div>
          <div class="field"><label>广告文案（最多 80 字）</label><input data-reca="text" value="${attr(R.text || '')}" maxlength="80" placeholder="例如：DIY-AI · 模型、素材与工具箱持续更新"></div>
        </div>
        <div class="field" style="margin-top:10px"><label>跳转链接（仅 http/https）</label><input data-reca="url" class="mono" value="${attr(R.url || '')}" placeholder="https://..."></div>
        <div class="notice" style="margin-top:10px">此区域是旧版文字广告兼容区，主要给旧客户端使用；新客户端优先读取上方统一图片广告的 imageBanner，图片和底部标识请在上方控制。本区不接收 HTML/脚本/第三方 SDK；旧客户端仍在关闭、文案为空或链接无效时隐藏。</div>
        <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-screenrec-ads">保存录屏广告</button><button class="adm-btn adm-btn-ghost" type="button" data-act="reset-screenrec-ads">清空并关闭</button></div>
      </div>
      <div class="panel"><div class="panel-head"><div><h2>PC 装载器旧版文字/SDK 广告（兼容）</h2><p>按分类折叠：基础模式、槽位一 / 二（文案与直链）、装载器 SDK 与槽位二独立 SDK。</p></div>${foldBtns}</div>
        ${adFoldShell('loader-basic', '① 装载器基础与槽位模式', esc((L.enabled ? '开启' : '关闭') + ' · ' + (L.mode === 'two' ? '双槽并列' : '单槽独占') + ' · v' + String(L.version || 1)), `<div class="grid3"><div class="field"><label>装载器广告总开关</label><select data-loadr="enabled">${sel(L.enabled ? 'true' : 'false', [['true', '开启'], ['false', '关闭']])}</select></div><div class="field"><label>槽位模式</label><select data-loadr="mode">${sel(L.mode === 'two' ? 'two' : 'one', [['one', '单槽独占'], ['two', '双槽并列']])}</select></div><div class="field"><label>策略版本</label><input value="${attr('v' + String(L.version || 1))}" readonly class="mono"></div></div>`, true)}
        ${adFoldShell('loader-slot-a', '② 槽位一（文案与直链）', esc((slots[0] && slots[0].text) ? '已配置文案' : '未配置'), `<div class="grid2"><div class="field"><label>槽位一文案</label><input data-loadr="textA" value="${attr(slots[0] && slots[0].text || '')}"></div><div class="field"><label>槽位一跳转（直链）</label><input data-loadr="urlA" class="mono" value="${attr(slots[0] && slots[0].url || '')}" placeholder="https://..."></div></div><div class="field" style="margin-top:10px"><label>槽位一 H5 广告位地址（可空）</label><input data-loadr="webA" class="mono" value="${attr(slots[0] && slots[0].webUrl || '')}"></div>`, true)}
        ${adFoldShell('loader-slot-b', '③ 槽位二（文案与直链）', esc((slots[1] && slots[1].text) ? '已配置文案' : '未配置'), `<div class="grid2"><div class="field"><label>槽位二文案</label><input data-loadr="textB" value="${attr(slots[1] && slots[1].text || '')}"></div><div class="field"><label>槽位二跳转（直链）</label><input data-loadr="urlB" class="mono" value="${attr(slots[1] && slots[1].url || '')}" placeholder="https://..."></div></div><div class="field" style="margin-top:10px"><label>槽位二 H5 广告位地址（可空）</label><input data-loadr="webB" class="mono" value="${attr(slots[1] && slots[1].webUrl || '')}"></div>`, false)}
        ${adFoldShell('loader-sdk', '④ 装载器广告流 SDK', esc((sdk.enabled ? '启用' : '不启用') + ' · ' + String(sdk.sdk || 'dsh')), `<div class="notice">SDK 启用且填了位 ID 时优先用 SDK 拉取；否则走上面的文案槽位。</div><div class="grid3"><div class="field"><label>启用 SDK</label><select data-lsdk="enabled">${sel(sdk.enabled ? 'true' : 'false', [['false', '不启用'], ['true', '启用']])}</select></div><div class="field"><label>供应商</label><select data-lsdk="sdk">${sel(sdk.sdk || 'dsh', [['dsh', 'DSH Ads'], ['admob', 'Google AdMob'], ['pangle', '穿山甲 Pangle'], ['custom', '自定义 SDK']])}</select></div><div class="field"><label>SDK 版本</label><input data-lsdk="sdkVersion" class="mono" value="${attr(sdk.sdkVersion || '')}"></div></div><div class="grid3" style="margin-top:10px"><div class="field"><label>应用 ID</label><input data-lsdk="appId" class="mono" value="${attr(sdk.appId || '')}"></div><div class="field"><label>初始化类名</label><input data-lsdk="initClass" class="mono" value="${attr(sdk.initClass || '')}"></div><div class="field"><label>SDK 包 / 文档地址</label><input data-lsdk="sdkUrl" class="mono" value="${attr(sdk.sdkUrl || '')}"></div></div><div class="grid3" style="margin-top:10px"><div class="field"><label>槽位一广告位 ID</label><input data-lsdk="adUnitIdA" class="mono" value="${attr(sdk.adUnitIdA || sdk.adUnitId || '')}"></div><div class="field"><label>槽位二广告位 ID</label><input data-lsdk="adUnitIdB" class="mono" value="${attr(sdk.adUnitIdB || '')}"></div><div class="field"><label>测试模式</label><select data-lsdk="testMode">${sel(sdk.testMode ? 'true' : 'false', [['false', '关闭'], ['true', '开启']])}</select></div></div>`, false)}
        ${adFoldShell('loader-sdkb', '⑤ 槽位二独立 SDK', esc(sdkB.sdk ? ('独立供应商：' + sdkB.sdk) : '沿用槽位一 SDK'), `<div class="notice">槽位二如果挂另一家 SDK，填下面这组；留空则槽位二沿用槽位一的 SDK。</div><div class="grid3"><div class="field"><label>槽位二供应商</label><select data-lsdkb="sdk">${sel(sdkB.sdk || '', [['', '沿用槽位一'], ['dsh', 'DSH Ads'], ['admob', 'Google AdMob'], ['pangle', '穿山甲 Pangle'], ['custom', '自定义 SDK']])}</select></div><div class="field"><label>槽位二 SDK 版本</label><input data-lsdkb="sdkVersion" class="mono" value="${attr(sdkB.sdkVersion || '')}"></div><div class="field"><label>槽位二应用 ID</label><input data-lsdkb="appId" class="mono" value="${attr(sdkB.appId || '')}"></div></div><div class="grid3" style="margin-top:10px"><div class="field"><label>槽位二初始化类名</label><input data-lsdkb="initClass" class="mono" value="${attr(sdkB.initClass || '')}"></div><div class="field"><label>槽位二 SDK 包地址</label><input data-lsdkb="sdkUrl" class="mono" value="${attr(sdkB.sdkUrl || '')}"></div><div class="field"><label>槽位二独立位 ID</label><input data-lsdkb="adUnitId" class="mono" value="${attr(sdkB.adUnitId || '')}"></div></div>`, false)}
        <div class="panel-foot"><button class="adm-btn adm-btn-primary" type="button" data-act="save-loader-ads">保存装载器广告</button><button class="adm-btn adm-btn-ghost" type="button" data-act="reset-loader-ads">恢复默认</button></div>
      </div>`;
  }
  const SIGNIN_APPS = [['all', '全部'], ['diyai', 'DIY-AI'], ['earn', 'DIY收益'], ['balance', 'DIY余额'], ['diyfuye', 'DIY副业'], ['eryuanpuzi', '二元铺子']];
  const SIGNIN_COLORS = { diyai: '#6b8a1a', earn: '#2f6ea8', balance: '#e08a2f', diyfuye: '#7a5fc0', eryuanpuzi: '#c04a4a' };
  function viewSignin() {
    const cur = state.signinApp || 'all';
    const chips = SIGNIN_APPS.map(([k, n]) => `<button class="adm-btn ${cur === k ? 'adm-btn-primary' : 'adm-btn-ghost'} adm-btn-xs" type="button" data-act="signin-app" data-app="${k}">${n}</button>`).join('');
    return `<div class="panel"><div class="panel-head"><div><h2>签到与日活</h2><p>数据来自手机端上报，按 UTC+8 日切、同设备同天去重；后台只统计，不参与本地时长闸门。趋势图为各应用近 7 天日活叠加，图例标明对应应用。</p><div class="panel-sub">SIGNIN STATS</div></div><div class="item-actions">${chips}<button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="signin-refresh">刷新</button></div></div><div id="signinBox"><div class="empty">正在读取签到统计…</div></div></div>
      <div class="panel"><div class="panel-head"><div><h2>后台登录签到（日活）</h2><p>每次在后台登录成功记一次签到，按 UTC+8 日切；同一天多次登录都计数，日活按「有登录的天数」累加。与手机端签到的数据互不影响。</p><div class="panel-sub">ADMIN LOGIN · DAU</div></div><div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="signin-refresh">刷新</button></div></div><div id="adminSigninBox"><div class="empty">正在读取后台登录统计…</div></div></div>`;
  }
  function viewInvite() {
    const apps = [['all', '全部'], ['balance', 'DIY余额'], ['earn', 'DIY收益'], ['diyfuye', 'DIY副业'], ['diyai', 'DIY-AI'], ['eryuanpuzi', '二元铺子']];
    const cur = state.inviteApp || 'all';
    const chips = apps.map(([k, n]) => `<button class="adm-btn ${cur === k ? 'adm-btn-primary' : 'adm-btn-ghost'} adm-btn-xs" type="button" data-act="invite-app" data-app="${k}">${n}</button>`).join('');
    return `<div class="panel"><div class="panel-head"><div><h2>分享免广告总览</h2><p>数据来自 App 的 <code>/api/invite</code>，按应用隔离（balance / earn / diyfuye / diyai）：每成功激活 1 台新设备，邀请人 +7 天免开屏 / 免费时长。设备只以 sha256 前 24 位记录，不存原始设备号。</p><div class="panel-sub">INVITE · 分享激活</div></div><div class="item-actions">${chips}<button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="invite-refresh">刷新</button></div></div><div id="inviteBox"><div class="empty">正在读取邀请数据…</div></div></div>
      <div class="panel"><div class="panel-head"><div><h2>手动补天数</h2><p>按邀请码给邀请人追加免广告天数，叠加在「已邀请人数 × 7 天」之上；单次上限 3650 天，负数用于回退误加。</p><div class="panel-sub">GRANT</div></div></div>
        <div class="grid3"><div class="field"><label>应用（自动识别 = 在各应用里查这个码）</label><select id="inviteGrantApp"><option value="">自动识别</option><option value="balance"${cur === 'balance' ? ' selected' : ''}>DIY余额</option><option value="earn"${cur === 'earn' ? ' selected' : ''}>DIY收益</option><option value="diyfuye"${cur === 'diyfuye' ? ' selected' : ''}>DIY副业</option><option value="diyai"${cur === 'diyai' ? ' selected' : ''}>DIY-AI</option><option value="eryuanpuzi"${cur === 'eryuanpuzi' ? ' selected' : ''}>二元铺子</option></select></div><div class="field"><label>邀请码（8 位）</label><input id="inviteGrantCode" class="mono" placeholder="例如 X9SVC4S7" maxlength="16"></div><div class="field"><label>补几天（可负）</label><input id="inviteGrantDays" type="number" step="1" value="7"></div></div>
        <div class="panel-foot"><button class="adm-btn adm-btn-primary adm-btn-sm" type="button" data-act="invite-grant">确认补天数</button><span class="panel-note" style="margin:0" id="inviteGrantHint">只影响对应应用里该邀请人的免开屏到期时间，不改动已邀请人数。</span></div>
      </div>
      <div class="panel"><div class="panel-head"><div><h2>规则说明</h2></div></div>
        <div class="panel-note">① 每台设备首次打开对应 App 后，由服务端分配唯一 8 位激活码；DIY余额 / DIY收益 / DIY副业 各自独立，旧 DIY副业 数据自动归入 diyfuye；② 被邀请人装机后在「设置 → 分享免广告 → 填写好友的激活码」填入，每台设备在每个应用只能激活一次；③ 每成功激活 1 台，邀请人在该应用的免开屏到期时间自动顺延 7 天，可累计；④ App 冷启动 / 回前台时同步服务端到期时间，免开屏期内冷启动不加载开屏图也不请求广告；⑤ 自己的码、错应用的码、已激活、互刷都会被后端拒绝；后台可按邀请码手动补天数。</div>
      </div>`;
  }
  function viewLink() {
    const le = state.config.linkEndpoints || {}; const h = state.config.handshake || {};
    const eps = Array.isArray(le.endpoints) ? le.endpoints : [];
    return `<div class="notice">接入点清单保存后会随 <code>/api/link-endpoints</code> 下发到手机 / 网页 / 装载器；这里保存的是站点配置，不会重启信令服务。信令启停请到「信令监控」。${state.preview ? ' 预览模式下信令策略只写本地预览；接入点 / STUN 也写入本地 preview overlay，线上不受影响。' : ''}</div>
      <div class="panel"><div class="panel-head"><div><h2>信令接入点</h2><p>顺序即客户端探测顺序；可增删，保存后生效。</p></div></div>
        <label class="checkline"><input type="checkbox" data-ep-enabled ${le.enabled !== false ? 'checked' : ''}> 启用远程下发的信令清单（关闭后四端回退内置兜底表）</label>
        <div id="epList" style="margin-top:12px">${eps.map((ep, i) => `<div class="link-ep-row" data-epi="${i}"><div class="grid3" style="align-items:end"><div class="field"><label>名称</label><input data-ep="name" value="${attr(ep.name || '')}"></div><div class="field" style="grid-column:span 2"><label>地址（wss://…/link）</label><input data-ep="url" class="mono" value="${attr(ep.url || '')}"></div></div><button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="link-del-ep" data-i="${i}" style="margin-top:8px">删除接入点</button></div>`).join('')}</div>
        <div class="panel-foot" style="border:0;padding-top:10px"><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="link-add-ep">+ 添加接入点</button><button class="adm-btn adm-btn-primary adm-btn-sm" type="button" data-act="link-save">保存信令接入点</button></div>
      </div>
      <div class="panel"><div class="panel-head"><div><h2>STUN / 信令策略</h2><p>STUN 一行一个，仅 stun:/stuns:；TURN 会被过滤。策略保存到信令服务，不写站点配置。</p></div><div class="item-actions"><span class="badge" id="hsProtocol">协议读取中…</span><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="link-health">刷新健康</button></div></div>
        <div class="field"><label>STUN 服务器</label><textarea id="linkIce" class="raw-editor" rows="4">${esc(((h.iceServers || []).map((x) => x && (x.urls || x.url) || '').filter(Boolean)).join('\n'))}</textarea></div>
        <div class="grid3" style="margin-top:12px"><div class="field"><label>每日免费时长上限（分钟，0=不限）</label><input id="polDailyLimit" type="number" min="0" max="1440"></div><div class="field"><label>播放失败补偿（分钟）</label><input id="polFailGrant" type="number" min="0" max="1440"></div><div class="field"><label>签到 / 奖励分钟（跟随广告配置）</label><input id="polSynced" readonly class="mono"></div></div>
        <div class="panel-foot"><button class="adm-btn adm-btn-primary adm-btn-sm" type="button" data-act="link-save-policy">保存信令策略</button><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="link-copy-json">复制接入 JSON</button><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="link-save">保存接入点与 STUN</button></div>
        <div class="field" style="margin-top:12px"><label>客户端接入 JSON（只读）</label><textarea id="linkJson" class="raw-editor" rows="8" readonly>${esc(linkJSON())}</textarea></div>
      </div>`;
  }
  function viewLinkMonitor() {
    return `<div class="panel"><div class="panel-head"><div><h2>信令监控</h2><p>主信令与备用信令的在线房间和设备。关闭房间会断开该房间所有连接，120 秒内拒绝重新加入；启停信令会短暂影响在线连接。${state.preview ? ' 当前是本地预览：启停 / 关房间 / 备用控制均已被预览服务禁用（只读查看），生产后台才会执行。' : ''}</p><div class="panel-sub">${state.preview ? 'PREVIEW · 只读快照' : 'LIVE · 操作会真实影响线上信令'}</div></div><div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="monitor-refresh">刷新全部</button><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="monitor-clear">清空搜索</button></div></div>
        <div class="toolbar"><div class="search"><input id="linkSearch" type="search" placeholder="搜房间名、设备 ID、Peer、IP…" value="${attr(state.linkFilter || '')}"></div><span class="panel-note" id="linkSearchHint" style="margin:0"></span></div>
        <div id="linkDailyBox"></div>
        <div id="linkOverview"><div class="empty">正在读取信令快照…</div></div>
      </div>`;
  }
  function viewLinkBackup() {
    return `<div class="panel"><div class="panel-head"><div><h2>备用信令</h2><p>旧服务器作为备用节点，默认冷备；由本站通过受控 SSH 启停。启动 / 重启前会同步主服务器票据快照。${state.preview ? ' 当前是本地预览：启停 / 重启 / 日志请求均被预览服务禁用，仅可查看状态；生产后台才会执行。' : ''}</p><div class="panel-sub">${state.preview ? 'PREVIEW · 只读状态' : 'SSH CONTROL'}</div></div><div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="backup-refresh">刷新状态</button><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="backup-control" data-backup-action="logs" ${state.preview ? 'disabled title="预览模式只读"' : ''}>查看日志</button></div></div>
        <div id="backupSummary"><div class="empty">正在读取主/备信令状态…</div></div>
        <div id="backupAlert"></div>
        <div class="panel-foot"><button class="adm-btn adm-btn-primary adm-btn-sm" type="button" data-act="backup-control" data-backup-action="start" ${state.preview ? 'disabled title="预览模式只读"' : ''}>启动备用</button><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="backup-control" data-backup-action="stop" ${state.preview ? 'disabled title="预览模式只读"' : ''}>停止备用</button><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="backup-control" data-backup-action="restart" ${state.preview ? 'disabled title="预览模式只读"' : ''}>重启备用</button></div>
        <div class="field" style="margin-top:12px"><label>备用服务日志（最近 80 行）</label><textarea id="backupLogs" class="logbox" readonly>点「查看日志」加载</textarea></div>
        <div class="panel-note">控制通道：专用 ed25519 密钥 + 强制命令，只接受 status / start / stop / restart / logs / sync；备用机不开放额外端口。</div>
      </div>`;
  }
  function viewServer() {
    return `<div class="panel"><div class="panel-head"><div><h2>服务器监控</h2><p>主 / 备服务器 CPU、内存、磁盘、负载、进程、运行时长，以及信令房间与设备数。</p><div class="panel-sub">LIVE · 自动刷新</div></div><div class="item-actions"><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="srv-refresh">刷新</button><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="srv-pause">${state.srvPaused ? '继续' : '暂停'}</button><label class="checkline">间隔 <input id="srvInterval" type="number" min="3" max="600" value="${state.srvInterval}" style="width:58px;border:1px solid var(--line2);border-radius:7px;padding:4px 6px;background:#fff"> 秒</label></div></div><div id="srvOverview"><div class="empty">正在读取服务器快照…</div></div><div class="panel-note" id="srvHint">每 ${state.srvInterval} 秒自动刷新</div></div>`;
  }
  function viewData() {
    return `<div class="panel"><div class="panel-head"><div><h2>数据与配置</h2><p>完整配置 JSON 的导出 / 导入，以及预览数据重置。旧版手记（posts）已下线，保存配置时会自动清理该字段。</p><div class="panel-sub">CONFIG / BACKUP</div></div></div>
      <div class="notice">配置版本 <code>${esc(state.version || '—')}</code> · 模式 <b>${state.preview ? '预览（只写本地 overlay）' : '线上（保存即生效）'}</b> · 素材 ${fmt((state.config.registry || []).filter(isMaterialCard).length)} · 下载 ${fmt((state.config.downloads || []).length)} · 导航 ${fmt((state.config.nav || []).length)} 类</div>
      <div class="field"><label>完整配置 JSON（导入时会覆盖当前草稿；保存前请确认）</label><textarea id="dataJson" class="codebox" placeholder="点「载入当前配置」后显示；或粘贴要导入的 JSON…"></textarea></div>
      <div class="panel-foot"><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="data-load">载入当前配置</button><button class="adm-btn adm-btn-primary adm-btn-sm" type="button" data-act="data-apply">应用 JSON 到草稿并保存</button><button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="data-export">下载当前配置</button>${state.preview ? '<button class="adm-btn adm-btn-danger adm-btn-sm" type="button" data-act="data-reset-preview">重置预览初始数据</button>' : ''}</div>
      <div class="panel-note">说明：导入会替换整份配置（含 meta / site / registry / nav / downloads / mobileApp / mobileAds / loaderAds / screenrecAds / 信令接入点）。旧版手记 / 站内推荐位已从后台删除；旧 posts 字段会在下次保存时自动清理，历史数据可在服务器 site.json 备份中找回。</div>
    </div><div class="panel"><div class="panel-head"><div><h2>预览与回滚</h2><p>${state.preview ? '预览数据保存在 C:\\Temp\\web-admin-20261216\\preview-site.json；线上 site.json 不受影响。' : '线上模式：每次保存都写入线上 site.json；后端会保留 .bak 备份。'}</p></div></div><div class="panel-foot" style="border:0;padding:0"><button class="adm-btn adm-btn-ghost" type="button" data-act="logout">退出后台</button></div></div>`;
  }

  /* ================= data loads ================= */
  function signinChartSvg(apps, cur, order) {
    const W = 720, H = 230, PL = 36, PR = 16, PT = 16, PB = 28;
    const iw = W - PL - PR, ih = H - PT - PB;
    let dates = [];
    order.forEach((k) => { const s = (apps[k] && apps[k].series) || []; if (s.length > dates.length) dates = s.map((x) => x.date); });
    if (!dates.length) return '<div class="empty">近 7 天暂无数据</div>';
    const n = dates.length;
    let max = 1;
    order.forEach((k) => { const s = (apps[k] && apps[k].series) || []; s.forEach((x) => { max = Math.max(max, Number(x.active) || 0); }); });
    const x = (i) => PL + (n === 1 ? iw / 2 : iw * i / (n - 1));
    const y = (v) => PT + ih - (v / max) * ih;
    const series = order.map((k) => {
      const s = (apps[k] && apps[k].series) || [];
      const color = SIGNIN_COLORS[k] || '#888';
      const pts = s.map((d, i) => [x(i), y(Number(d.active) || 0)]);
      const dim = cur !== 'all' && cur !== k;
      const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
      const dots = pts.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="${color}"/>`).join('');
      return `<g opacity="${dim ? 0.18 : 1}"><path d="${path}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>${dots}</g>`;
    }).join('');
    const ticks = [0, Math.round(max / 2), max].map((v) => `<line x1="${PL}" y1="${y(v)}" x2="${W - PR}" y2="${y(v)}" stroke="var(--line2,#eee)" stroke-width="1"/><text x="${PL - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--muted,#888)">${v}</text>`).join('');
    const xEls = dates.map((d, i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--muted,#888)">${String(d).slice(5)}</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="近7天日活趋势">${ticks}${xEls}${series}</svg>`;
  }
  async function loadSignin() {
    const box = $('#signinBox'); if (!box) return;
    box.innerHTML = '<div class="empty">正在读取签到统计…</div>';
    try {
      const r = await api('/api/signin-stats');
      if (!r.ok) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status));
      const d = r.data || {};
      const apps = d.apps && typeof d.apps === 'object' ? d.apps : {};
      const cur = state.signinApp || 'all';
      const order = ['diyai', 'earn', 'balance', 'diyfuye', 'eryuanpuzi'];
      const appNames = { balance: 'DIY余额', earn: 'DIY收益', diyfuye: 'DIY副业', diyai: 'DIY-AI', eryuanpuzi: '二元铺子' };
      const pick = cur === 'all' ? order : [cur];
      const agg = { active: 0, signin: 0, devices: 0, signins: 0, activeDays: 0 };
      pick.forEach((k) => { const a = apps[k] || {}; const t = a.today || {}; const tot = a.total || {}; agg.active += Number(t.active) || 0; agg.signin += Number(t.signin) || 0; agg.devices += Number(tot.devices) || 0; agg.signins += Number(tot.signins) || 0; agg.activeDays += Number(tot.activeDays) || 0; });
      const cards = [
        ['今日日活', fmt(agg.active), cur === 'all' ? '五款应用合计' : appNames[cur]],
        ['今日签到', fmt(agg.signin), '同设备同天只记一次'],
        ['累计设备', fmt(agg.devices), '签到设备去重'],
        ['累计签到', fmt(agg.signins), '设备 × 天'],
        ['累计活跃设备天', fmt(agg.activeDays), 'activeDays']
      ].map(([k, v, sub]) => `<div class="stat-card"><div class="stat-k">${esc(k)}</div><div class="stat-v">${v}</div><div class="stat-sub">${esc(sub)}</div></div>`).join('');
      const chart = signinChartSvg(apps, cur, order);
      const legend = SIGNIN_APPS.filter(([k]) => k !== 'all').map(([k, n]) => `<span class="signin-legend"><i style="background:${SIGNIN_COLORS[k]}"></i>${n}</span>`).join('');
      const rows = order.filter((k) => apps[k]).map((k) => { const a = apps[k] || {}; const t = a.today || {}; const tot = a.total || {}; const dim = cur !== 'all' && cur !== k; return `<tr class="${dim ? 'row-dim' : ''}"><td>${appNames[k]}</td><td>${fmt(t.active)}</td><td>${fmt(t.signin)}</td><td>${fmt(tot.devices)}</td><td>${fmt(tot.signins)}</td><td>${fmt(tot.activeDays)}</td></tr>`; }).join('');
      const table = rows ? `<div class="table-wrap" style="margin-top:12px"><table class="adm-table"><thead><tr><th>应用</th><th>今日日活</th><th>今日签到</th><th>累计设备</th><th>累计签到</th><th>累计活跃设备天</th></tr></thead><tbody>${rows}</tbody></table></div>` : '';
      box.innerHTML = `<div class="stat-grid">${cards}</div>
        <div style="margin-top:14px">
          <div class="panel-note" style="margin:0 0 6px">近 7 天日活趋势（各应用叠加，颜色对照下方图例）</div>
          ${chart}
          <div class="signin-legend-row">${legend}</div>
        </div>${table}`;
    } catch (e) { box.innerHTML = '<div class="empty">签到统计暂不可用：' + esc(e.message || '接口异常') + '</div>'; }
  }
  async function loadAdminSignin() {
    const box = $('#adminSigninBox'); if (!box) return;
    box.innerHTML = '<div class="empty">正在读取后台登录统计…</div>';
    try {
      const r = await api('/api/admin-signin-stats');
      if (!r.ok) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status));
      const d = r.data || {}; const t0 = d.today || {}; const tot = d.total || {}; const s = Array.isArray(d.series) ? d.series : [];
      const max = Math.max(1, ...s.map((x) => Number(x.count) || 0));
      const week = s.reduce((a, x) => a + (Number(x.count) || 0), 0);
      const hm = (v) => { const t = String(v || ''); return t ? t.slice(5, 16).replace('T', ' ') : '—'; };
      box.innerHTML = `<div class="stat-grid">
        <div class="stat-card"><div class="stat-k">今日登录</div><div class="stat-v">${fmt(t0.count)} <small>次</small></div><div class="stat-sub">${esc(t0.date || '')}${t0.last ? ' · 最近 ' + esc(String(t0.last).slice(11, 16)) : ''}</div></div>
        <div class="stat-card"><div class="stat-k">近 7 天登录</div><div class="stat-v">${fmt(week)} <small>次</small></div><div class="stat-sub">按天累计</div></div>
        <div class="stat-card"><div class="stat-k">累计登录次数</div><div class="stat-v">${fmt(tot.logins)}</div><div class="stat-sub">首次 ${esc(hm(tot.firstAt))}</div></div>
        <div class="stat-card"><div class="stat-k">累计活跃天数（日活）</div><div class="stat-v">${fmt(tot.activeDays)} <small>天</small></div><div class="stat-sub">保留 ${fmt(tot.days)} 天记录</div></div>
      </div>
      <div style="display:flex;gap:8px;align-items:flex-end;padding:8px 2px 0">${s.map((x) => `<div style="flex:1;text-align:center"><div style="height:70px;display:flex;align-items:flex-end"><div style="width:100%;height:${Math.max(3, Math.round((Number(x.count) || 0) / max * 62))}px;background:linear-gradient(#7fb2e8,#2f6ea8);border-radius:5px 5px 0 0"></div></div><div class="mono" style="margin-top:4px">${esc(String(x.date || '').slice(5))}</div><div class="mono" style="color:var(--muted)">${fmt(x.count)}</div></div>`).join('')}</div>
      <div class="panel-note">柱状为近 7 天每日后台登录次数；最近一次登录 ${esc(hm(tot.lastAt))}${t0.lastIp ? ' · IP ' + esc(t0.lastIp) : ''} · 统计时间 ${esc(d.checkedAt || '—')}。</div>`;
    } catch (e) { box.innerHTML = '<div class="empty">后台登录统计暂不可用：' + esc(e.message || '接口异常') + '</div>'; }
  }
  async function loadInvite() {
    const box = $('#inviteBox'); if (!box) return;
    box.innerHTML = '<div class="empty">正在读取邀请数据…</div>';
    const app = state.inviteApp && state.inviteApp !== 'all' ? state.inviteApp : '';
    try {
      const r = await api('/api/invite/admin' + (app ? '?app=' + encodeURIComponent(app) : ''));
      if (!r.ok) throw new Error((r.data && (r.data.message || r.data.error)) || ('HTTP ' + r.status));
      renderInvite(r.data || {});
    } catch (e) { box.innerHTML = '<div class="empty">邀请数据暂不可用：' + esc(e.message || '接口异常') + '</div>'; }
  }
  function inviteRemain(until) {
    const left = Number(until || 0) - Date.now();
    if (!(left > 0)) return '—';
    const d = Math.floor(left / 86400000);
    const h = Math.floor((left % 86400000) / 3600000);
    const m = Math.floor((left % 3600000) / 60000);
    if (d > 0) return d + ' 天 ' + h + ' 小时';
    if (h > 0) return h + ' 小时 ' + m + ' 分';
    return Math.max(1, m) + ' 分钟';
  }
  function renderInvite(d) {
    const box = $('#inviteBox'); if (!box) return;
    const appNames = { balance: 'DIY余额', earn: 'DIY收益', diyfuye: 'DIY副业', diyai: 'DIY-AI', eryuanpuzi: '二元铺子' };
    const allApps = (d.apps && typeof d.apps === 'object') ? d.apps : {};
    const viewApps = d.app === 'all' ? ['balance', 'earn', 'diyfuye', 'diyai', 'eryuanpuzi'].filter((k) => allApps[k]) : [d.app];
    const rows = Array.isArray(d.rows) ? d.rows : [];
    const recent = Array.isArray(d.recent) ? d.recent : [];
    const stat = (k, v, sub) => `<div class="stat-card"><div class="stat-k">${esc(k)}</div><div class="stat-v">${v}</div><div class="stat-sub">${esc(sub)}</div></div>`;
    const appBadge = (k) => `<span class="badge">${esc(k)}</span> ${esc(appNames[k] || k)}`;
    const breakdown = d.app === 'all' && viewApps.length ? `<div class="table-wrap"><table class="adm-table"><thead><tr><th>应用</th><th>邀请码数</th><th>累计激活</th><th>有邀请的人数</th><th>当前免广告设备</th><th>已发放天数</th><th></th></tr></thead><tbody>${viewApps.map((k) => { const x = allApps[k] || {}; return `<tr><td>${appBadge(k)}</td><td>${fmt(x.codes)}</td><td>${fmt(x.activations)}</td><td>${fmt(x.activeSharers)}</td><td>${fmt(x.adFreeNow)}</td><td>${esc(String(x.daysGranted || 0))} 天</td><td><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="invite-app" data-app="${attr(k)}">只看这个应用</button></td></tr>`; }).join('')}</tbody></table></div>` : '';
    const table = rows.length ? `<div class="table-wrap"><table class="adm-table"><thead><tr><th>应用</th><th>邀请码</th><th>已邀请</th><th>免广告天数</th><th>手动补</th><th>当前免开屏</th><th>最近更新</th><th></th></tr></thead><tbody>${rows.map((x) => `<tr><td>${appBadge(x.app || d.app || '')}</td><td class="mono">${esc(x.code)}</td><td>${fmt(x.invited)}</td><td>${esc(String(x.bonusDays))} 天</td><td>${esc(String(x.extraDays))}</td><td>${x.adFreeActive ? '剩余 ' + esc(inviteRemain(x.adFreeUntil)) : '—'}</td><td class="mono">${esc(String(x.updatedAt || '').replace('T', ' ').slice(0, 19))}</td><td><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="invite-pick" data-code="${attr(x.code)}" data-app="${attr(x.app || '')}">补天数</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${d.app === 'all' ? '还没有邀请码，等第一台设备打开 App 后自动生成。' : '这个应用还没有邀请码，等第一台设备打开后自动生成。'}</div>`;
    const recentHtml = recent.length ? `<div class="table-wrap" style="margin-top:12px"><table class="adm-table"><thead><tr><th>应用</th><th>被邀请设备（hash）</th><th>使用的邀请码</th><th>激活时间</th></tr></thead><tbody>${recent.map((x) => `<tr><td>${appBadge(x.app || '')}</td><td class="mono">${esc(x.device)}</td><td class="mono">${esc(x.code)}</td><td class="mono">${esc(String(x.at || '').replace('T', ' ').slice(0, 19))}</td></tr>`).join('')}</tbody></table></div>` : '<div class="panel-note">暂无激活记录。</div>';
    box.innerHTML = `<div class="stat-grid">${stat('邀请码总数', fmt(d.codes), d.app === 'all' ? '余额 / 收益 / 副业 合计' : (appNames[d.app] || d.app) + ' · 每个设备一个')}${stat('累计激活', fmt(d.activations), '设备 × 应用')}${stat('有邀请的人数', fmt(d.activeSharers), '至少邀请 1 位')}${stat('当前免广告设备', fmt(d.adFreeNow), '按服务端到期时间')}${stat('已发放天数', String(d.daysGranted) + ' 天', '每激活 ' + fmt(d.rewardDays) + ' 天')}</div>
      ${breakdown ? `<div style="margin-top:12px"><div class="panel-note" style="margin:0 0 6px">分应用汇总（点击右侧按钮只看单个应用）</div>${breakdown}</div>` : ''}
      <div style="margin-top:12px"><div class="panel-note" style="margin:0 0 6px">邀请码明细（按邀请人数排序，最多 200 条）${d.app === 'all' ? '' : ' · 当前仅显示 ' + esc(appNames[d.app] || d.app)}</div>${table}</div>
      <div style="margin-top:14px"><div class="panel-note" style="margin:0 0 6px">最近激活（最多 30 条）</div>${recentHtml}</div>
      <div class="panel-note">刷新时间 ${esc(d.checkedAt || '—')} · 当前免开屏按服务端 adFreeUntil 判断，剩余时间以浏览器本机时间估算。</div>`;
  }
  async function loadAdStats() {
    const box = $('#adStatsBox'); if (!box) return;
    const days = Number(state.adStatsDays) || 7;
    box.innerHTML = '<div class="empty">正在读取直客广告数据…</div>';
    const labels = { banner_show: 'Banner 曝光', banner_click: 'Banner 点击', banner_return: 'Banner 跳转返回', reward_show: '奖励展示', reward_click: '奖励点击', reward_return: '奖励跳转返回', reward_close: '奖励关闭', reward_grant: '奖励发奖' };
    const fmtDur = (ms) => { ms = Number(ms) || 0; if (ms >= 60000) return (Math.round(ms / 600) / 100).toFixed(2) + ' 分'; return (ms / 1000).toFixed(1) + ' 秒'; };
    try {
      const r = await api('/api/admin/mobile-ad-stats?days=' + days);
      if (!r.ok || !r.data || r.data.ok === false) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status));
      const d = r.data; const t = d.totals || {}; const s = Array.isArray(d.series) ? d.series : [];
      const pctOf = (a, b) => Number(b) > 0 ? (Math.round(Number(a) / Number(b) * 1000) / 10) + '%' : '—';
      const dayRows = s.map((x) => `<div class="metric" style="flex-wrap:wrap"><span class="k" style="flex:0 0 92px">${esc(x.date || '')}</span><span class="v" style="flex:1 1 260px;min-width:0;overflow-wrap:anywhere;text-align:right">Banner 曝光 ${fmt(x.bannerShows || 0)} / 点击 ${fmt(x.bannerClicks || 0)} / 返回 ${fmt(x.bannerReturns || 0)} · 奖励 展示 ${fmt(x.rewardShows || 0)} / 点击 ${fmt(x.rewardClicks || 0)} / 返回 ${fmt(x.rewardReturns || 0)} / 发奖 ${fmt(x.rewardGrants || 0)}${x.conversions ? ' · 回传 ' + fmt(x.conversions) + '（¥' + Number(x.conversionValue || 0).toFixed(2) + '）' : ''}</span></div>`).join('');
      const recent = Array.isArray(d.recent) ? d.recent : [];
      const recentRows = recent.slice(0, 15).map((x) => `<div class="metric" style="flex-wrap:wrap"><span class="k" style="flex:1 1 180px;min-width:0;overflow-wrap:anywhere">${esc(String(x.createdAt || '').slice(5, 19).replace('T', ' '))} · ${esc(labels[x.event] || x.event || '')}${x.slot ? ' · ' + esc(x.slot) : ''}${x.app ? ' · ' + esc(appNameMap[x.app] || x.app) : ''}</span><span class="v" style="flex:1 1 220px;min-width:0;overflow-wrap:anywhere;text-align:right">${x.clickId ? 'click ' + esc(String(x.clickId).slice(0, 14)) + ' · ' : ''}${x.watchMs ? '观看 ' + fmtDur(x.watchMs) + ' · ' : ''}${x.jumpMs ? '跳转 ' + fmtDur(x.jumpMs) + ' · ' : ''}${x.stayMs ? '停留 ' + fmtDur(x.stayMs) + ' · ' : ''}${x.granted ? '已发奖 · ' : ''}${x.device ? 'dev ' + esc(x.device) : ''}</span></div>`).join('');
      const conv = Array.isArray(d.recentConversions) ? d.recentConversions : [];
      const convRows = conv.slice(0, 8).map((x) => `<div class="metric" style="flex-wrap:wrap"><span class="k" style="flex:1 1 180px;min-width:0;overflow-wrap:anywhere">${esc(String(x.createdAt || '').slice(5, 19).replace('T', ' '))} · 对端回传 · ${esc(x.slot || '')}</span><span class="v" style="flex:1 1 220px;min-width:0;overflow-wrap:anywhere;text-align:right">click ${esc(String(x.clickId || '').slice(0, 14))} · ${esc(x.event || 'reward')} · ¥${Number(x.value || 0).toFixed(2)} · ${x.verified ? '已签名' : '未签名'}</span></div>`).join('');
      const appNameMap = { balance: 'DIY余额', earn: 'DIY收益', diyfuye: 'DIY副业', diyai: 'DIY-AI', eryuanpuzi: '二元铺子' };
      const byApp = d.byApp && typeof d.byApp === 'object' ? d.byApp : {};
      const appRows = Object.keys(byApp).map((k) => { const x = byApp[k] || {}; return `<tr><td>${appNameMap[k] || esc(k)}</td><td>${fmt(x.events)}</td><td>${esc(fmtDur(x.watchMs))}</td><td>${esc(fmtDur(x.jumpMs))}</td></tr>`; }).join('');
      const appBlock = appRows ? `<div class="room"><div class="room-head"><span class="room-name">按软件拆分（本期）</span></div><div class="table-wrap"><table class="adm-table"><thead><tr><th>应用</th><th>事件数</th><th>累计观看</th><th>累计跳转</th></tr></thead><tbody>${appRows}</tbody></table></div></div>` : '';
      box.innerHTML = `<div class="stat-grid">
        <div class="stat-card"><div class="stat-k">直客 Banner 曝光 / 点击</div><div class="stat-v">${fmt(t.bannerShows || 0)} <small>/ ${fmt(t.bannerClicks || 0)}</small></div><div class="stat-sub">点击率 ${pctOf(t.bannerClicks, t.bannerShows)} · 跳转返回 ${fmt(t.bannerReturns || 0)} 次</div></div>
        <div class="stat-card"><div class="stat-k">直客奖励 展示 / 点击 / 发奖</div><div class="stat-v">${fmt(t.rewardShows || 0)} <small>/ ${fmt(t.rewardClicks || 0)} / ${fmt(t.rewardGrants || 0)}</small></div><div class="stat-sub">点击率 ${pctOf(t.rewardClicks, t.rewardShows)} · 发奖率 ${pctOf(t.rewardGrants, t.rewardShows)}</div></div>
        <div class="stat-card"><div class="stat-k">奖励跳转停留（累计）</div><div class="stat-v">${esc(fmtDur(t.rewardJumpMs || 0))}</div><div class="stat-sub">跳转返回 ${fmt(t.rewardReturns || 0)} 次 · 观看时长 ${esc(fmtDur(t.rewardWatchMs || 0))}</div></div>
        <div class="stat-card"><div class="stat-k">对端回传</div><div class="stat-v">${fmt(t.conversions || 0)} <small>次</small></div><div class="stat-sub">回传金额 ¥${Number(t.conversionValue || 0).toFixed(2)}</div></div>
      </div>
      <div class="room"><div class="room-head"><span class="room-name">近 ${days} 天逐日</span><span class="spacer"></span><span class="badge">${esc(d.since || '')} → ${esc(d.today || '')}</span></div>${dayRows || '<div class="empty" style="padding:10px">暂无数据</div>'}</div>
      ${appBlock}
      <div class="room"><div class="room-head"><span class="room-name">最近事件（最多 15 条）</span></div>${recentRows || '<div class="empty" style="padding:10px">暂无事件</div>'}</div>
      ${convRows ? `<div class="room"><div class="room-head"><span class="room-name">最近对端回传</span></div>${convRows}</div>` : ''}
      <div class="panel-note">数据来自手机端直客事件与广告主对端回传，按 UTC+8 日切；刷新时间 ${esc(d.checkedAt || '—')}。同一 click_id 的回传只记一次。</div>`;
    } catch (e) { box.innerHTML = '<div class="empty">直客广告数据暂不可用：' + esc(e.message || '接口异常') + '</div>'; }
  }
  async function loadPolicy() {
    try {
      const r = await api('/api/link-policy'); if (r.ok && r.data && r.data.ok !== false) state.policy = r.data.policy || r.data; else state.policy = null;
    } catch (e) { state.policy = null; }
    if (state.tab === 'link') fillPolicy();
  }
  function fillPolicy() {
    const p = state.policy || {};
    const d = $('#polDailyLimit'), f = $('#polFailGrant'), s = $('#polSynced');
    if (d) d.value = (p.dailyLimitMinutes != null ? p.dailyLimitMinutes : 0);
    if (f) f.value = (p.failGrantMinutes != null ? p.failGrantMinutes : 0);
    if (s) { const m = state.config.mobileAds || {}; const rw = m.reward || {}, sg = m.signin || {}; s.value = '奖励 ' + (rw.grantMinutes != null ? rw.grantMinutes : 0) + ' 分 / 签到 ' + (sg.rewardMinutes != null ? sg.rewardMinutes : 0) + ' 分'; }
  }
  async function loadHealth() {
    const el = $('#hsProtocol'); if (!el) return;
    try { const r = await fetch('/link/health', { cache: 'no-store' }); const j = await r.json(); el.textContent = j && j.ok ? ('协议 ' + (j.protocol || j.version || '—') + ' · 在线') : '健康检查失败'; el.className = 'badge ' + (j && j.ok ? 'on' : 'off'); }
    catch (e) { el.textContent = '健康检查不可用'; el.className = 'badge off'; }
  }
  async function loadOverview() {
    const box = $('#linkOverview'); if (!box) return;
    box.innerHTML = '<div class="empty">正在读取信令快照…</div>';
    try {
      const r = await api('/api/link/overview'); if (!r.ok || !r.data) throw new Error((r.data && (r.data.error || r.data.why)) || ('HTTP ' + r.status));
      state.overview = r.data; renderOverview();
    } catch (e) { box.innerHTML = '<div class="empty">信令快照读取失败：' + esc(e.message || '接口异常') + '</div>'; }
  }
  async function loadLinkDaily() {
    const box = $('#linkDailyBox'); if (!box) return;
    box.innerHTML = '<div class="empty">正在读取今日连接统计…</div>';
    try {
      const r = await api('/api/link/daily');
      if (!r.ok || !r.data) throw new Error((r.data && (r.data.error || r.data.why)) || ('HTTP ' + r.status));
      state.linkDaily = r.data; renderLinkDaily();
    } catch (e) { box.innerHTML = '<div class="empty">今日连接统计读取失败：' + esc(e.message || '接口异常') + '</div>'; }
  }
  function renderLinkDaily() {
    const box = $('#linkDailyBox'); if (!box) return;
    const d = state.linkDaily || {};
    const t = d.today || {};
    const history = Array.isArray(d.history) ? d.history : [];
    const ips = Array.isArray(t.ips) ? t.ips : [];
    const cards = [
      ['今日入会', fmt(t.joins), '加入房间的次数'],
      ['今日握手', fmt(t.connects), 'WebSocket 准入成功'],
      ['今日独立 IP', fmt(t.ipCount), '按来源 IP 去重']
    ].map(([k, v, sub]) => `<div class="stat-card"><div class="stat-k">${esc(k)}</div><div class="stat-v">${v}</div><div class="stat-sub">${esc(sub)}</div></div>`).join('');
    const rows = history.map((x) => `<tr><td class="mono">${esc(x.day || '')}</td><td>${fmt(x.joins)}</td><td>${fmt(x.connects)}</td><td>${fmt(x.ipCount)}</td></tr>`).join('');
    const histTable = history.length ? `<div class="table-wrap" style="margin-top:12px"><table class="adm-table"><thead><tr><th>日期</th><th>入会</th><th>握手</th><th>独立 IP</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="panel-note" style="margin-top:8px">近 14 天暂无历史记录。</div>';
    const ipList = ips.length ? ips.map((ip) => `<span class="badge" style="margin:2px 4px 2px 0">${esc(ip)}</span>`).join('') : '<span class="mono muted">今日暂无连接 IP</span>';
    box.innerHTML = `<div class="panel" style="margin-bottom:12px"><div class="panel-head"><div><h2>今日连接统计</h2><p>按 UTC+8 日切统计：入会为客户端加入房间，握手为连接准入成功；独立 IP 按来源地址去重。</p><div class="panel-sub">${esc(d.day || t.day || '')}</div></div></div>
      <div class="stat-grid">${cards}</div>
      ${histTable}
      <div style="margin-top:12px"><div class="panel-note" style="margin:0 0 6px">今日连接 IP（${ips.length}）</div>${ipList}</div>
    </div>`;
  }
  function renderOverview() {
    const box = $('#linkOverview'); if (!box || !state.overview) return;
    const servers = Array.isArray(state.overview.servers) ? state.overview.servers : [];
    const terms = String(state.linkFilter || '').trim().toUpperCase().split(/\s+/).filter(Boolean);
    const hit = (s, room) => {
      const peers = (s.devices || []).filter((d) => d.room === room.room);
      if (!terms.length) return true;
      const hay = [room.room, s.label, s.id, s.host].concat(peers.reduce((a, d) => a.concat([d.role, d.peerId, d.deviceId, d.ip]), [])).filter(Boolean).join(' ').toUpperCase();
      return terms.every((t) => hay.indexOf(t) >= 0);
    };
    const cards = servers.map((s) => {
      const st = s.status || {}; const active = st.active === 'active';
      const rooms = Array.isArray(s.rooms) ? s.rooms : []; const devices = Array.isArray(s.devices) ? s.devices : [];
      return `<div class="srv-card"><div class="srv-head"><div><h3>${esc(s.label || s.id)}</h3><small>${esc(s.host || '—')} · ${rooms.length} 房间 · ${devices.length} 连接</small></div><span class="badge ${active ? (st.health && st.health.ok === false ? 'warn' : 'on') : 'off'}">${active ? (st.health && st.health.ok === false ? '运行 · 健康异常' : '运行中') : '已停止'}</span></div><div class="grid3" style="margin-bottom:8px"><div class="field"><label>状态</label><input value="${attr((st.active || 'unknown') + ' / ' + (st.enabled || 'unknown'))}" readonly class="mono"></div><div class="field"><label>PID</label><input value="${attr(String(st.pid || 0))}" readonly class="mono"></div><div class="field"><label>启动时间</label><input value="${attr(String(st.since || '—'))}" readonly class="mono"></div></div><div class="item-actions" style="margin-left:0"><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="monitor-server" data-target="${attr(s.id)}" data-action="start" ${state.preview ? 'disabled title="预览模式只读"' : ''}>启动</button><button class="adm-btn adm-btn-ghost adm-btn-xs" type="button" data-act="monitor-server" data-target="${attr(s.id)}" data-action="restart" ${state.preview ? 'disabled title="预览模式只读"' : ''}>重启</button><button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="monitor-server" data-target="${attr(s.id)}" data-action="stop" ${state.preview ? 'disabled title="预览模式只读"' : ''}>停止</button></div></div>`;
    }).join('');
    let matchedRooms = 0;
    const sections = servers.map((s) => {
      const rooms = Array.isArray(s.rooms) ? s.rooms : []; const rs = rooms.filter((r) => hit(s, r)); matchedRooms += rs.length;
      return `<div class="panel"><div class="panel-head"><div><h2>${esc(s.label || s.id)} · 房间 ${rs.length} / ${rooms.length}</h2></div></div>${rs.length ? rs.map((room) => {
        const peers = (s.devices || []).filter((d) => d.room === room.room);
        return `<div class="room"><div class="room-head"><span class="room-name">${esc(room.room || '—')}</span><span class="badge">${esc(String(room.peers != null ? room.peers : peers.length))} 端点</span><span class="spacer"></span><button class="adm-btn adm-btn-danger adm-btn-xs" type="button" data-act="monitor-close-room" data-target="${attr(s.id)}" data-room="${attr(room.room || '')}" ${state.preview ? 'disabled title="预览模式只读"' : ''}>关闭房间</button></div><div>${peers.length ? peers.map((d) => `<span class="peer ${d.role === 'pc' ? 'pc' : ''}"><i></i>${esc(d.role || '?')} · ${esc(d.peerId || '—')} · ${esc(d.deviceId || '—')} · ${esc(d.ip || '—')}</span>`).join('') : '<span class="mono muted">无设备</span>'}</div></div>`;
      }).join('') : '<div class="empty" style="padding:16px">' + (rooms.length ? '没有匹配关键词的房间。' : '当前没有在线房间。') + '</div>'}</div>`;
    }).join('');
    const hint = $('#linkSearchHint'); if (hint) hint.textContent = terms.length ? ('命中 ' + matchedRooms + ' 个房间') : (servers.reduce((n, s) => n + ((s.rooms || []).length), 0) + ' 个房间');
    box.innerHTML = `<div class="srv-grid">${cards}</div>${sections}<div class="panel-note">快照时间：${esc(state.overview.checkedAt || '—')}${terms.length ? ' · 当前为筛选视图' : ''}</div>`;
  }
  async function loadServer() {
    const box = $('#srvOverview'); if (!box) return;
    if (!box.dataset.init) { box.innerHTML = '<div class="empty">正在读取服务器快照…</div>'; box.dataset.init = '1'; }
    try {
      const r = await api('/api/admin/stats'); if (!r.ok || !r.data) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status));
      renderServer(r.data);
    } catch (e) { box.innerHTML = '<div class="empty">服务器快照读取失败：' + esc(e.message || '接口异常') + '</div>'; }
    if (state.tab === 'server' && !state.srvPaused) { if (state.srvTimer) clearTimeout(state.srvTimer); state.srvTimer = setTimeout(loadServer, state.srvInterval * 1000); }
  }
  function pct(v) { const n = Number(v); return isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0; }
  function bar(v) { return `<div class="bar"><i style="width:${pct(v)}%"></i></div>`; }
  function fmtUptime(sec) { sec = Number(sec) || 0; const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60); return (d ? d + '天 ' : '') + h + '时 ' + m + '分'; }
  function renderServer(d) {
    const box = $('#srvOverview'); if (!box) return;
    const prim = d.primary || {}, bk = d.backup || {};
    const card = (title, sub, x, isBackup) => {
      const active = (x.status && x.status.active === 'active');
      const badge = x.host ? (isBackup ? (x.status && x.status.active === 'active' ? '运行中' : (x.configured ? '已停止 / 冷备' : '未配置')) : (active ? '运行中' : '未运行')) : '—';
      const cls = (isBackup ? (x.status && x.status.active === 'active') : active) ? 'on' : 'off';
      return `<div class="srv-card"><div class="srv-head"><div><h3>${esc(title)}</h3><small>${esc(sub)}</small></div><span class="badge ${cls}">${esc(badge)}</span></div>
        <div class="metric"><span class="k">CPU</span><span class="v">${x.cpuPct != null ? pct(x.cpuPct) + '%' : '—'}</span></div>${bar(x.cpuPct)}
        <div class="metric"><span class="k">内存</span><span class="v">${x.memPct != null ? pct(x.memPct) + '%' : '—'}${x.memUsedMb ? ' (' + Math.round(x.memUsedMb / 1024) + ' / ' + Math.round((x.memTotalMb || 0) / 1024) + ' GB)' : ''}</span></div>${bar(x.memPct)}
        <div class="metric"><span class="k">磁盘</span><span class="v">${x.diskPct != null ? pct(x.diskPct) + '%' : '—'}${x.diskUsedGb ? ' (' + Math.round(x.diskUsedGb) + ' / ' + Math.round(x.diskTotalGb || 0) + ' GB)' : ''}</span></div>${bar(x.diskPct)}
        <div class="metric"><span class="k">负载 / 进程</span><span class="v">${x.loadAvg ? esc(x.loadAvg.map((n) => Number(n).toFixed(2)).join(' / ')) : '—'} · ${x.procs != null ? fmt(x.procs) : '—'} 进程</span></div>
        <div class="metric"><span class="k">运行时长</span><span class="v">${x.uptimeSec != null ? esc(fmtUptime(x.uptimeSec)) : '—'}</span></div>
        <div class="metric"><span class="k">信令在线</span><span class="v">${fmt(x.rooms || 0)} 房间 · ${fmt(x.devices || 0)} 设备</span></div>
        ${x.error ? `<div class="notice danger" style="margin:8px 0 0">${esc(x.error)}</div>` : ''}
      </div>`;
    };
    box.innerHTML = `<div class="srv-grid">${card('主服务器', prim.host || 'jiemoai.work', prim, false)}${card('备用服务器', bk.host || '未配置', bk, true)}</div><div class="panel-note">快照时间：${esc(d.checkedAt || '—')} · 自动刷新 ${state.srvPaused ? '已暂停' : state.srvInterval + ' 秒'}</div>`;
    const hint = $('#srvHint'); if (hint) hint.textContent = state.srvPaused ? '自动刷新已暂停' : ('每 ' + state.srvInterval + ' 秒自动刷新');
  }
  async function loadBackup() {
    const box = $('#backupSummary'); if (!box) return;
    box.innerHTML = '<div class="empty">正在读取主/备信令状态…</div>';
    try {
      const r = await api('/api/backup-link/status'); if (!r.ok || !r.data || !r.data.primary) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status));
      state.backup = r.data; renderBackup();
    } catch (e) { box.innerHTML = '<div class="empty">备用信令状态读取失败：' + esc(e.message || '接口异常') + '</div>'; }
  }
  function renderBackup() {
    const box = $('#backupSummary'); if (!box || !state.backup) return;
    const p = state.backup.primary || {}, b = state.backup.backup || {};
    const st = (x) => { const s = x.status || x; const active = s.active === 'active'; return active ? '运行中' : (s.enabled === 'disabled' ? '冷备 · 已停止' : '已停止'); };
    const healthy = (x) => { const s = x.status || x; const h = s.health; return h ? (h.ok === false ? '健康失败：' + (h.error || 'error') : [h.version, '连接 ' + (h.connections != null ? h.connections : 0), '累计 ' + (h.joined != null ? h.joined : 0)].filter(Boolean).join(' · ')) : '健康检查无响应'; };
    box.innerHTML = `<div class="srv-grid"><div class="srv-card"><div class="srv-head"><div><h3>主信令</h3><small>${esc(p.host || '—')}${p.checkedAt ? ' · ' + esc(p.checkedAt) : ''}</small></div><span class="badge ${st(p).indexOf('运行') === 0 ? 'on' : 'off'}">${esc(st(p))}</span></div><div class="metric"><span class="k">状态</span><span class="v">${esc(st(p))}</span></div><div class="metric"><span class="k">健康</span><span class="v">${esc(healthy(p))}</span></div></div><div class="srv-card"><div class="srv-head"><div><h3>备用信令</h3><small>${esc(b.host || '未配置')}</small></div><span class="badge ${st(b).indexOf('运行') === 0 ? 'on' : 'off'}">${esc(st(b))}</span></div><div class="metric"><span class="k">状态</span><span class="v">${esc(st(b))}</span></div><div class="metric"><span class="k">健康</span><span class="v">${esc(healthy(b))}</span></div><div class="metric"><span class="k">配置</span><span class="v">${b.configured ? '已配置' : '未配置'}</span></div></div></div>`;
    const alert = $('#backupAlert'); if (alert) alert.innerHTML = p.error || b.error ? `<div class="notice warn">${esc(p.error || b.error)}</div>` : '';
  }
  async function loadHealth2() { loadHealth(); }
  async function initView() {
    const tab = state.tab;
    if (tab === 'ads') { loadAdStats(); setTimeout(refreshAdImageMeta, 50); }
    if (tab === 'signin') { loadSignin(); loadAdminSignin(); }
    if (tab === 'invite') { loadInvite(); }
    if (tab === 'link') { loadHealth(); loadPolicy(); }
    if (tab === 'link-monitor') { loadOverview(); loadLinkDaily(); }
    if (tab === 'link-backup') { loadBackup(); }
    if (tab === 'server') { loadServer(); }
    if (tab === 'cards') {
      const q = $('#cardQ'); if (q) q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { state.cards.q = q.value.trim(); state.cards.page = 1; render(); } });
      document.querySelectorAll('.reg-sel').forEach((cb) => cb.addEventListener('change', () => {
        const id = cb.getAttribute('data-id');
        if (cb.checked) state.cards.selected.add(id); else state.cards.selected.delete(id);
        const c = $('#bulkCount'); if (c) { c.textContent = '已选 ' + state.cards.selected.size + ' 项'; c.className = 'badge ' + (state.cards.selected.size ? 'on' : ''); }
        const none = document.querySelector('[data-act="card-select-none"]'); if (none) none.disabled = !state.cards.selected.size;
      }));
    }
    if (tab === 'link-monitor') {
      const s = $('#linkSearch'); if (s) { let t = null; s.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { state.linkFilter = s.value; renderOverview(); }, 180); }); }
    }
    if (tab === 'server') {
      const iv = $('#srvInterval'); if (iv) iv.addEventListener('change', () => { let n = Number(iv.value); if (!(n >= 3)) n = 3; if (n > 600) n = 600; state.srvInterval = n; if (!state.srvPaused) { if (state.srvTimer) clearTimeout(state.srvTimer); state.srvTimer = setTimeout(loadServer, n * 1000); } render(); });
    }
  }
  async function uploadImage(file, uploadUrl) {
    if (!file) return null;
    if (file.size > 8 * 1024 * 1024) { toast('图片超过 8MB，请先压缩', 'warn'); return null; }
    const fd = new FormData(); fd.append('file', file);
    const res = await fetch(uploadUrl || '/api/upload-image', { method: 'POST', headers: { 'X-Admin-Token': state.token }, body: fd });
    if (res.status === 401) { doLogout(true); return null; }
    let obj = {}; try { obj = await res.json(); } catch (e) { /* ignore */ }
    if (!res.ok || !obj.url) { toast('上传失败：' + (obj.error || ('HTTP ' + res.status)), 'warn'); return null; }
    return obj.url;
  }

  function blankCardEntry(category) {
    return { id: genId('card'), kind: 'material', installType: 'material', group: '素材', name: '新素材', version: 'v1.0', category: category || '图片素材', genre: '', updated: today(), downloads: 0, url: '', code: '', desc: '', cover: '', tags: [] };
  }

  /* ================= actions ================= */
  async function handleAct(act, el, e) {
    if (el && el.disabled) return;
    if (act === 'logout') { doLogout(false); return; }
    if (act === 'invite-refresh') { await loadInvite(); toast('邀请数据已刷新', 'ok'); return; }
    if (act === 'invite-app') { state.inviteApp = el.getAttribute('data-app') || 'all'; render(); return; }
    if (act === 'signin-app') { state.signinApp = el.getAttribute('data-app') || 'all'; render(); return; }
    if (act === 'invite-pick') {
      const c = el.getAttribute('data-code') || '';
      const a = el.getAttribute('data-app') || '';
      const inp = $('#inviteGrantCode'); if (inp) { inp.value = c; inp.focus(); }
      const appSel = $('#inviteGrantApp'); if (appSel && a && Array.from(appSel.options).some((o) => o.value === a)) appSel.value = a;
      toast('已填入 ' + c + (a ? '（' + ({ balance: 'DIY余额', earn: 'DIY收益', diyfuye: 'DIY副业', diyai: 'DIY-AI', eryuanpuzi: '二元铺子' }[a] || a) + '）' : '') + '，填天数后点确认', 'ok');
      return;
    }
    if (act === 'diy-page-preview' || act === 'diy-page-open' || act === 'diy-page-copy' || act === 'diy-page-edit') {
      const idx = el.getAttribute('data-idx') || '0';
      if (act === 'diy-page-edit') { window.open(DIY_MGR_URL + '#page-' + (Number(idx) + 1), '_blank', 'noopener'); return; }
      const url = diyPageUrl(idx, el);
      if (!url) { toast('先填页面地址再操作', 'warn'); return; }
      if (act === 'diy-page-open') { window.open(url, '_blank', 'noopener'); return; }
      if (act === 'diy-page-copy') { const ok = await copyText(url); toast(ok ? '已复制页面地址' : '复制失败，请手动选中地址', ok ? 'ok' : 'warn'); return; }
      const t = (idx === '0' ? '页面一 · 行情' : '页面二 · 副业');
      openPagePreview(url, t);
      return;
    }
    if (act === 'invite-grant') {
      const codeInp = $('#inviteGrantCode'); const dayInp = $('#inviteGrantDays'); const appInp = $('#inviteGrantApp');
      const code = String((codeInp && codeInp.value) || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const days = Number((dayInp && dayInp.value) || 0);
      const app = String((appInp && appInp.value) || '');
      if (code.length !== 8) { toast('邀请码应为 8 位字母数字', 'warn'); return; }
      if (!Number.isInteger(days) || days === 0 || Math.abs(days) > 3650) { toast('天数需为 -3650 ~ 3650 之间的非零整数', 'warn'); return; }
      if (!confirm((days > 0 ? '给 ' + code + ' 补 ' + days + ' 天' : '从 ' + code + ' 扣回 ' + (-days) + ' 天') + '免广告时长？')) return;
      try {
        const r = await api('/api/invite/admin/grant', { method: 'POST', body: { code, days, app } });
        if (!r.ok || !(r.data && r.data.ok)) throw new Error((r.data && (r.data.message || r.data.error)) || ('HTTP ' + r.status));
        toast((r.data && r.data.message || '已处理') + '，当前共 ' + r.data.bonusDays + ' 天', 'ok');
        await loadInvite();
      } catch (e) { toast('补天数失败：' + (e.message || '接口异常'), 'warn'); }
      return;
    }
    if (act === 'save-meta') { collectMeta(); await saveConfig('基础设置已保存'); return; }
    if (act === 'img-clear') { const k = el.getAttribute('data-key'); state.config.images[k] = ''; const inp = $('[data-imgurl="' + k + '"]'); if (inp) inp.value = ''; const im = $('#imgPrev-' + k); if (im) im.src = '/icon-192.png'; toast('已清空地址，记得保存', 'ok'); return; }
    if (act === 'mfill-clear') { const slot = el.getAttribute('data-slot'); const inp = $('[data-mfill="' + slot + '.image"]'); if (inp) inp.value = ''; const im = $('#mfillPrev-' + slot); if (im) { im.src = '/icon-192.png'; updateAdImageMeta(im); } toast('已清空直客素材图，记得点「保存手机端广告」', 'ok'); return; }
    if (act === 'save-copy') { collectSiteFields(); await saveConfig(state.tab === 'copy-home' ? '首页文案已保存' : '页面文案已保存'); return; }
    if (act === 'feat-add') { collectFeatures(); const arr = state.config.site.features; arr.push({ id: genId('feature'), visual: '', icon: 'spark', image: '', num: String(arr.length + 1).padStart(2, '0'), kicker: 'FEATURE', title: '新功能', short: '一句话说明', tags: [], long: ['功能说明第一段。'], bullets: [] }); await saveConfig('已新增功能'); render(); return; }
    if (act === 'feat-del') { collectFeatures(); const i = Number(el.dataset.i); if (!confirm('删除这个功能模块？')) return; state.config.site.features.splice(i, 1); await saveConfig('已删除功能'); render(); return; }
    if (act === 'feat-up' || act === 'feat-down') { collectFeatures(); const i = Number(el.dataset.i); const j = act === 'feat-up' ? i - 1 : i + 1; const arr = state.config.site.features; if (j < 0 || j >= arr.length) return; const t = arr[i]; arr[i] = arr[j]; arr[j] = t; await saveConfig('已调整顺序'); render(); return; }
    if (act === 'save-features') { collectFeatures(); await saveConfig('功能介绍已保存'); return; }
    if (act === 'card-search') { const q = $('#cardQ'); state.cards.q = q ? q.value.trim() : ''; state.cards.page = 1; render(); return; }
    if (act === 'card-clear') { state.cards.q = ''; state.cards.cat = 'all'; state.cards.page = 1; render(); return; }
    if (act === 'card-page') { state.cards.page = Math.max(1, Number(el.dataset.page) || 1); render(); return; }
    if (act === 'card-save') { collectCards(); await saveConfig('素材已保存'); render(); return; }
    if (act === 'card-types') { state.cards.showTypes = !state.cards.showTypes; render(); return; }
    if (act === 'card-select-page') { const st=(state.cards.page-1)*state.cards.size; filteredCards().slice(st, st+state.cards.size).forEach((r) => state.cards.selected.add(String(r.id))); render(); return; }
    if (act === 'card-select-all') { filteredCards().forEach((r) => state.cards.selected.add(String(r.id))); render(); return; }
    if (act === 'card-select-none') { state.cards.selected.clear(); render(); return; }
    if (act === 'card-type-pick') { state.cards.cat = el.getAttribute('data-cat') || 'all'; state.cards.page = 1; state.cards.showTypes = false; render(); return; }
    if (act === 'card-type-rename') {
      collectCards();
      const old = el.getAttribute('data-old');
      const row = Array.from(document.querySelectorAll('.type-row')).find((r) => r.getAttribute('data-type-old') === old);
      const inp = row ? row.querySelector('[data-type-input]') : null;
      const nn = inp ? inp.value.trim() : '';
      if (!nn) { toast('类型名不能为空', 'warn'); return; }
      if (nn === old) { toast('类型名没有变化'); return; }
      const mods = state.config.registry.filter((r) => isMaterialCard(r));
      const targets = mods.filter((r) => String(r.category || '其他') === old);
      if (!targets.length) { toast('没有找到该类型的素材', 'warn'); return; }
      const exists = new Set(mods.map((r) => String(r.category || '其他')));
      if (exists.has(nn) && !confirm('类型「' + nn + '」已存在，将把 ' + targets.length + ' 项素材合并进去？')) return;
      targets.forEach((r) => { r.category = nn; });
      if (state.cards.cat === old) state.cards.cat = nn;
      await saveConfig('类型已重命名：' + old + ' → ' + nn + '（' + targets.length + ' 项）'); render(); return;
    }
    if (act === 'card-type-del') {
      collectCards();
      const old = el.getAttribute('data-old');
      const targets = state.config.registry.filter((r) => isMaterialCard(r) && String(r.category || '其他') === old);
      if (!targets.length) { toast('没有找到该类型的素材', 'warn'); return; }
      if (!confirm('把类型「' + old + '」下的 ' + targets.length + ' 项素材归入「其他」？不会删除素材和文件。')) return;
      targets.forEach((r) => { r.category = '其他'; });
      if (state.cards.cat === old) state.cards.cat = 'all';
      await saveConfig('类型「' + old + '」的 ' + targets.length + ' 项已归入「其他」'); render(); return;
    }
    if (act === 'card-bulk-cat') {
      collectCards();
      const target = (($('#bulkCat') || {}).value || '').trim();
      const ids = Array.from(state.cards.selected); if (!ids.length) { toast('先勾选要批量处理的素材', 'warn'); return; }
      if (!target) { toast('先填目标类型名（可以是新名字）', 'warn'); return; }
      const set = new Set(ids);
      const targets = state.config.registry.filter((r) => set.has(String(r.id)) && isMaterialCard(r));
      if (!targets.length) { toast('所选素材不存在', 'warn'); return; }
      const mods = state.config.registry.filter((r) => isMaterialCard(r));
      const exists = new Set(mods.map((r) => String(r.category || '其他')));
      if (!exists.has(target) && !confirm('将新建类型「' + target + '」，并把选中的 ' + targets.length + ' 项素材改过去？')) return;
      targets.forEach((r) => { r.category = target; });
      await saveConfig('已把 ' + targets.length + ' 项素材的类型改为「' + target + '」'); render(); return;
    }
    if (act === 'card-bulk-genre') {
      collectCards();
      const target = (($('#bulkGenre') || {}).value || '').trim();
      const ids = Array.from(state.cards.selected); if (!ids.length) { toast('先勾选要批量处理的素材', 'warn'); return; }
      if (!target) { toast('先填目标分辨率子类', 'warn'); return; }
      const set = new Set(ids); let n = 0;
      state.config.registry.forEach((r) => { if (set.has(String(r.id))) { r.genre = target; n++; } });
      if (!n) { toast('所选素材不存在', 'warn'); return; }
      await saveConfig('已把 ' + n + ' 项素材的分辨率子类改为「' + target + '」'); render(); return;
    }
    if (act === 'card-bulk-tags') {
      collectCards();
      const ids = Array.from(state.cards.selected); const tags = list(($('#bulkTags') || {}).value || '');
      const mode = (($('#bulkTagMode') || {}).value || 'add');
      if (!ids.length) { toast('先勾选要批量处理的素材', 'warn'); return; }
      if (!tags.length) { toast('先填标签（逗号分隔）', 'warn'); return; }
      const set = new Set(ids); let n = 0;
      state.config.registry.forEach((r) => {
        if (!set.has(String(r.id))) return;
        let t = Array.isArray(r.tags) ? r.tags.slice() : [];
        if (mode === 'add') { tags.forEach((x) => { if (!t.includes(x)) t.push(x); }); }
        else { t = t.filter((x) => !tags.includes(x)); }
        r.tags = t; n++;
      });
      if (!n) { toast('所选素材不存在', 'warn'); return; }
      await saveConfig('已为 ' + n + ' 项素材' + (mode === 'add' ? '添加' : '移除') + '标签：' + tags.join('、')); render(); return;
    }
    if (act === 'card-bulk-del') {
      collectCards();
      const ids = Array.from(state.cards.selected); const set = new Set(ids);
      const targets = state.config.registry.filter((r) => set.has(String(r.id)));
      if (!targets.length) { toast('先勾选要删除的素材', 'warn'); return; }
      if (!confirm('删除选中的 ' + targets.length + ' 项素材？只从在线库移除，不删网盘与封面文件。')) return;
      state.config.registry = state.config.registry.filter((r) => !set.has(String(r.id)));
      state.cards.selected.clear();
      await saveConfig('已删除 ' + targets.length + ' 项素材'); render(); return;
    }
    if (act === 'card-add') { collectCards(); const id = genId('card'); state.config.registry.unshift({ id, kind: 'material', installType: 'material', group: '素材', name: '新素材', version: 'v1.0', category: state.cards.cat !== 'all' ? state.cards.cat : '图片素材', genre: '', updated: today(), downloads: 0, url: '', code: '', desc: '一句话说明', cover: '', tags: [] }); state.cards.q = ''; state.cards.page = 1; await saveConfig('已新增素材（记得补网盘链接、提取码与封面）'); render(); return; }
    if (act === 'card-del') { collectCards(); const id = el.getAttribute('data-id'); if (!confirm('删除素材「' + id + '」？只从在线库移除，不删网盘与封面文件。')) return; const i = state.config.registry.findIndex((x) => String(x.id) === String(id)); if (i >= 0) state.config.registry.splice(i, 1); state.cards.selected.delete(String(id)); await saveConfig('已删除素材'); render(); return; }
    if (act === 'card-cat') { state.cards.cat = el.getAttribute('data-card-cat') || 'all'; state.cards.page = 1; render(); return; }
    if (act === 'nav-addcat') { collectNav(); state.config.nav.push({ cat: '新分类', items: [] }); await saveConfig('已新增分类'); render(); return; }
    if (act === 'nav-delcat') { collectNav(); const i = Number(el.dataset.i); if (!confirm('删除分类「' + (state.config.nav[i] || {}).cat + '」及其站点？')) return; state.config.nav.splice(i, 1); await saveConfig('已删除分类'); render(); return; }
    if (act === 'nav-upcat' || act === 'nav-downcat') { collectNav(); const i = Number(el.dataset.i); const j = act === 'nav-upcat' ? i - 1 : i + 1; if (j < 0 || j >= state.config.nav.length) return; const a = state.config.nav; const t = a[i]; a[i] = a[j]; a[j] = t; await saveConfig('已调整分类顺序'); render(); return; }
    if (act === 'nav-additem') { collectNav(); const i = Number(el.dataset.i); const cat = state.config.nav[i]; if (!cat) return; cat.items.push({ name: '新站点', url: 'https://', desc: '', tag: '' }); await saveConfig('已添加站点'); render(); return; }
    if (act === 'nav-delitem') { collectNav(); const i = Number(el.dataset.i), j = Number(el.dataset.j); if (state.config.nav[i]) state.config.nav[i].items.splice(j, 1); await saveConfig('已删除站点'); render(); return; }
    if (act === 'nav-upitem' || act === 'nav-downitem') { collectNav(); const i = Number(el.dataset.i), j = Number(el.dataset.j); const k = act === 'nav-upitem' ? j - 1 : j + 1; const items = state.config.nav[i] && state.config.nav[i].items; if (!items || k < 0 || k >= items.length) return; const t = items[j]; items[j] = items[k]; items[k] = t; await saveConfig('已调整站点顺序'); render(); return; }
    if (act === 'save-nav') { collectNav(); await saveConfig('导航已保存'); render(); return; }
    if (act === 'disc-add') { collectDiscover(); state.config.discover.push({ id: genId('disc'), title: '新文章', excerpt: '', cover: '', file: '', fileName: '', fileSize: 0, date: today(), category: '调研', author: 'WASABI LAB', tags: [], body: '', pinned: false, draft: true }); await saveConfig('已新增文章（默认草稿，记得补正文与封面）'); render(); return; }
    if (act === 'disc-del') { collectDiscover(); const i = Number(el.dataset.i); if (!confirm('删除这篇文章？')) return; state.config.discover.splice(i, 1); await saveConfig('已删除文章'); render(); return; }
    if (act === 'disc-up' || act === 'disc-down') { collectDiscover(); const i = Number(el.dataset.i); const j = act === 'disc-up' ? i - 1 : i + 1; const arr = state.config.discover; if (j < 0 || j >= arr.length) return; const t = arr[i]; arr[i] = arr[j]; arr[j] = t; await saveConfig('已调整文章顺序'); render(); return; }
    if (act === 'save-discover') { collectDiscover(); await saveConfig('发现文章已保存'); render(); return; }
    if (act === 'dl-add') { collectDownloads(); state.config.downloads.push({ id: genId('dl'), status: 'off', name: '新下载条目', platform: '跨平台', version: 'v0.1', size: '', sha: '', sha256: '', url: '#', note: '', hint: '', downloads: 0 }); await saveConfig('已新增下载条目'); render(); return; }
    if (act === 'dl-del') { collectDownloads(); const i = Number(el.dataset.i); if (!confirm('删除这个下载条目？')) return; state.config.downloads.splice(i, 1); await saveConfig('已删除下载条目'); render(); return; }
    if (act === 'dl-toggle') { collectDownloads(); const d = state.config.downloads[Number(el.dataset.i)]; if (d) d.status = d.status === 'on' ? 'off' : 'on'; await saveConfig('已切换上架状态'); render(); return; }
    if (act === 'dl-addvar') { collectDownloads(); const d = state.config.downloads[Number(el.dataset.i)]; if (d) { d.variants = d.variants || []; d.variants.push({ key: genId('v'), label: '新子包', platform: '', ext: '', version: '', size: '', sha: '', url: '' }); } await saveConfig('已添加子包'); render(); return; }
    if (act === 'dl-delvar') { collectDownloads(); const d = state.config.downloads[Number(el.dataset.i)]; const k = el.getAttribute('data-vkey'); if (d && d.variants) d.variants = d.variants.filter((v, j) => String(v.key || ('v' + j)) !== String(k)); await saveConfig('已删除子包'); render(); return; }
    if (act === 'save-downloads') { collectDownloads(); await saveConfig('下载条目已保存'); render(); return; }
    if (act === 'save-mobile-app') { collectMobileApp(); collectMobileApps(); await saveConfig('手机端信息已保存'); render(); return; }
    if (act === 'save-moli-apps') {
      collectMoli();
      for (const key of ['balance', 'earn']) {
        const sp = ((state.config.moliApps[key] || {}).splash) || {};
        if (moliModeOf(sp) === 'direct' && !moliDirectUrlOk(sp.direct && sp.direct.url)) {
          toast((MOLI_APP_NAMES[key] || key) + ' 选择直链开屏时，请填写有效的 https:// 直链地址', 'warn');
          return;
        }
      }
      await saveConfig('余额 / 收益配置已保存'); render(); return;
    }
    if (act === 'moli-addlink' || act === 'moli-dellink') {
      collectMoli();
      const key = el.getAttribute('data-app') || 'balance';
      const app = state.config.moliApps[key] || moliDefaults(key);
      app.author = app.author || {}; app.author.links = Array.isArray(app.author.links) ? app.author.links : [];
      if (act === 'moli-addlink') app.author.links.push({ label: '新链接', value: '', url: '' });
      else { const i = Number(el.dataset.i); if (i >= 0 && i < app.author.links.length) app.author.links.splice(i, 1); }
      state.config.moliApps[key] = app;
      render();
      toast(act === 'moli-addlink' ? '已添加相关链接，记得点「保存余额 / 收益配置」' : '已移除相关链接，记得点「保存余额 / 收益配置」', 'ok');
      return;
    }
    if (act === 'pb-regen-secret') {
      const arr = new Uint8Array(24); crypto.getRandomValues(arr);
      const secret = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
      const inp = $('[data-ur="pbSecret"]'); if (inp) inp.value = secret;
      toast('已生成 48 位 hex 新密钥，点「保存手机端广告」后写入服务器并回显；记得同步给广告对对端', 'ok');
      return;
    }
    if (act === 'pb-copy') {
      const which = el.getAttribute('data-pb-copy');
      let txt = '';
      if (which === 'tpl-get') { const n = $('#pbTplGet'); txt = n ? n.textContent : pbBuildTemplates(pbAdminOrigin()).get; }
      else if (which === 'tpl-post') { const n = $('#pbTplPost'); txt = n ? n.textContent : pbBuildTemplates(pbAdminOrigin()).post; }
      else if (which === 'tpl-hdr') { const n = $('#pbTplHdr'); txt = n ? n.textContent : pbBuildTemplates(pbAdminOrigin()).headers; }
      else if (which === 'ex') { txt = pbExLast || ''; if (!txt) { toast('先点「生成签名示例」再复制', 'warn'); return; } }
      if (!txt) { toast('没有可复制的内容', 'warn'); return; }
      const ok = await copyText(txt);
      toast(ok ? '已复制到剪贴板' : '复制失败，请手动选择文本复制', ok ? 'ok' : 'warn');
      return;
    }
    if (act === 'pb-make-example') {
      const sinp = $('[data-ur="pbSecret"]'); const secret = sinp ? String(sinp.value || '').trim() : '';
      if (!secret) { toast('先填写或生成签名密钥，再生成签名示例', 'warn'); return; }
      if (!/^[0-9a-fA-F]{32,128}$/.test(secret)) { toast('签名密钥需为 32-128 位 hex 字符', 'warn'); return; }
      const clickId = String(($('#pbExClick') || {}).value || '').trim() || 'demo-click-id-001';
      const ev = ($('#pbExEvent') || {}).value === 'banner' ? 'banner' : 'reward';
      const valRaw = String(($('#pbExValue') || {}).value || '0.01').trim();
      if (!/^\d+(\.\d+)?$/.test(valRaw)) { toast('value 需为非负数字（按两位小数参与签名）', 'warn'); return; }
      const tsInp = $('#pbExTs'); let ts = tsInp ? String(tsInp.value || '').trim() : '';
      if (!ts) { ts = String(Math.floor(Date.now() / 1000)); if (tsInp) tsInp.value = ts; }
      if (!/^\d{9,12}$/.test(ts)) { toast('ts 需为 Unix 秒（10 位数字），留空则用当前时间', 'warn'); return; }
      const pre = $('#pbExOut');
      const canon = pbCanonical(clickId, ev, valRaw, ts);
      pbSign(secret, canon).then((sig) => {
        const ex = pbBuildExamples(pbAdminOrigin(), clickId, ev, valRaw, ts, sig);
        pbExLast = ex.get;
        if (pre) pre.textContent = 'canonical: ' + ex.canonical + '\n\nGET（query 携带 ts/sig）:\n' + ex.get + '\n\nPOST body:\n' + ex.post + '\n\n请求头方式（X-Ad-Ts / X-Ad-Sig，头优先）:\n' + ex.headerUrl + '\nX-Ad-Ts: ' + ex.headerTs + '\nX-Ad-Sig: ' + ex.headerSig + '\n\ncurl:\n' + ex.curl;
        toast('已生成签名示例（ts±600 秒内有效）', 'ok');
      }, () => {
        if (pre) pre.textContent = '当前页面环境不支持 Web Crypto（需 https 或 localhost），无法本地生成示例；请按上方规则在服务端计算签名。';
        toast('当前环境不支持 Web Crypto，无法本地生成签名示例', 'warn');
      });
      return;
    }
    if (act === 'save-mobile-ads') { collectMobileAds(); if (!(await saveConfig('手机端广告已保存'))) return; await loadConfig(); const m = state.config.mobileAds || {}; const rw = m.reward || {}, sg = m.signin || {}; const p = Object.assign({}, state.policy || {}, { adRewardMinutes: rw.grantMinutes, failCooldownMinutes: 0, dailyFreeMinutes: sg.rewardMinutes }); try { const r = await api('/api/link-policy', { method: 'POST', body: p }); if (!r.ok || (r.data && r.data.ok === false)) toast('广告已保存；信令策略同步失败：' + ((r.data && r.data.error) || ('HTTP ' + r.status)), 'warn'); else toast('手机端广告与信令策略已同步', 'ok'); } catch (err) { toast('广告已保存；信令策略同步失败：' + (err.message || err), 'warn'); } render(); return; }
    if (act === 'reset-mobile-ads') { if (!confirm('恢复手机端广告默认策略？广告位/应用 ID/直客素材会清空，填充方式恢复 SDK，保留披露等未知字段。')) return; const old = state.config.mobileAds || {}; state.config.mobileAds = Object.assign({}, old, { enabled: true, appId: '', fillMode: 'sdk', directFill: { banner: { image: '', title: '', subtitle: '', buttonText: '', url: '' }, reward: { image: '', title: '', subtitle: '', buttonText: '', url: '' } }, reward: { enabled: true, watchSeconds: 8, grantMinutes: 60, successCooldownSeconds: 60, failCooldownSeconds: 5, failGrantAfter: 2, failGrantBelowMinutes: 10, failGrantMinutes: 60 }, feed: { enabled: true, refreshSeconds: 60 }, signin: { enabled: true, rewardMinutes: 30 }, postback: { requireSig: true, secret: '' }, version: Number(old.version || 1) + 1, updatedAt: new Date().toISOString() }); delete state.config.mobileAds.rewardId; delete state.config.mobileAds.rewardBackupId; if (!(await saveConfig('已恢复默认手机广告策略'))) return; await loadConfig(); render(); return; }
    if (act === 'save-screenrec-ads') { collectScreenrecAds(); await saveConfig('录屏工作台广告已保存'); render(); return; }
    if (act === 'reset-screenrec-ads') { if (!confirm('清空并关闭录屏工作台广告？')) return; const old = state.config.screenrecAds || {}; state.config.screenrecAds = { enabled: false, label: '赞助', text: '', url: '', version: Number(old.version || 1) + 1, updatedAt: new Date().toISOString() }; await saveConfig('已清空录屏工作台广告'); render(); return; }
    if (act === 'save-loader-ads') { collectLoaderAds(); await saveConfig('装载器广告已保存'); render(); return; }
    if (act === 'save-image-ads') { collectImageAds(); collectAdMaster(); await saveConfig('统一图片广告已保存'); render(); return; }
    if (act === 'save-sync-splash-ad') { collectSyncSplash(); await saveConfig('同步端开屏广告已保存'); render(); return; }
    if (act === 'reset-sync-splash-ad') { if (!confirm('清空并关闭同步端开屏广告？')) return; const old = state.config.syncSplashAd || {}; state.config.syncSplashAd = { enabled: false, mode: 'image', image: '', url: '', title: '', buttonText: '查看详情', durationSeconds: 5, closeButton: true, version: Number(old.version || 1) + 1, updatedAt: new Date().toISOString() }; await saveConfig('已清空同步端开屏广告'); render(); return; }
    if (act === 'ssa-clear') { const inp = document.querySelector('[data-ssa="image"]'); if (inp) inp.value = ''; const im = $('#ssaPrev'); if (im) im.src = '/icon-192.png'; toast('已清空开屏图，记得点「保存同步端开屏广告」', 'warn'); return; }
    if (act === 'reset-image-ads') { if (!confirm('清空统一图片广告（3D/装载器/录屏/变音）？全站总开关保留。')) return; state.config.imageAds = emptyImageAds(); await saveConfig('已清空统一图片广告'); render(); return; }
    if (act === 'iad-clear') { const slot = el.getAttribute('data-slot'), idx = el.getAttribute('data-index'); const inp = document.querySelector('[data-iad-slot="' + slot + '"][data-iad-index="' + idx + '"][data-iad-field="image"]'); if (inp) inp.value = ''; const im = document.getElementById('iadPrev-' + slot + '-' + idx); if (im) { im.src = '/icon-192.png'; updateAdImageMeta(im); } return; }
    if (act === 'iad-add') { collectImageAds(); const key = el.getAttribute('data-slot'); const s = state.config.imageAds && state.config.imageAds.slots && state.config.imageAds.slots[key]; if (s) { s.slides = Array.isArray(s.slides) ? s.slides : []; if (s.slides.length < 6) s.slides.push({ image: '', url: '', title: '', width: 0, height: 0, aspectRatio: '' }); } render(); return; }
    if (act === 'reset-loader-ads') { if (!confirm('恢复装载器广告默认？')) return; const old = state.config.loaderAds || {}; state.config.loaderAds = Object.assign({}, old, { enabled: true, mode: 'one', slots: [{ text: '', url: '', webUrl: '' }], sdk: { enabled: false, sdk: 'dsh', sdkVersion: '', appId: '', initClass: '', sdkUrl: '', adUnitIdA: '', adUnitIdB: '', testMode: false }, version: Number(old.version || 1) + 1, updatedAt: new Date().toISOString() }); delete state.config.loaderAds.sdkB; await saveConfig('已恢复默认装载器广告'); render(); return; }
    if (act === 'ads-fold-all' || act === 'ads-fold-none') {
      const open = act === 'ads-fold-all';
      const scope = (el && el.closest && el.closest('.panel')) || document;
      scope.querySelectorAll('details[data-adfold]').forEach((d) => { d.open = open; });
      adFoldPersist();
      return;
    }
    if (act === 'ad-stats-refresh') { loadAdStats(); return; }
    if (act === 'signin-refresh') { loadSignin(); loadAdminSignin(); return; }
    if (act === 'link-add-ep') { collectLinkSettings(); state.config.linkEndpoints.endpoints.push({ id: 'l' + ((state.config.linkEndpoints.endpoints || []).length + 1), name: '信令 ' + ((state.config.linkEndpoints.endpoints || []).length + 1), url: 'wss://' }); await saveConfig('已添加接入点'); render(); return; }
    if (act === 'link-del-ep') { collectLinkSettings(); const i = Number(el.dataset.i); state.config.linkEndpoints.endpoints.splice(i, 1); await saveConfig('已删除接入点'); render(); return; }
    if (act === 'link-save') { collectLinkSettings(); await saveConfig('信令接入点与 STUN 已保存'); render(); return; }
    if (act === 'link-save-policy') { const p = {}, d = $('#polDailyLimit'), f = $('#polFailGrant'); if (d) p.dailyLimitMinutes = Number(d.value) || 0; if (f) p.failGrantMinutes = Number(f.value) || 0; const m = state.config.mobileAds || {}, rw = m.reward || {}, sg = m.signin || {}; Object.assign(p, { adRewardMinutes: rw.grantMinutes != null ? rw.grantMinutes : 0, failCooldownMinutes: 0, dailyFreeMinutes: sg.rewardMinutes != null ? sg.rewardMinutes : 0 }); try { const r = await api('/api/link-policy', { method: 'POST', body: p }); if (!r.ok || (r.data && r.data.ok === false)) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status)); toast('信令策略已保存', 'ok'); loadPolicy(); } catch (err) { toast('信令策略保存失败：' + (err.message || err), 'warn'); } return; }
    if (act === 'link-copy-json') { const ta = $('#linkJson'); const txt = ta ? ta.value : linkJSON(); try { await navigator.clipboard.writeText(txt); toast('接入 JSON 已复制', 'ok'); } catch (err) { if (ta) { ta.select(); try { document.execCommand('copy'); toast('接入 JSON 已复制', 'ok'); } catch (e2) { toast('复制失败，请手动选择文本复制', 'warn'); } } } return; }
    if (act === 'link-health') { loadHealth(); return; }
    if (act === 'monitor-refresh') { loadOverview(); loadLinkDaily(); return; }
    if (act === 'monitor-clear') { state.linkFilter = ''; const s = $('#linkSearch'); if (s) s.value = ''; renderOverview(); return; }
    if (act === 'monitor-server') { const target = el.getAttribute('data-target'), action = el.getAttribute('data-action'); const label = target === 'primary' ? '主信令' : '备用信令'; if (action === 'stop' && !confirm('停止' + label + '？会断开该信令上的所有房间；后台仍可用，可再启动。')) return; if (action === 'restart' && !confirm('重启' + label + '？在线连接会短暂断开。')) return; try { toast('正在' + (action === 'stop' ? '停止' : action === 'start' ? '启动' : '重启') + label + '…', 'ok'); const r = await api('/api/link/server-control', { method: 'POST', body: { target, action } }); if (!r.ok || (r.data && r.data.ok === false)) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status)); toast(label + '已' + (action === 'stop' ? '停止' : action === 'start' ? '启动' : '重启'), 'ok'); await loadOverview(); } catch (err) { toast('操作失败：' + (err.message || err), 'warn'); } return; }
    if (act === 'monitor-close-room') { const target = el.getAttribute('data-target'), room = el.getAttribute('data-room'); const label = target === 'primary' ? '主信令' : '备用信令'; if (!confirm('关闭' + label + '的房间 ' + room + '？该房间连接会全部断开，120 秒内不能重新加入。')) return; try { const r = await api('/api/link/room-close', { method: 'POST', body: { target, room, seconds: 120 } }); if (!r.ok || (r.data && r.data.ok === false)) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status)); toast('房间已关闭，断开 ' + ((r.data && r.data.closedPeers) || 0) + ' 个连接', 'ok'); await loadOverview(); } catch (err) { toast('关闭失败：' + (err.message || err), 'warn'); } return; }
    if (act === 'backup-refresh') { loadBackup(); return; }
    if (act === 'backup-control') { const action = el.getAttribute('data-backup-action') || 'status'; if (action === 'stop' && !confirm('停止备用信令？')) return; if (action === 'restart' && !confirm('重启备用信令？会先同步票据快照。')) return; if (action === 'start' && !confirm('启动备用信令？会先同步票据快照。')) return; if (action === 'logs') { try { const r = await api('/api/backup-link/control', { method: 'POST', body: { action: 'logs' } }); const ta = $('#backupLogs'); if (ta) ta.value = (r.data && (r.data.logs || r.data.output || r.data.stdout)) || JSON.stringify(r.data || {}, null, 2); } catch (err) { toast('读取日志失败：' + (err.message || err), 'warn'); } return; } try { toast('正在' + (action === 'stop' ? '停止' : action === 'start' ? '启动' : '重启') + '备用信令…', 'ok'); const r = await api('/api/backup-link/control', { method: 'POST', body: { action } }); if (!r.ok || (r.data && r.data.ok === false)) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status)); toast('操作完成', 'ok'); await loadBackup(); } catch (err) { toast('操作失败：' + (err.message || err), 'warn'); } return; }
    if (act === 'srv-refresh') { await loadServer(); return; }
    if (act === 'srv-pause') { state.srvPaused = !state.srvPaused; if (state.srvPaused && state.srvTimer) { clearTimeout(state.srvTimer); state.srvTimer = null; } if (!state.srvPaused) loadServer(); render(); return; }
    if (act === 'data-load') { const ta = $('#dataJson'); if (ta) ta.value = JSON.stringify(state.config, null, 1); toast('已载入当前配置', 'ok'); return; }
    if (act === 'data-apply') { const ta = $('#dataJson'); if (!ta || !ta.value.trim()) { toast('先载入或粘贴 JSON', 'warn'); return; } let obj; try { obj = JSON.parse(ta.value); } catch (err) { toast('JSON 解析失败：' + err.message, 'warn'); return; } if (!obj || typeof obj !== 'object' || !obj.meta) { toast('配置缺少 meta，拒绝应用', 'warn'); return; } if (!confirm('用编辑区 JSON 替换当前整份配置并保存？')) return; state.config = normalizeConfig(obj); await saveConfig('配置已应用'); render(); return; }
    if (act === 'data-export') { const blob = new Blob([JSON.stringify(state.config, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'diyai-site-' + today() + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('已下载配置', 'ok'); return; }
    if (act === 'data-reset-preview') { if (!state.preview) { toast('仅预览模式可重置', 'warn'); return; } if (!confirm('清除本地预览的所有修改，恢复到初始快照？线上不受影响。')) return; try { const r = await fetch('/__preview/reset', { method: 'POST' }); if (!r.ok) throw new Error('HTTP ' + r.status); await loadConfig(); render(); toast('预览已恢复初始数据', 'ok'); } catch (err) { toast('重置失败：' + (err.message || err), 'warn'); } return; }
  }

  /* ================= events ================= */
  function initGlobal() {
    $('#loginForm').addEventListener('submit', (e) => { e.preventDefault(); login($('#adminPwd').value.trim()); });
    $('#btnLogout').addEventListener('click', () => doLogout(false));
    $('#sideLogout').addEventListener('click', () => doLogout(false));
    const reloadConfig = async () => { if (!state.token) return; const ok = await loadConfig(); if (ok) { render(); toast('配置已刷新', 'ok'); } else toast('刷新失败', 'warn'); };
    $('#btnReload').addEventListener('click', reloadConfig);
    const sideReload = $('#sideReload'); if (sideReload) sideReload.addEventListener('click', reloadConfig);
    $('#menuToggle').addEventListener('click', () => { $('#adminApp').classList.toggle('side-open'); });
    $('#sideScrim').addEventListener('click', () => $('#adminApp').classList.remove('side-open'));
    window.addEventListener('hashchange', () => { if (!state.token || !state.config) return; const m = location.hash.match(/^#\/([a-z-]+)/); state.tab = m && TITLES[m[1]] ? m[1] : 'site'; render(); });
    document.addEventListener('toggle', (e) => { const d = e.target; if (d && d.matches && d.matches('details[data-adfold]')) adFoldPersist(); }, true);
    document.addEventListener('load', (e) => { const t = e.target; if (t && t.matches && t.matches('img[data-admeta]')) updateAdImageMeta(t); }, true);
    document.addEventListener('error', (e) => { const t = e.target; if (t && t.matches && t.matches('img[data-admeta]')) { const el = document.getElementById(t.getAttribute('data-admeta')); if (el) el.textContent = '图片尺寸：加载失败'; } }, true);
    document.addEventListener('input', (e) => { const t = e.target; if (!t || !t.matches) return; if (t.matches('[data-iad-slot][data-iad-field="image"]')) { const slot = t.getAttribute('data-iad-slot'), idx = t.getAttribute('data-iad-index'); const im = document.getElementById('iadPrev-' + slot + '-' + idx); if (im) { im.src = String(t.value || '').trim() || '/icon-192.png'; updateAdImageMeta(im); } } });
    document.addEventListener('input', (e) => { const t = e.target; if (t && t.matches && t.matches('[data-ssa="image"]')) { const im = $('#ssaPrev'); if (im) { im.src = String(t.value || '').trim() || '/icon-192.png'; updateAdImageMeta(im); } } });
    document.addEventListener('change', (e) => { const t = e.target; if (t && t.matches && t.matches('[data-admaster="enabled"]')) collectAdMaster(); });
    document.addEventListener('input', (e) => { const t = e.target; if (t && t.matches && (t.matches('#mfillFields input') || t.matches('[data-ur="watchSeconds"]') || t.matches('[data-ur="grantMinutes"]') || t.matches('[data-ur="failGrantAfter"]') || t.matches('[data-ur="failGrantBelowMinutes"]') || t.matches('[data-ur="failGrantMinutes"]') || t.matches('[data-ur="signinRewardMinutes"]') || t.matches('[data-ua="appId"]'))) syncAdFoldStatus(); });
    document.addEventListener('click', async (e) => {
      const el = e.target.closest('[data-act]');
      if (el) { e.preventDefault(); try { await handleAct(el.getAttribute('data-act'), el, e); } catch (err) { toast('操作失败：' + (err.message || err), 'warn'); } return; }
      const cat = e.target.closest('[data-card-cat]');
      if (cat) { state.cards.cat = cat.getAttribute('data-card-cat') || 'all'; state.cards.page = 1; render(); }
    });
    document.addEventListener('change', async (e) => {
      const t = e.target;
      if (t.matches && t.matches('[data-upload-img]')) {
        const key = t.getAttribute('data-upload-img'); const url = await uploadImage(t.files && t.files[0]);
        if (url) { state.config.images[key] = url; const inp = $('[data-imgurl="' + key + '"]'); if (inp) inp.value = url; const im = $('#imgPrev-' + key); if (im) im.src = url; toast('图片已上传，点保存生效', 'ok'); }
        t.value = '';
      } else if (t.matches && t.matches('[data-upload-cover]')) {
        const id = t.getAttribute('data-upload-cover'); const url = await uploadImage(t.files && t.files[0]);
        if (url) { const item = state.config.registry.find((x) => String(x.id) === String(id)); if (item) item.cover = url; const card = t.closest('.reg-card'); if (card) { const inp = card.querySelector('[data-rk="cover"]'); if (inp) inp.value = url; const th = card.querySelector('summary .thumb'); if (th) th.src = url; } toast('封面已上传，点保存生效', 'ok'); }
        t.value = '';
      } else if (t.matches && t.matches('[data-upload-mfill]')) {
        const slot = t.getAttribute('data-upload-mfill'); const url = await uploadImage(t.files && t.files[0]);
        if (url) { const inp = $('[data-mfill="' + slot + '.image"]'); if (inp) inp.value = url; const im = $('#mfillPrev-' + slot); if (im) im.src = url; toast('直客素材图已上传，点「保存手机端广告」生效', 'ok'); }
        t.value = '';
      } else if (t.matches && t.matches('[data-upload-iad]')) {
        const spec = t.getAttribute('data-upload-iad') || ''; const parts = spec.split('|'); const slot = parts[0] || ''; const idx = parts[1] || '0';
        const url = await uploadImage(t.files && t.files[0], '/api/upload-ad-image');
        if (url) { const inp = document.querySelector('[data-iad-slot="' + slot + '"][data-iad-index="' + idx + '"][data-iad-field="image"]'); if (inp) inp.value = url; const im = document.getElementById('iadPrev-' + slot + '-' + idx); if (im) { im.src = url; updateAdImageMeta(im); } toast('图片已上传，点「保存统一图片广告与总开关」生效', 'ok'); }
        t.value = '';
      } else if (t.matches && t.matches('[data-upload-ssa]')) {
        const url = await uploadImage(t.files && t.files[0], '/api/upload-ad-image');
        if (url) { const inp = document.querySelector('[data-ssa="image"]'); if (inp) inp.value = url; const im = $('#ssaPrev'); if (im) { im.src = url; updateAdImageMeta(im); } toast('开屏图已上传，点「保存同步端开屏广告」生效', 'ok'); }
        t.value = '';
      } else if (t.matches && t.matches('[data-ur="fillMode"]')) {
        const isSelf = t.value === 'self';
        const d = document.querySelector('details[data-adfold="ads-direct"]');
        if (d && isSelf) d.open = true;
        syncAdFoldStatus();
        adFoldPersist();
      } else if (t.matches && (t.matches('#mfillFields input') || t.matches('[data-ur="enabled"]') || t.matches('[data-ur="watchSeconds"]') || t.matches('[data-ur="grantMinutes"]') || t.matches('[data-ur="signinEnabled"]') || t.matches('[data-ur="signinRewardMinutes"]') || t.matches('[data-ua="appId"]'))) {
        syncAdFoldStatus();
      } else if (t.matches && t.matches('[data-moli-k="splash.mode"]')) {
        syncMoliMode(t.closest('[data-moli]'));
      } else if (t.matches && t.matches('[data-adstat-days]')) {
        state.adStatsDays = Number(t.value) || 7;
        loadAdStats();
      }
    });
  }
  async function boot() {
    initGlobal();
    state.preview = await isPreview();
    if (!state.preview) { $('#loginNote').textContent = '线上模式：登录后可管理前台内容与手机端运营 / 信令管理 / 服务器监控；保存即生效。'; }
    try {
      const saved = sessionStorage.getItem('diyai.admin.token');
      if (saved) { state.token = saved; if (await loadConfig()) { showApp(); return; } state.token = ''; sessionStorage.removeItem('diyai.admin.token'); }
    } catch (e) { /* ignore */ }
    showLogin();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
