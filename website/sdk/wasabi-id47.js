/**
 * wasabi-id47.js — 4.7 三端共用身份与配对模块（UMD，无依赖）
 *
 * 一份文件同时给：安卓 WebView / 鸿蒙 ArkWeb / PC WebView2。
 * - 设备身份：IndexedDB 存不可导出（extractable:false）P-256 私钥，公钥取 65 字节未压缩点
 * - 设备号：base32_nopad(SHA256(pub65)[:15]) → 24 字符 A-Z2-7（服务端独立复算）
 * - 签名：SHA-256 + ECDSA，输出 64 字节 r||s（P1363），不做 DER
 * - 配对：/link/pair/approve | list | revoke
 * - UI：配对面板（手机端）+ 大字配对码（PC 端）+ 错误码文案
 *
 * 三端签名格式已实测：安卓 WebCrypto / 鸿蒙 ArkWeb / PC CNG 全部 64 字节 r||s。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WasabiId47 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '5.0.0';
  var DB_NAME = 'diyai-id47';
  var DB_VER = 1;
  var STORE = 'kv';
  var KEY_SLOT = 'identity';
  var PAIR_LIMIT = 2;
  // 授权相关 HTTP 请求统一超时 10 秒：超时按网络失败处理，不静默挂起。
  var REQ_TIMEOUT_MS = 10000;
  // 配对/授权接口默认生产环境。本地 link 服务只有在「显式配置 + /link/health 探测可达」时才使用，
  // 绝不再按 location.origin 回落到模拟器内的本地书库服务（127.0.0.1:8766）。
  var PROD_BASE = 'https://jiemoai.work';
  var HEALTH_TIMEOUT_MS = 2500;

  var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

  var ERROR_TEXT = {
    ROOM_NOT_FOUND: '房间不存在或已过期，请让房主重新创建',
    BAD_KEY: '房间 key 不正确，请核对后重试',
    KEY_REQUIRED: '加入房间需要填写房间 key',
    KEY_INVALID: '房间 key 需为 4-32 位字母或数字（A-Z、0-9）',
    TRUST_DISABLED: '该功能已停用（当前为房间号 + key 模式）',
    NOT_PAIRED: '这台电脑还没有被任何手机授权',
    PAIR_EXPIRED: '配对码已过期，电脑会自动换一个新码',
    PAIR_CONSUMED: '这个配对码已经用过了',
    PAIR_BAD_CODE: '配对码不正确，请对着电脑屏幕重新输入',
    PAIR_LIMIT: '这台手机已经授权了 2 台电脑，请先移除一台',
    ID_INVALID: '设备身份校验失败，请重新绑定手机与电脑后重试',
    BAD_SIG: '身份签名校验失败，请重新打开配对面板后重试',
    NOT_FOUND: '这台电脑已不在你的授权列表中',
    RATE_LIMIT: '操作太频繁，请稍后再试',
    CLIENT_OUTDATED: '客户端版本过旧，需要下载新版本',
    ROOM_FULL: '房间人数已满',
    REPLACED: '这台设备在别处连上了，本端已被顶下线',
    SERVER_NO_CRYPTO: '服务端缺少签名组件，暂时无法连接',
    ROOM_CLOSED: '房间已被关闭',
    NETWORK: '网络不通或请求超时（10 秒），请检查网络后重试',
    IDENTITY: '身份校验未通过，请重新打开面板或重新绑定'
  };

  function errText(code, fallback) {
    if (code === 'BAD_CODE') code = 'PAIR_BAD_CODE';
    return ERROR_TEXT[code] || fallback || ('连接失败：' + code);
  }

  /**
   * 把 approve/list/revoke 的响应归一化成可读错误文案。
   * 区分：身份失效（401/403/BAD_SIG/ID_INVALID）、服务端业务码、网络/超时。
   * res: { status, data, networkError, timedOut }
   */
  function pairErrorText(res, fallback) {
    res = res || {};
    if (res.networkError || res.status === 0) {
      return ERROR_TEXT.NETWORK;
    }
    var d = res.data || {};
    var code = d.code || d.why || '';
    if (res.status === 401 || res.status === 403 || code === 'BAD_SIG' || code === 'ID_INVALID') {
      return ERROR_TEXT.IDENTITY;
    }
    return errText(code, fallback || ('操作失败：' + (code || res.status)));
  }

  /** 是否属于身份/登录态失效（需要提示重新绑定，而不是当作普通网络错误）。 */
  function isIdentityFailure(res) {
    res = res || {};
    var d = res.data || {};
    var code = d.code || d.why || '';
    return res.status === 401 || res.status === 403 || code === 'BAD_SIG' || code === 'ID_INVALID';
  }

  // ---------- 编解码 ----------

  function b64u(bytes) {
    var a = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var s = '';
    for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b32nopad(bytes) {
    var a = bytes, bits = 0, val = 0, out = '';
    for (var i = 0; i < a.length; i++) {
      val = (val << 8) | a[i];
      bits += 8;
      while (bits >= 5) {
        out += B32[(val >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    if (bits > 0) out += B32[(val << (5 - bits)) & 31];
    return out;
  }

  async function sha256(bytes) {
    return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  }

  function randNonce() {
    var a = new Uint8Array(12);
    crypto.getRandomValues(a);
    return b64u(a);
  }

  function nowS() { return Math.floor(Date.now() / 1000); }

  function enc(s) { return new TextEncoder().encode(String(s)); }

  // ---------- IndexedDB ----------

  function openDb() {
    return new Promise(function (res, rej) {
      var rq = indexedDB.open(DB_NAME, DB_VER);
      rq.onupgradeneeded = function () {
        var db = rq.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
    });
  }

  function dbGet(db, key) {
    return new Promise(function (res, rej) {
      var rq = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
    });
  }

  function dbPut(db, key, val) {
    return new Promise(function (res, rej) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(val, key);
      tx.oncomplete = function () { res(true); };
      tx.onerror = function () { rej(tx.error); };
      tx.onabort = function () { rej(tx.error || new Error('abort')); };
    });
  }

  // ---------- 身份 ----------

  var _id = null;

  /**
   * 确保本机身份存在。force=true 时重建（用于"清数据后换新身份"的自测）。
   * 返回 { id, pub, priv }：id 为 24 字符设备号，pub 为 b64url(65B)，priv 为 CryptoKey。
   */
  async function ensureIdentity(force) {
    if (_id && !force) return _id;
    var db = await openDb();
    var rec = null;
    if (!force) {
      try { rec = await dbGet(db, KEY_SLOT); } catch (e) { rec = null; }
    }
    if (rec && rec.priv && rec.pubRaw) {
      var pubBytes = new Uint8Array(rec.pubRaw);
      var digest = await sha256(pubBytes);
      _id = { id: b32nopad(digest.slice(0, 15)), pub: b64u(pubBytes), pubRaw: pubBytes, priv: rec.priv };
      db.close();
      return _id;
    }
    var kp;
    try {
      kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
    } catch (e) {
      // 少数实现不支持非导出，退化为可导出（仍只存 CryptoKey，不落明文）
      kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    }
    var pubBuf = await crypto.subtle.exportKey('raw', kp.publicKey);
    var raw = new Uint8Array(pubBuf);
    await dbPut(db, KEY_SLOT, { priv: kp.privateKey, pubRaw: Array.prototype.slice.call(raw), createdAt: Date.now() });
    db.close();
    var dg = await sha256(raw);
    _id = { id: b32nopad(dg.slice(0, 15)), pub: b64u(raw), pubRaw: raw, priv: kp.privateKey };
    return _id;
  }

  async function getDeviceId() { return (await ensureIdentity()).id; }
  async function getPub() { return (await ensureIdentity()).pub; }

  /** 对字符串或字节签名，返回 b64url(64B) —— 即 P1363，不是 DER。 */
  async function sign(input) {
    var me = await ensureIdentity();
    var bytes = (typeof input === 'string') ? enc(input) : input;
    var sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, me.priv, bytes);
    return b64u(new Uint8Array(sig));
  }

  function normalizeKey(value) {
    return String(value == null ? '' : value).trim().toUpperCase();
  }

  /** 5.0 join 帧：必须带房间号与房间 key。kind: 'pc' | 'mobile'。 */
  async function joinFrame(room, kind, opts) {
    opts = opts || {};
    var me = await ensureIdentity();
    var ts = nowS();
    var nonce = randNonce();
    var rm = String(room || '').trim().toUpperCase();
    var key = normalizeKey(opts.key);
    var payload = 'join|' + kind + '|' + me.id + '|' + rm + '|' + key + '|' + ts + '|' + nonce;
    var sig = await sign(payload);
    var fr = {
      t: 'join', magic: opts.magic || '', room: rm, key: key, role: kind,
      id: me.id, pubkey: me.pub, ts: ts, nonce: nonce, sig: sig,
      clientVersion: opts.clientVersion || VERSION
    };
    if (opts.multi) fr.multi = true;
    if (opts.peerId) fr.peerId = opts.peerId;
    return fr;
  }

  /** 5.0 create 帧：房间号由服务器分配；key 可留空，由服务器生成。 */
  async function createFrame(kind, opts) {
    opts = opts || {};
    var me = await ensureIdentity();
    var ts = nowS();
    var nonce = randNonce();
    var key = normalizeKey(opts.key);
    var payload = 'create|' + kind + '|' + me.id + '|' + key + '|' + ts + '|' + nonce;
    var sig = await sign(payload);
    var fr = {
      t: 'create', magic: opts.magic || '', key: key, role: kind,
      id: me.id, pubkey: me.pub, ts: ts, nonce: nonce, sig: sig,
      clientVersion: opts.clientVersion || VERSION
    };
    if (opts.multi) fr.multi = true;
    if (opts.peerId) fr.peerId = opts.peerId;
    return fr;
  }

  // ---------- 配对 API ----------

  // 本地回环判定：仅这些才算「显式配置的本地 link 服务」，需 health 探测通过后才采用。
  function isLocalOrigin(u) {
    return /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:\d+)?/i.test(String(u || ''));
  }

  // 归一化 base：空/未给 → 生产；不解析 location.origin，不回落本地 8766。
  function normalizeBase(base) {
    var b = String(base || '').trim();
    return b || PROD_BASE;
  }

  // 探测本地 link 服务 /link/health：返回 ok:true 才算可达。
  function probeHealth(base, timeoutMs) {
    return new Promise(function (resolve) {
      var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () {
        try { ctrl.abort(); } catch (e) {}
      }, timeoutMs || HEALTH_TIMEOUT_MS) : null;
      fetch(base + '/link/health', { signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) { return r.json(); })
        .then(function (j) { resolve(!!(j && j.ok === true)); })
        .catch(function () { resolve(false); })
        .finally(function () { if (timer) clearTimeout(timer); });
    });
  }

  async function httpPost(base, path, body) {
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () {
      try { ctrl.abort(); } catch (e) {}
    }, REQ_TIMEOUT_MS) : null;
    try {
      var r = await fetch(base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl ? ctrl.signal : undefined
      });
      var data = null;
      try { data = await r.json(); } catch (e) { data = {}; }
      return { status: r.status, data: data, timedOut: false, networkError: false };
    } catch (e) {
      var timedOut = !!(e && (e.name === 'AbortError' || /abort|timeout/i.test(String(e && e.message))));
      return { status: 0, data: {}, timedOut: timedOut, networkError: true, error: e };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function approve(base, codeRaw) {
    base = normalizeBase(base);
    var me = await ensureIdentity();
    var code = String(codeRaw || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
    if (code.length !== 8) throw new Error('配对码必须是 8 位（A-Z、2-7）');
    // 4.7.1（B 方案）：手机端不持有、也不提交 PC 公钥。
    // 服务端以 8 位码为唯一索引，反查「当初出码那台 PC」的公钥，客户端提交什么都不影响信任来源。
    // 签名域因此收窄为 pair|code|ts|nonce —— 不再绑公钥，因为手机根本无从得知公钥。
    var ts = nowS(), nonce = randNonce();
    var sig = await sign('pair|' + code + '|' + ts + '|' + nonce);
    return httpPost(base, '/link/pair/approve', {
      code: code, approver_pub: me.pub, approver_id: me.id,
      ts: ts, nonce: nonce, sig: sig
    });
  }

  async function list(base) {
    base = normalizeBase(base);
    var me = await ensureIdentity();
    var ts = nowS(), nonce = randNonce();
    var sig = await sign('pairs|' + me.id + '|' + ts + '|' + nonce);
    var res = await httpPost(base, '/link/pair/list', {
      approver_pub: me.pub, approver_id: me.id, ts: ts, nonce: nonce, sig: sig
    });
    // 服务端字段名是 pcs；这里归一化成 items，UI 只认 items。
    var d = res.data || {};
    d.items = d.items || d.pcs || [];
    res.data = d;
    return res;
  }

  async function revoke(base, pcId, pcPub) {
    base = normalizeBase(base);
    var me = await ensureIdentity();
    var ts = nowS(), nonce = randNonce();
    var payload = 'revoke|' + me.id + '|' + String(pcId).toUpperCase() + '|' + ts + '|' + nonce;
    var sig = await sign(payload);
    var body = {
      approver_pub: me.pub, approver_id: me.id, pc_id: String(pcId).toUpperCase(),
      ts: ts, nonce: nonce, sig: sig
    };
    if (pcPub) body.pc_pub = pcPub;
    return httpPost(base, '/link/pair/revoke', body);
  }

  // ---------- 工具 ----------

  function fmtTs(sec) {
    if (!sec) return '-';
    var d = new Date(Number(sec) * 1000);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function codeDisplay(code) {
    var s = String(code || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
    if (s.length !== 8) return s;
    return s.slice(0, 4) + '-' + s.slice(4);
  }

  // ---------- UI ----------

  var CSS = [
    '.id47-mask{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99990;display:none;align-items:flex-end;justify-content:center}',
    '.id47-mask.on{display:flex}',
    '.id47-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 14px}',
    '.id47-head .id47-h{margin:0}',
    '.id47-x{background:transparent;border:0;color:#8b96a8;font-size:24px;line-height:1;padding:2px 8px;cursor:pointer}',
    '.id47-x:active{color:#e8ecf3}',
    '.id47-sheet{width:100%;max-width:520px;max-height:86vh;overflow:auto;background:#141821;color:#e8ecf3;border-radius:16px 16px 0 0;padding:18px 16px 24px;font:14px/1.5 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif}',
    '.id47-h{font-size:17px;font-weight:700;margin:0 0 14px}',
    '.id47-sub{color:#8b96a8;font-size:12px;margin:4px 0 10px}',
    '.id47-in{width:100%;box-sizing:border-box;background:#0e1219;border:1px solid #2a3242;color:#e8ecf3;border-radius:10px;padding:14px;font-size:22px;letter-spacing:6px;text-align:center;text-transform:uppercase}',
    '.id47-btn{width:100%;box-sizing:border-box;margin-top:12px;background:#3b82f6;color:#fff;border:0;border-radius:10px;padding:14px;font-size:16px;font-weight:600}',
    '.id47-btn.ghost{background:#1d2431;color:#c7d0de}',
    '.id47-btn.danger{background:#2a1b1e;color:#ff8a8a}',
    '.id47-card{background:#0e1219;border:1px solid #232b3a;border-radius:12px;padding:12px;margin-top:10px}',
    '.id47-row{display:flex;justify-content:space-between;gap:10px;margin:4px 0;font-size:13px}',
    '.id47-k{color:#8b96a8}',
    '.id47-tier{display:inline-block;background:#1b2432;color:#9fb3cc;border-radius:999px;padding:2px 10px;font-size:12px}',
    '.id47-code{font-size:38px;letter-spacing:8px;font-weight:800;text-align:center;margin:14px 0 6px;font-family:ui-monospace,Menlo,Consolas,monospace}',
    '.id47-cd{text-align:center;color:#8b96a8;font-size:13px}',
    '.id47-err{background:#2a1b1e;color:#ff9c9c;border-radius:10px;padding:10px 12px;margin-top:10px;font-size:13px}',
    '.id47-toast{position:fixed;left:50%;bottom:88px;transform:translateX(-50%);background:#1f2937;color:#fff;padding:10px 16px;border-radius:999px;font-size:13px;z-index:99999}'
  ].join('');

  function injectCss(doc) {
    if (doc.getElementById('id47-css')) return;
    var st = doc.createElement('style');
    st.id = 'id47-css';
    st.textContent = CSS;
    doc.head.appendChild(st);
  }

  function el(doc, tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function toast(doc, msg) {
    var t = el(doc, 'div', 'id47-toast', msg);
    doc.body.appendChild(t);
    setTimeout(function () { try { doc.body.removeChild(t); } catch (e) {} }, 2200);
  }

  /**
   * 手机端配对面板。
   * opts: { base:'http://host', onApproved(pcId), onRevoked(pcId) }
   */
  function mountMobilePanel(opts) {
    opts = opts || {};
    var doc = document;
    // 默认生产；只有显式配置的本地回环地址且 /link/health 探测可达时才改用本地。
    // 不再按 location.origin 回落，避免打到模拟器内本地书库服务（127.0.0.1:8766）。
    var base = PROD_BASE;
    var explicitBase = String(opts.base || '').trim();
    if (explicitBase && !isLocalOrigin(explicitBase)) {
      base = explicitBase;
    } else if (explicitBase && isLocalOrigin(explicitBase)) {
      probeHealth(explicitBase).then(function (ok) {
        if (ok) { base = explicitBase; loadList(); }
      });
    }
    injectCss(doc);

    var mask = el(doc, 'div', 'id47-mask');
    var sheet = el(doc, 'div', 'id47-sheet');
    mask.appendChild(sheet);
    doc.body.appendChild(mask);

    var VIEW_MAIN = 'main', VIEW_CONFIRM = 'confirm';

    // 面板内异步状态：approving/revoking 防重复点击；items 为服务端当前名下 PC 列表。
    var state = { approving: false, revoking: false, items: [] };
    var codeInput = null;
    var panelTier = null, panelList = null, panelErr = null;
    var liveTimer = null;

    /* 面板打开期间轻量轮询授权列表：PC 自撤销或另一台手机改动后，
       不关面板也能看到名额与列表变化。仅在主视图、无进行中操作时刷新。 */
    function startLiveRefresh() {
      if (liveTimer) return;
      liveTimer = setInterval(function () {
        if (!mask.classList.contains('on')) return;
        if (state.approving || state.revoking) return;
        if (!panelList || !panelTier) return;
        loadList();
      }, 4000);
    }
    function stopLiveRefresh() {
      if (liveTimer) { clearInterval(liveTimer); liveTimer = null; }
    }

    function showErr(boxEl, msg) {
      if (!boxEl) return;
      var old = boxEl.querySelector('.id47-err');
      if (old) boxEl.removeChild(old);
      boxEl.appendChild(el(doc, 'div', 'id47-err', msg));
    }

    /* 关闭只关面板：房间码、已授权列表、P2P 配置都不动（这些都在 p2p.js 的 cfg 里，
       本面板不持有也不清理）。 */
    function closePanel() {
      mask.classList.remove('on');
      stopLiveRefresh();
    }
    function closeBtn() {
      var b = el(doc, 'button', 'id47-x', '×');
      b.setAttribute('type', 'button');
      b.setAttribute('aria-label', '关闭');
      b.addEventListener('click', function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        closePanel();
      });
      return b;
    }
    function head(title) {
      var h = el(doc, 'div', 'id47-head');
      h.appendChild(el(doc, 'div', 'id47-h', title));
      h.appendChild(closeBtn());
      return h;
    }
    // 点遮罩空白处关闭（点面板本体不关）
    mask.addEventListener('click', function (ev) {
      if (ev.target === mask) closePanel();
    });
    // Esc 兜底
    doc.addEventListener('keydown', function (ev) {
      if (ev && (ev.key === 'Escape' || ev.keyCode === 27) && mask.classList.contains('on')) closePanel();
    });
    // 系统返回键兜底：打开时压一条历史记录，返回即关面板而不是退出应用
    try {
      window.addEventListener('popstate', function () {
        if (mask.classList.contains('on')) closePanel();
      });
    } catch (e) {}

    function render(view, payload) {
      sheet.innerHTML = '';
      if (view === VIEW_CONFIRM) return renderConfirm(payload);
      renderMain();
    }

    function buildCard(it) {
      var card = el(doc, 'div', 'id47-card');
      var r1 = el(doc, 'div', 'id47-row');
      r1.appendChild(el(doc, 'span', 'id47-k', '设备号 ' + (it.pc_id_prefix6 || String(it.pc_id || '').slice(0, 6))));
      r1.appendChild(el(doc, 'span', '', it.revoked ? '已移除' : '有效'));
      card.appendChild(r1);
      var r2 = el(doc, 'div', 'id47-row');
      r2.appendChild(el(doc, 'span', 'id47-k', '授权时间 ' + fmtTs(it.added_ts)));
      r2.appendChild(el(doc, 'span', 'id47-k', '最近在线 ' + (it.last_seen ? fmtTs(it.last_seen) : '-')));
      card.appendChild(r2);

      var errBox = el(doc, 'div');
      var rm = el(doc, 'button', 'id47-btn danger', '移除这台电脑');
      rm.addEventListener('click', function () {
        if (state.revoking) return;            // 防抖：撤销进行中忽略重复点击
        state.revoking = true;
        rm.disabled = true;
        var pcId = String(it.pc_id || '').toUpperCase();
        Id47.revoke(base, it.pc_id).then(function (rr) {
          if (rr.status === 200 && (rr.data || {}).ok) {
            // 服务端已受理撤销；重新拉 list 校验该 PC 确实已不在名下。
            // 注：list 接口对 revoked 项直接过滤，校验标准为「该 pc_id 不再出现」。
            return Id47.list(base).then(function (lr) {
              var left = ((lr.data && lr.data.items) || []).map(function (x) {
                return String(x.pc_id || '').toUpperCase();
              });
              if (left.indexOf(pcId) >= 0) {
                // 校验未通过：保留该条并提示重试，禁止只做前端删除。
                showErr(errBox, '服务端未确认撤销，请稍后重试');
                state.revoking = false;
                rm.disabled = false;
                return;
              }
              if (opts.onRevoked) opts.onRevoked(it.pc_id);
              state.revoking = false;
              render(VIEW_MAIN);
            }).catch(function () {
              showErr(errBox, '撤销结果校验失败：网络不通，请重试');
              state.revoking = false;
              rm.disabled = false;
            });
          }
          showErr(errBox, pairErrorText(rr, '移除失败'));
          state.revoking = false;
          rm.disabled = false;
        }).catch(function () {
          showErr(errBox, pairErrorText({ networkError: true }, '移除失败'));
          state.revoking = false;
          rm.disabled = false;
        });
      });
      card.appendChild(rm);
      card.appendChild(errBox);
      return card;
    }

    function loadList() {
      panelList.innerHTML = '';
      panelTier.textContent = '已授权的电脑（名额 读取中…/' + PAIR_LIMIT + '）';
      Id47.list(base).then(function (res) {
        if (isIdentityFailure(res)) {
          panelTier.textContent = '已授权的电脑（名额 —/' + PAIR_LIMIT + '）';
          showErr(panelErr, ERROR_TEXT.IDENTITY);
          return;
        }
        if (res.status !== 200 || !(res.data || {}).ok) {
          panelTier.textContent = '已授权的电脑（名额 —/' + PAIR_LIMIT + '）';
          showErr(panelErr, pairErrorText(res, '读取授权列表失败'));
          return;
        }
        var items = (res.data && res.data.items) || [];
        state.items = items;
        panelTier.textContent = '已授权的电脑（名额 ' + items.length + '/' + PAIR_LIMIT + '）';
        if (!items.length) {
          listBoxEmpty();
          return;
        }
        items.forEach(function (it) { panelList.appendChild(buildCard(it)); });
      }).catch(function () {
        panelTier.textContent = '已授权的电脑（名额 —/' + PAIR_LIMIT + '）';
        showErr(panelErr, ERROR_TEXT.NETWORK);
      });
    }

    function listBoxEmpty() {
      var empty = el(doc, 'div', 'id47-sub', '还没有授权任何电脑');
      var add = el(doc, 'button', 'id47-btn ghost', '添加电脑');
      add.addEventListener('click', function () {
        if (codeInput) {
          codeInput.focus();
          try { codeInput.scrollIntoView({ block: 'center' }); } catch (e) {}
        }
      });
      panelList.appendChild(empty);
      panelList.appendChild(add);
    }

    function renderMain() {
      sheet.appendChild(head('管理电脑授权'));

      // --- 管理电脑授权 ---
      sheet.appendChild(el(doc, 'div', 'id47-sub', '管理电脑授权：输入电脑屏幕上显示的 8 位码'));
      sheet.appendChild(el(doc, 'div', 'id47-sub', '授权仅用于电脑进房；用模型/离线库还需电脑端在「设备白名单」信任本机显示名。'));
      var inp = el(doc, 'input', 'id47-in');
      inp.setAttribute('inputmode', 'text');
      inp.setAttribute('maxlength', '9');
      inp.setAttribute('placeholder', 'XXXX-XXXX');
      inp.addEventListener('input', function () {
        var v = inp.value.toUpperCase().replace(/[^A-Z2-7]/g, '').slice(0, 8);
        inp.value = v.length > 4 ? v.slice(0, 4) + '-' + v.slice(4) : v;
      });
      sheet.appendChild(inp);
      codeInput = inp;
      var go = el(doc, 'button', 'id47-btn', '下一步');
      go.addEventListener('click', function () {
        var code = inp.value.toUpperCase().replace(/[^A-Z2-7]/g, '');
        if (code.length !== 8) { toast(doc, '请输入完整的 8 位配对码'); return; }
        render(VIEW_CONFIRM, { code: code });
      });
      sheet.appendChild(go);

      // --- 已授权的电脑 ---
      panelTier = el(doc, 'div', 'id47-sub', '已授权的电脑（名额 0/' + PAIR_LIMIT + '）');
      sheet.appendChild(panelTier);
      panelList = el(doc, 'div');
      sheet.appendChild(panelList);
      panelErr = el(doc, 'div');
      sheet.appendChild(panelErr);
      loadList();
    }

    function renderConfirm(payload) {
      // 4.7.1 明确取舍：确认页只显示码本身，不显示设备类型 / 发起 IP / 发起时间。
      // B 方案下 approve 只提交 code，服务端按码反查公钥，手机侧拿不到任何 PC 侧元数据；
      // 要展示就得新增 lookup 端点，而 lookup 是一个可被枚举的查询面，代价大于收益。
      // 「码」本身即物理在场的唯一证据：码只出现在那台 PC 的屏幕上。
      sheet.appendChild(head('确认授权'));
      sheet.appendChild(el(doc, 'div', 'id47-code', codeDisplay(payload.code)));
      sheet.appendChild(el(doc, 'div', 'id47-sub',
        '即将授权一台电脑，码 ' + codeDisplay(payload.code) + '。请确认这台电脑屏幕上显示的正是此码。'));
      sheet.appendChild(el(doc, 'div', 'id47-sub', '确认后电脑才能进房；用模型/离线库还需电脑端信任本机显示名。'));
      var confirmErr = el(doc, 'div');
      var ok = el(doc, 'button', 'id47-btn', '确认授权');
      ok.addEventListener('click', function () {
        if (state.approving) return;          // 防抖：授权进行中忽略重复点击
        state.approving = true;
        ok.disabled = true;
        Id47.approve(base, payload.code).then(function (res) {
          var d = res.data || {};
          if (res.status === 200 && d.ok) {
            toast(doc, '已授权，这台电脑正在重连');
            if (opts.onApproved) opts.onApproved(d.pc_id);
            state.approving = false;
            render(VIEW_MAIN);                  // 立即刷新列表，不等下次打开面板
          } else {
            showErr(confirmErr, pairErrorText(res, '授权失败'));
            state.approving = false;
            ok.disabled = false;
          }
        }).catch(function () {
          showErr(confirmErr, pairErrorText({ networkError: true }, '授权失败'));
          state.approving = false;
          ok.disabled = false;
        });
      });
      sheet.appendChild(confirmErr);
      sheet.appendChild(ok);
      var back = el(doc, 'button', 'id47-btn ghost', '取消');
      back.addEventListener('click', function () { render(VIEW_MAIN); });
      sheet.appendChild(back);
    }

    render(VIEW_MAIN);

    return {
      open: function (view, payload) {
        mask.classList.add('on');
        // 压一条历史记录，让系统返回键先关面板（与 popstate 兜底配套）
        try { if (window.history && history.pushState) history.pushState({ id47: 1 }, ''); } catch (e) {}
        render(view || VIEW_MAIN, payload);
        startLiveRefresh();
      },
      close: closePanel,
      refresh: function () { render(VIEW_MAIN); }
    };
  }

  /**
   * PC 端大字配对码。opts: { onExpired() }
   * 返回 { show(code, ttl), markExpired(), hide(), el }
   */
  function mountPcCode(container, opts) {
    opts = opts || {};
    var doc = document;
    injectCss(doc);
    container.innerHTML = '';
    var wrap = el(doc, 'div');
    var tip = el(doc, 'div', 'id47-sub', '用手机 App 输入此码');
    var codeEl = el(doc, 'div', 'id47-code', '----');
    var cd = el(doc, 'div', 'id47-cd', '');
    wrap.appendChild(tip); wrap.appendChild(codeEl); wrap.appendChild(cd);
    container.appendChild(wrap);

    var timer = null, left = 0;

    function tick() {
      left -= 1;
      if (left <= 0) {
        cd.textContent = '已过期，正在获取新码…';
        clearInterval(timer); timer = null;
        if (opts.onExpired) opts.onExpired();
        return;
      }
      var m = Math.floor(left / 60), s = left % 60;
      cd.textContent = '有效期 ' + m + ':' + (s < 10 ? '0' : '') + s;
    }

    return {
      show: function (code, ttl) {
        codeEl.textContent = codeDisplay(code);
        left = Number(ttl) || 300;
        cd.textContent = '有效期 ' + Math.floor(left / 60) + ':' + (left % 60 < 10 ? '0' : '') + (left % 60);
        if (timer) clearInterval(timer);
        timer = setInterval(tick, 1000);
      },
      markExpired: function () { if (timer) { clearInterval(timer); timer = null; } cd.textContent = '已过期，正在获取新码…'; },
      hide: function () { if (timer) { clearInterval(timer); timer = null; } wrap.style.display = 'none'; },
      element: wrap
    };
  }

  var Id47 = {
    VERSION: VERSION,
    PAIR_LIMIT: PAIR_LIMIT,
    ERROR_TEXT: ERROR_TEXT,
    errText: errText,
    pairErrorText: pairErrorText,
    isIdentityFailure: isIdentityFailure,
    PROD_BASE: PROD_BASE,
    normalizeBase: normalizeBase,
    isLocalOrigin: isLocalOrigin,
    probeHealth: probeHealth,
    ensureIdentity: ensureIdentity,
    getDeviceId: getDeviceId,
    getPub: getPub,
    sign: sign,
    joinFrame: joinFrame,
    createFrame: createFrame,
    normalizeKey: normalizeKey,
    approve: approve,
    list: list,
    revoke: revoke,
    fmtTs: fmtTs,
    codeDisplay: codeDisplay,
    mountMobilePanel: mountMobilePanel,
    mountPcCode: mountPcCode,
    b64u: b64u,
    b32nopad: b32nopad
  };
  return Id47;
});
