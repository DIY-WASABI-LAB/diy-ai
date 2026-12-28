/**
 * 芥末链路 · 手机端插件（无依赖 UMD）
 * 嵌入 Android WebView / iOS WKWebView / React Native WebView。
 * 只经网站信令交换 SDP/ICE，数据走 P2P DataChannel；可选 TURN 中继（由调用方传入）。
 *
 * Mesh 版：一个手机可以同时连接同一房间里的多台 PC；每台 PC 一条独立 DataChannel。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WasabiLinkMobile = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  var DEFAULT_ICE_SERVERS = [
    { urls: ['stun:stun.miwifi.com:3478', 'stun:stun.chat.bilibili.com:3478'] },
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }
  ];
  // 只在这些 STUN 不生效时才需要 TURN；TURN 由 p2p.js 的「中继」表单传入，不内置第三方账号。

  // ===== 三端对齐 v3.3：协议版本 / 接入点 / 房间码 =====
  // 版本号与 server /link/health 的 protocol 一致；三端（APK / PC 装载器 / 网站）必须同值。
  var SECURE_MAGIC = 'wasabi-link-v1-4ae920cf71dbf1beb90d65979309427d';
  var PROTOCOL_BASELINE = '3.3.0-aligned'; // 三端协议基线标签（非 wire 版本）
var CLIENT_VERSION = '5.0.0'; // 身份层 join wire 版本（与 PC/服务端一致）
  // 接入点唯一来源：服务端 /api/link-endpoints 清单；本地不内置手抄候选表，
  // 也不保留任何公网 IP / 明文 ws 兜底。候选由 p2p.js 从线上清单拉取后传入。
  var LINK_ENDPOINTS = [];
  var ENDPOINT_CACHE_KEY = 'wasabi.link.endpoint.v1';
  // 成功缓存 60 秒；任一次探测/连接失败立即失效，不把失败结果钉成长期候选。
  var ENDPOINT_CACHE_MS = 60 * 1000;

  function normalizeEndpoint(u) {
    var s = String(u == null ? '' : u).trim();
    if (!s) return '';
    s = s.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    if (!/^wss?:\/\//i.test(s)) s = 'wss://' + s;
    var m = /^(wss?):\/\/([^\/?#]+)([^?#]*)/i.exec(s);
    if (!m) return '';
    var scheme = m[1].toLowerCase(), host = m[2], path = m[3] || '';
    if (!/\/link$/i.test(path)) path = /\/link\//i.test(path) ? path.replace(/\/link\/.*$/i, '/link') : '/link';
    return scheme + '://' + host + path;
  }

  function uniqueEndpoints(list, preferred) {
    var out = [];
    (list || []).forEach(function (x) {
      var n = normalizeEndpoint(x);
      if (n && out.indexOf(n) < 0) out.push(n);
    });
    var p = normalizeEndpoint(preferred);
    if (p) {
      if (out.indexOf(p) < 0) out.unshift(p);
      else if (out[0] !== p) { out.splice(out.indexOf(p), 1); out.unshift(p); }
    }
    return out;
  }

  function healthUrlFor(endpoint) {
    return String(endpoint || '').replace(/^ws/i, 'http').replace(/\/link\/?(\?.*)?$/, '/link/health$1');
  }

  // 房间码三端同一规则：去空白、转大写、只留 A-Z0-9、最长 16；服务端 ROOM_RE 也是同一条。
  function normalizeRoom(value) {
    return String(value == null ? '' : value).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  }
  function isValidRoom(room) { return /^[A-Z0-9]{8}$/.test(String(room || '')); }
  function normalizeKey(value) { return String(value == null ? '' : value).trim().toUpperCase(); }
  function isValidKey(key) { return /^[A-Z0-9]{4,32}$/.test(String(key || '')); }

  function loadEndpointCache() {
    try {
      var raw = JSON.parse(localStorage.getItem(ENDPOINT_CACHE_KEY) || 'null');
      if (raw && raw.url && Date.now() - Number(raw.at || 0) < ENDPOINT_CACHE_MS) return raw;
    } catch (e) {}
    return null;
  }
  function saveEndpointCache(url) {
    try { localStorage.setItem(ENDPOINT_CACHE_KEY, JSON.stringify({ url: url, at: Date.now() })); } catch (e) {}
  }
  function clearEndpointCache() {
    try { localStorage.removeItem(ENDPOINT_CACHE_KEY); } catch (e) {}
  }

  // 探测 /link/health：能拿到 ok:true 才认为该接入点可用；旧服务端没有该路由时由调用方降级处理。
  function probeEndpoint(endpoint, cb, timeoutMs) {
    var done = false;
    function finish(ok) { if (done) return; done = true; try { cb(ok); } catch (e) {} }
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', healthUrlFor(endpoint), true);
      xhr.timeout = timeoutMs || 2500;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var ok = false;
        try { var j = JSON.parse(xhr.responseText); ok = (xhr.status === 200 && j && j.ok === true); } catch (e) {}
        finish(ok);
      };
      xhr.onerror = function () { finish(false); };
      xhr.ontimeout = function () { finish(false); };
      xhr.send(null);
    } catch (e) { finish(false); }
  }

  // 按「上次成功 → 候选顺序」逐个探测；全部失败时仍返回第一个候选，交给 WS 层兜底与后续轮换。
  function chooseEndpoint(list, cb) {
    var order = (list || []).slice();
    if (!order.length) { cb('', false); return; }
    var cached = loadEndpointCache();
    if (cached && order.indexOf(cached.url) >= 0 && order[0] !== cached.url) {
      order.splice(order.indexOf(cached.url), 1);
      order.unshift(cached.url);
    }
    var i = 0;
    function next() {
      if (i >= order.length) { cb(order[0], false); return; }
      var ep = order[i++];
      probeEndpoint(ep, function (ok) {
        // 探测只证明 /link/health 可达，不代表 WS 能入房；缓存只在真正 joined 后写入。
        if (ok) { cb(ep, true); } else next();
      });
    }
    next();
  }


  function genPeerId() {
    var out = 'M';
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      var buf = new Uint8Array(9); crypto.getRandomValues(buf);
      for (var i = 0; i < buf.length; i++) out += ALPHABET[buf[i] % ALPHABET.length];
    } else {
      // A3-149/A3-200：弱熵回退已移除。无 CSPRNG 时宁可不生成身份，也不产出可枚举的 Peer ID。
      throw new Error('secure RNG unavailable: peerId refused');
    }
    return out;
  }

  function safeIceServers(list) {
    if (!list) return [];
    return list.filter(function (s) {
      var urls = Array.isArray(s.urls) ? s.urls : [s.urls];
      return urls.every(function (u) { return typeof u === 'string' && /^(stun|stuns|turn|turns):/i.test(u); });
    });
  }

  function randomHex(n) {
    var buf = new Uint8Array(n);
    // A3-148/A3-183：弱熵回退已移除（房间码/信令 nonce/设备号都走这里）。
    if (!(typeof crypto !== 'undefined' && crypto.getRandomValues)) throw new Error('secure RNG unavailable: randomHex refused');
    crypto.getRandomValues(buf);
    var out = '';
    for (var j = 0; j < n; j++) out += (buf[j] < 16 ? '0' : '') + buf[j].toString(16);
    return out;
  }

  function loadDeviceId() {
    var key = 'wasabi.link.device.v1';
    try {
      var old = localStorage.getItem(key);
      if (old && /^[A-Za-z0-9_-]{8,64}$/.test(old)) return old;
      var made = randomHex(16);
      localStorage.setItem(key, made);
      return made;
    } catch (e) {
      if (e && /secure RNG unavailable/.test(String(e.message))) throw e;
      return randomHex(16);
    }
  }

  function create(options) {
    options = options || {};
    // 默认走三端共用的候选表；显式传 endpoints 时以它为准，传单个 endpoint 则锁定该点不做回退。
    var endpoints = (options.endpoints && options.endpoints.length)
      ? uniqueEndpoints(options.endpoints, options.endpoint)
      : (options.endpoint ? [normalizeEndpoint(options.endpoint)] : LINK_ENDPOINTS.slice());
    var endpoint = endpoints[0];
    var action = String(options.action || (options.room ? 'join' : 'create')).toLowerCase();
    if (action !== 'create' && action !== 'join') action = 'join';
    var key = normalizeKey(options.key);
    var room = action === 'create' ? '' : normalizeRoom(options.room || '');
    if (action === 'join' && !isValidRoom(room)) throw new Error('房间号需为 8 位字母+数字（A-Z0-9），当前：' + room);
    if (action === 'join' && !isValidKey(key)) throw new Error('加入房间需要 4-32 位字母或数字 key');
    if (action === 'create' && key && !isValidKey(key)) throw new Error('key 需为 4-32 位字母或数字（A-Z0-9），当前：' + key);
    var deviceId = options.deviceId || loadDeviceId();
    var myPeerId = String(options.peerId || genPeerId()).toUpperCase();
    // P4-106 / L4-101：身份可信度只认服务端 joined 帧（verify_claim 通过后下发），
    // 客户端自报的 deviceId 不参与；verified=false 时上层不得据此信任对端。
    var serverVerified = false;
    var verifiedDeviceId = '';
    var iceServers = safeIceServers(
      options.iceServers === false ? [] :
        (options.iceServers && options.iceServers.length ? options.iceServers : DEFAULT_ICE_SERVERS)
    );
    var autoReconnect = options.autoReconnect !== false;
    var debug = !!options.debug;

    // 接入点轮换状态：只有多条候选时才回退；探测成功过的点在没有失败前不再重复探测。
    var epIndex = Math.max(0, endpoints.indexOf(endpoint));
    var endpointVerified = false;
    var joinedThisSocket = false;

    var listeners = {};
    var ws = null;
    var peers = {};              // pcId -> { pc, dc, ice, queue, state, offer, answering }
    var primaryId = null;
    var closed = false, manualClose = false;
    var kickedOut = false;
    var reconnectTimer = null, attempts = 0;
    var connecting = false, connGen = 0, lastPong = 0;
    var status = 'idle';
    var parseFailures = 0;
    var heartbeat = null;

    function log() {
      if (debug && typeof console !== 'undefined') {
        console.log.apply(console, ['[wasabi-link:mobile]'].concat([].slice.call(arguments)));
      }
    }
    function emit(name, data) {
      (listeners[name] || []).forEach(function (fn) { try { fn(data); } catch (e) { log(e); } });
    }
    function setStatus(s) {
      if (status === s) return;
      status = s;
      emit('state', { status: s, room: room, peerId: myPeerId });
    }
    function on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); return api; }
    function off(name, fn) {
      if (!listeners[name]) return api;
      listeners[name] = listeners[name].filter(function (x) { return x !== fn; });
      return api;
    }
    function wsSend(obj) {
      if (ws && ws.readyState === 1) {
        try { ws.send(JSON.stringify(obj)); return true; } catch (e) {}
      }
      return false;
    }
    function sigTo(pid, data) {
      // 信令 ts 统一按秒（与服务端 now_s() 秒级 ±300s 窗口对齐），不发毫秒。
      var ts = Math.floor(Date.now() / 1000);
      var nonce = randomHex(8);
      return wsSend({ t: 'sig', to: pid, data: data, ts: ts, nonce: nonce });
    }

    // 客户端再做一层时间窗/nonce/成员校验，防止被同房间 peer 重放旧 SDP/ICE。
    var seenSigNonces = {};
    function acceptSignal(msg) {
      var from = String(msg && (msg.from || msg.peerId) || '').toUpperCase();
      if (!from) return false;
      var claim = (msg && msg.claim && typeof msg.claim === 'object') ? msg.claim : {};
      var ts = Number(claim.ts || (msg && msg.ts) || 0);
      if (ts && Math.abs(Math.floor(Date.now() / 1000) - ts) > 120) return false;
      var nonce = String(claim.nonce || (msg && msg.nonce) || '');
      if (!nonce) {
        // 5.0 服务端只中继同房间成员的 data，不补 claim；手机↔手机/PC 都要接受，
        // 否则纯手机房间里双方 offer/answer 会被丢弃，DataChannel 停在 negotiating。
        return true;
      }
      if (nonce.length > 128) return false;
      var nk = from + ':' + nonce;
      if (seenSigNonces[nk]) return false;
      seenSigNonces[nk] = Date.now();
      var cutoff = Date.now() - 150000;
      Object.keys(seenSigNonces).forEach(function (k) {
        if (seenSigNonces[k] < cutoff) delete seenSigNonces[k];
      });
      return true;
    }

    function ensurePeer(pid) {
      if (!peers[pid]) peers[pid] = { pc: null, dc: null, ice: [], queue: [], state: 'idle', offer: null, answering: false };
      return peers[pid];
    }
    function openIds() {
      return Object.keys(peers).filter(function (pid) {
        var p = peers[pid];
        return p && p.dc && p.dc.readyState === 'open';
      });
    }
    function recomputeStatus() {
      if (closed) return;
      // 终止态（顶号/房间关闭/踢出/房间满）不允许被异步回调改回 offline。
      if (kickedOut) return;
      if (!ws || ws.readyState > 1) { setStatus('offline'); return; }
      if (ws.readyState !== 1) { setStatus('signaling'); return; }
      if (openIds().length) { setStatus('connected'); return; }
      if (Object.keys(peers).some(function (pid) { return peers[pid].pc; })) { setStatus('negotiating'); return; }
      setStatus('waiting');
    }
    function defaultId() {
      var ids = openIds();
      if (primaryId && ids.indexOf(primaryId) >= 0) return primaryId;
      return ids[0] || Object.keys(peers)[0] || null;
    }

    // 4.7：P-256 身份；有 WasabiId47 则空 proof，无 WasabiId47 直接报错，不回退共享 token/HMAC。
    function _proofFields(peer, cb) {
      if (typeof window !== 'undefined' && window.WasabiId47) return cb(null, {});
      return cb(new Error('本机身份未就绪'));
    }

    var LINK_NET_HINT = '网络不通：请检查 Wi-Fi / 移动数据后重试（不会自动重试）';
    function linkErrHint(err) {
      var code = '';
      try { code = String((err && (err.code || (err.error && err.error.code))) || ''); } catch (e0) {}
      if (code) {
        try {
          var ET = (window.WasabiId47 && window.WasabiId47.ERROR_TEXT) || null;
          if (ET && ET[code]) return ET[code];
        } catch (e0b) {}
      }
      var m = '';
      try { m = String((err && (err.message || (err.error && (err.error.message || err.error.why)) || err.why || err.type)) || ''); } catch (e1) {}
      if (/network|timeout|offline|ENOTFOUND|Failed to fetch|ws-error/i.test(m)) return LINK_NET_HINT;
      return m ? ('信令接入失败：' + m) : '信令接入失败（原因未知），请重试或联系管理员';
    }
    try {
      window.linkErrHint = linkErrHint;
    } catch (e6) {}

    function setEndpoint(ep, verified) {
      endpoint = ep;
      epIndex = Math.max(0, endpoints.indexOf(ep));
      endpointVerified = !!verified;
      emit('endpoint', { endpoint: endpoint, index: epIndex, verified: endpointVerified, total: endpoints.length });
    }

    function rotateEndpoint() {
      if (endpoints.length < 2) return false;
      var before = endpoint;
      var next = endpoints[(epIndex + 1) % endpoints.length];
      setEndpoint(next, false);
      // 失败端点立即从缓存失效，不钉成长期候选。
      clearEndpointCache();
      log('endpoint switch', before, '->', next);
      return before !== next;
    }

    function connect() {
      if (closed) return api;
      if (connecting || (ws && (ws.readyState === 0 || ws.readyState === 1))) return api;
      manualClose = false;
      kickedOut = false;
      clearTimeout(reconnectTimer);
      connecting = true;
      var gen = ++connGen;
      setStatus('signaling');

      function proceed() {
        if (gen !== connGen) return;            // 旧代回调直接丢弃，避免两条 WS 并存
        if (closed || manualClose) { connecting = false; return; }
        openSocket();
      }

      // 已探测成功且没换过点的，直接复用；否则按「上次成功 → 候选顺序」探测一轮。
      if (endpointVerified) { proceed(); return api; }
      chooseEndpoint(endpoints, function (ep, ok) {
        if (gen !== connGen) return;
        if (ep) setEndpoint(ep, ok);
        proceed();
      });
      return api;
    }

    function openSocket() {
      joinedThisSocket = false;
      try { ws = new WebSocket(endpoint); } catch (e) { connecting = false; emit('error', e); scheduleReconnect(); return; }
      ws.onopen = function () {
        connecting = false;
        lastPong = Date.now();
        log('ws open', endpoint);
        _proofFields('', function (perr) {
          if (perr) {
            log('join blocked: ' + perr.message);
            emit('error', { type: 'link-fatal', code: 'ID_FAIL', error: perr });
            try { ws.close(); } catch (e0) {}
            return;
          }
          // 5.0：create 由服务端分配房间号；join 必须带房间号 + key。
          var ID = (typeof window !== 'undefined') ? window.WasabiId47 : null;
          if (!ID) { emit('error', { type: 'link-fatal', code: 'ID_FAIL', error: new Error('wasabi-id47.js 未加载') }); try { ws.close(); } catch (e0) {} return; }
          var fp;
          if (action === 'create') {
            if (typeof ID.createFrame !== 'function') {
              emit('error', { type: 'link-fatal', code: 'ID_FAIL', error: new Error('wasabi-id47.js 版本过旧：缺少 createFrame') });
              try { ws.close(); } catch (e0) {}
              return;
            }
            fp = ID.createFrame('mobile', { magic: SECURE_MAGIC, clientVersion: CLIENT_VERSION, multi: true, peerId: myPeerId, key: key });
          } else {
            fp = ID.joinFrame(room, 'mobile', { magic: SECURE_MAGIC, clientVersion: CLIENT_VERSION, multi: true, peerId: myPeerId, key: key });
          }
          fp.then(function (f47) { wsSend(f47); })
            .catch(function (e47) { emit('error', { type: 'link-fatal', code: 'ID_FAIL', error: e47 }); try { ws.close(); } catch (e0) {} });
        });
      };
      ws.onmessage = function (ev) {
        var m;
        try { m = JSON.parse(ev.data); }
        catch (e) {
          parseFailures++;
          log('parse frame failed:', (e && e.message) || e, 'len', (ev.data && ev.data.length) || 0);
          return;
        }
        handle(m);
      };
      ws.onerror = function () { clearEndpointCache(); emit('error', { type: 'ws-error' }); };
      ws.onclose = function (ev) {
        connecting = false;
        ws = null;
        var code = ev ? (Number(ev.code) || 0) : 0;
        var why = (ev && ev.reason) ? String(ev.reason) : '';
        try { if (code === 4009) window.dispatchEvent(new CustomEvent('wasabi-link-error', { detail: { code: 'CLIENT_OUTDATED', minVersion: '5.0.0', download: 'https://jiemoai.work/download' } })); } catch (e0) {}
        if (code === 1008) { clearEndpointCache(); }
        // 关闭码语义三端统一：4001 被顶号、4003 房间关闭/被踢、1013 房间满，均为终止态，
        // 不再自动重连（房间关闭有 120s 冷却，避免无意义重试打满服务端）。
        var closedInfo = null;
        if (code === 4001) {
          closedInfo = { event: 'peer-replaced', code: code, reason: 'peerId replaced' };
        } else if (code === 4003) {
          var roomClosed = /room\s*closed/i.test(why);
          closedInfo = {
            event: roomClosed ? 'room-closed' : 'blocked',
            code: code,
            reason: roomClosed ? '房间已被管理员关闭' : '设备已被管理员断开'
          };
        } else if (code === 4004) {
          closedInfo = {
            event: 'link-denied', code: code,
            reason: why === 'BAD_KEY' ? '房间 key 不正确' : (why === 'ROOM_NOT_FOUND' ? '房间不存在或已过期' : '进房被拒绝')
          };
        } else if (code === 4009) {
          closedInfo = { event: 'client-outdated', code: code, reason: '客户端版本过旧（需 ≥5.0.0）' };
        } else if (code === 1013) {
          closedInfo = { event: 'room-full', code: code, reason: '房间已满' };
        }
        if (closedInfo) kickedOut = true;
        closeAllPeers(false);
        if (!manualClose && !closed) {
          if (closedInfo) {
            setStatus(closedInfo.event === 'room-closed' ? 'room-closed' : 'blocked');
            var info = { room: room, peerId: myPeerId, code: code, reason: closedInfo.reason, event: closedInfo.event };
            emit('kicked', info);
            emit(closedInfo.event, info);
          } else {
            setStatus('offline');
            emit('disconnected', { room: room, peerId: myPeerId, code: code, endpoint: endpoint });
            // 还没进过房就断开，说明这个接入点可能不通：换下一个再试。
            var rotated = !joinedThisSocket && rotateEndpoint();
            if (autoReconnect) scheduleReconnect(rotated ? 400 : undefined);
          }
        }
        joinedThisSocket = false;
      };
    }

    function scheduleReconnect(minWaitMs) {
      if (closed || manualClose || kickedOut) return;
      attempts++;
      if (attempts > 10) { emit('error', { type: 'reconnect-giveup' }); return; }
      var wait = Math.min(1200 * Math.pow(1.6, attempts), 15000);
      if (minWaitMs) wait = Math.max(wait, Math.min(Number(minWaitMs) || 0, 3600000));
      reconnectTimer = setTimeout(function () { log('reconnect', attempts); connect(); }, wait);
    }

    function handle(msg) {
      switch (msg.t) {
        case 'joined':
          attempts = 0;   // 只有真正入房才算成功；join 被拒时计数要保留，否则会无限重连
          joinedThisSocket = true;
          endpointVerified = true;
          saveEndpointCache(endpoint);
          if (msg.peerId) myPeerId = String(msg.peerId).toUpperCase();
          if (msg.room) room = normalizeRoom(msg.room);
          if (msg.key) key = normalizeKey(msg.key);
          if (msg.created) action = 'join';
          serverVerified = msg.verified === true;
          verifiedDeviceId = serverVerified ? String(msg.deviceId || '') : '';
          setStatus('waiting'); emit('joined', msg); break;
        case 'peer-list':
          emit('peer-list', msg); break;
        case 'waiting':
          setStatus('waiting'); emit('waiting', msg); break;
        case 'peer-join':
          emit('peer-join', msg); break;
        case 'peer-ready':
          log('peer-ready', msg.peerId, msg.role, msg.initiator);
          emit('peer', msg);
          if (msg.initiator !== false) {
            offerTo(msg.peerId);
          } else {
            preparePeer(msg.peerId);
            if (peers[msg.peerId] && peers[msg.peerId].offer) {
              var o = peers[msg.peerId].offer;
              peers[msg.peerId].offer = null;
              answerOffer(msg.peerId, o);
            }
          }
          recomputeStatus();
          break;
        case 'sig':
          if (!acceptSignal(msg)) {
            log('drop stale/replayed sig', msg && (msg.from || msg.peerId));
            return;
          }
          onSignal(String(msg.from || msg.peerId || '').toUpperCase(), msg.data);
          break;
        case 'peer-gone':
          emit('peer-gone', msg);
          if (msg.peerId === 'host') closeAllPeers(true);
          else closePeer(msg.peerId, false);
          recomputeStatus();
          break;
        case 'error': {
          var _ec = String(msg.code || msg.why || '');
          if (['ID_INVALID', 'BAD_SIG', 'CLIENT_OUTDATED', 'ROOM_NOT_FOUND', 'BAD_KEY', 'KEY_REQUIRED', 'KEY_INVALID'].indexOf(_ec) >= 0) kickedOut = true;
          emit('error', msg);
          break;
        }
        case 'pong': lastPong = Date.now(); break;
      }
    }

    function preparePeer(pid, withChannel) {
      log('prepare', pid, withChannel ? 'offer' : 'answer');
      var p = ensurePeer(pid);
      if (p.pc && p.state === 'connected') return p.pc;
      if (p.pc) {
        try { p.pc.close(); } catch (e) {}
        p.pc = null; p.dc = null; p.ice = []; p.answering = false;
      }
      p.pc = new RTCPeerConnection({ iceServers: iceServers,
        iceTransportPolicy: (options.iceTransportPolicy === 'relay' ? 'relay' : 'all'),
        bundlePolicy: 'max-bundle', iceCandidatePoolSize: 4 });
      clearTimeout(p.iceTimer);
      p.iceTimer = setTimeout(function () {
        if (!p.pc || p.pc.connectionState === 'connected') return;
        emit('ice-timeout', { peerId: pid, state: p.pc.connectionState });
        try { p.pc.close(); } catch (e) {}
        p.pc = null; p.dc = null; p.ice = []; p.answering = false; p.state = 'waiting';
        recomputeStatus();
      }, 20000);
      p.state = 'negotiating';
      p.channelCreated = false;
      p.pc.onicecandidate = function (e) {
        if (!e.candidate) return;
        var c = e.candidate.toJSON ? e.candidate.toJSON() : {
          candidate: e.candidate.candidate,
          sdpMid: e.candidate.sdpMid,
          sdpMLineIndex: e.candidate.sdpMLineIndex
        };
        sigTo(pid, { type: 'candidate', candidate: c });
      };
      p.pc.onicecandidateerror = function (e) {
        if (!debug) return;
        log('ice-candidate-error', pid, e.errorCode || '', e.errorText || '', e.url || '');
      };
      p.pc.onconnectionstatechange = function () {
        if (!p.pc) return;
        log('pc', pid, p.pc.connectionState);
        if (p.pc.connectionState === 'connected') { p.state = 'connected'; clearTimeout(p.iceTimer); }
        if (p.pc.connectionState === 'failed' || p.pc.connectionState === 'disconnected') p.state = 'waiting';
        recomputeStatus();
      };
      p.pc.ondatachannel = function (e) { bindChannel(pid, e.channel); };
      if (withChannel && !p.channelCreated) {
        p.channelCreated = true;
        bindChannel(pid, p.pc.createDataChannel('wasabi', { ordered: true }));
      }
      return p.pc;
    }

    function offerTo(pid) {
      var p = ensurePeer(pid);
      if (p.pc) {
        try { p.pc.close(); } catch (e) {}
        p.pc = null; p.dc = null; p.ice = []; p.answering = false; p.channelCreated = false;
      }
      preparePeer(pid, true);
      p.pc.createOffer().then(function (d) { return p.pc.setLocalDescription(d); }).then(function () {
        sigTo(pid, { type: 'offer', sdp: p.pc.localDescription.sdp });
      }).catch(function (e) { emit('error', { peerId: pid, error: e }); });
    }

    function restart(pid) {
      if (!peers[pid]) return false;
      offerTo(pid);
      emit('ice-restart', { peerId: pid });
      return true;
    }

    function restartAll() {
      var ids = Object.keys(peers), ok = false;
      ids.forEach(function (pid) { ok = restart(pid) || ok; });
      return ok;
    }

    function answerOffer(pid, offerData) {
      var p = ensurePeer(pid);
      if (!p.pc) preparePeer(pid);
      if (p.answering) return;
      p.answering = true;
      p.pc.setRemoteDescription({ type: 'offer', sdp: offerData.sdp }).then(function () {
        flushIce(pid);
        return p.pc.createAnswer();
      }).then(function (a) {
        return p.pc.setLocalDescription(a);
      }).then(function () {
        sigTo(pid, { type: 'answer', sdp: p.pc.localDescription.sdp });
        p.answering = false;
      }).catch(function (e) {
        p.answering = false;
        emit('error', { peerId: pid, error: e });
      });
    }

    function onSignal(pid, data) {
      if (!pid || !data || !data.type) return;
      var p = ensurePeer(pid);
      if (data.type === 'offer') {
        if (!p.pc) preparePeer(pid);
        answerOffer(pid, data);
      } else if (data.type === 'answer') {
        if (!p.pc) return;
        p.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp })
          .then(function () { flushIce(pid); })
          .catch(function (e) { emit('error', { peerId: pid, error: e }); });
      } else if (data.type === 'candidate' && data.candidate) {
        if (p.pc && p.pc.remoteDescription && p.pc.remoteDescription.type) {
          p.pc.addIceCandidate(data.candidate).catch(function () {});
        } else {
          p.ice.push(data.candidate);
        }
      }
    }
    function flushIce(pid) {
      var p = peers[pid];
      if (!p || !p.pc) return;
      p.ice.forEach(function (c) { p.pc.addIceCandidate(c).catch(function () {}); });
      p.ice = [];
    }

    function bindChannel(pid, channel) {
      log('bind', pid, channel.id, channel.label);
      var p = ensurePeer(pid);
      var old = p.dc;
      if (old && old !== channel) { try { old.close(); } catch (e) {} }
      p.dc = channel;
      p.openEmitted = false;
      channel.binaryType = 'arraybuffer';
      channel.onopen = function () {
        if (p.dc !== channel) return;
        if (p.openEmitted) return;
        p.openEmitted = true;
        p.state = 'connected';
        clearTimeout(p.iceTimer);
        if (!primaryId) primaryId = pid;
        recomputeStatus();
        emit('peer-open', { room: room, peerId: pid, pcId: pid });
        emit('open', { room: room, peerId: myPeerId, pcId: pid, primary: pid === primaryId });
        channel.bufferedAmountLowThreshold = 256 * 1024;
        p.dcLastPong = Date.now();
        flushQueue(pid);
      };
      channel.onmessage = function (e) {
        if (p.dc !== channel) return;
        var payload = e.data;
        // DataChannel 应用层心跳：只用于探活，不交给业务层
        if (payload === '__wasabi_ping__') { try { channel.send('__wasabi_pong__'); } catch (err) {} return; }
        if (payload === '__wasabi_pong__') { p.dcLastPong = Date.now(); return; }
        if (typeof payload === 'string') {
          try { payload = JSON.parse(payload); }
          catch (err) { parseFailures++; log('dc parse failed:', (err && err.message) || err, 'len', payload.length); }
        }
        emit('peer-message', { peerId: pid, pcId: pid, data: payload });
        if (pid === primaryId) emit('message', payload);
      };
      channel.onclose = function () {
        // 旧 channel 的 close 回调不能清掉刚绑定的新 channel。
        if (p.dc !== channel) return;
        p.dc = null; p.state = 'waiting';
        if (primaryId === pid) primaryId = null;
        recomputeStatus();
        emit('close', { room: room, peerId: myPeerId, pcId: pid });
        emit('peer-close', { room: room, peerId: pid });
      };
      channel.onerror = function (e) {
        if (p.dc !== channel) return;
        // 房间被关闭/主动断开时浏览器会补一个无信息的 DOM error 事件；
        // 只有带 RTCError 的错误才有诊断价值，否则会覆盖「房间已被管理员关闭」这类明确提示。
        if (closed || manualClose || kickedOut) return;
        // 通道已在 closing/closed 时的 error 是断开过程的副产物，直接忽略。
        if (channel.readyState !== 'open') return;
        if (!(e && e.error)) return;
        emit('error', { peerId: pid, type: 'dc-error', error: e.error });
      };
    }

    function queueTo(pid, text) {
      var p = ensurePeer(pid);
      if (p.queue.length < 64) { p.queue.push({ text: text, ts: Date.now() }); return true; }
      emit('queue-drop', { peerId: pid, size: p.queue.length });
      return false;
    }
    function flushQueue(pid) {
      var p = peers[pid];
      if (!p || !p.dc || p.dc.readyState !== 'open') return;
      var now = Date.now();
      while (p.queue.length && p.dc.bufferedAmount < 512 * 1024) {
        var item = p.queue[0];
        if (!item || now - item.ts > 300000) {
          p.queue.shift();
          emit('queue-expire', { peerId: pid, age: item ? now - item.ts : 0 });
          continue;
        }
        try { p.dc.send(item.text); } catch (e) { emit('error', { type: 'send', peerId: pid, error: e }); break; }
        p.queue.shift();
      }
      if (p.queue.length && !p.lowHooked) {
        p.lowHooked = true;
        var lowHandler = function () {
          p.lowHooked = false;
          if (p.dc) try { p.dc.removeEventListener('bufferedamountlow', lowHandler); } catch (e) {}
          flushQueue(pid);
        };
        p.lowHandler = lowHandler;
        p.dc.addEventListener('bufferedamountlow', lowHandler);
      }
    }
    function sendTo(pid, data) {
      var text;
      try { text = typeof data === 'string' ? data : JSON.stringify(data); }
      catch (e) { emit('error', { type: 'stringify', error: e, peerId: pid }); return false; }
      var p = peers[pid];
      if (p && p.dc && p.dc.readyState === 'open') {
        if (p.dc.bufferedAmount > 512 * 1024) return queueTo(pid, text);
        try { p.dc.send(text); return true; }
        catch (e) { return queueTo(pid, text); }
      }
      return queueTo(pid, text);
    }
    function send(data) {
      var pid = defaultId();
      if (!pid) return false;
      return sendTo(pid, data);
    }
    function broadcast(data) {
      var ok = false;
      openIds().forEach(function (pid) { ok = sendTo(pid, data) || ok; });
      return ok;
    }
    function sendBinary(pid, buf) {
      if (buf === undefined || (pid && (pid instanceof ArrayBuffer || ArrayBuffer.isView(pid)))) {
        buf = pid; pid = defaultId();
      }
      var p = peers[pid];
      if (p && p.dc && p.dc.readyState === 'open') {
        if (p.dc.bufferedAmount > 512 * 1024) return false;
        try { p.dc.send(buf); return true; } catch (e) { return false; }
      }
      return false;
    }
    function closePeer(pid, emitEvent) {
      var p = peers[pid];
      if (!p) return;
      if (p.dc) { try { p.dc.close(); } catch (e) {} }
      if (p.pc) { try { p.pc.close(); } catch (e) {} }
      delete peers[pid];
      if (primaryId === pid) primaryId = null;
      if (emitEvent !== false) emit('peer-close', { room: room, peerId: pid });
      recomputeStatus();
    }
    function closeAllPeers(emitEvent) {
      Object.keys(peers).forEach(function (pid) { closePeer(pid, emitEvent); });
      peers = {};
      primaryId = null;
    }

    function onNetworkOnline() {
      if (closed || manualClose || kickedOut) return;
      attempts = 0;
      connect();
    }
    function onNetworkOffline() {
      setStatus('offline');
      emit('network', { online: false });
    }
    function onVisibility() {
      if (document.visibilityState === 'visible' && !closed && (!ws || ws.readyState > 1)) connect();
    }

    function close() {
      if (closed) return;
      closed = true; manualClose = true;
      connGen++;
      connecting = false;
      clearTimeout(reconnectTimer);
      if (heartbeat) { clearInterval(heartbeat); heartbeat = null; }
      closeAllPeers(true);
      if (ws) { try { wsSend({ t: 'bye' }); ws.close(); } catch (e) {} ws = null; }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onNetworkOnline);
        window.removeEventListener('offline', onNetworkOffline);
      }
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      setStatus('closed');
      emit('close', { room: room, peerId: myPeerId, manual: true });
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('online', onNetworkOnline);
      window.addEventListener('offline', onNetworkOffline);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    heartbeat = setInterval(function () {
      if (!ws || ws.readyState !== 1) return;
      // 服务端 25s 没回 pong 说明链路已假死，主动关掉让 onclose 触发重连
      if (lastPong && Date.now() - lastPong > 75000) { try { ws.close(); } catch (e) {} return; }
      wsSend({ t: 'ping' });
      // DataChannel 也可能假死：45 秒没回应用层 pong 就主动关掉，触发重新协商
      Object.keys(peers).forEach(function (pid) {
        var p = peers[pid];
        if (!p || !p.dc || p.dc.readyState !== 'open') return;
        if (p.dcLastPong && Date.now() - p.dcLastPong > 45000) {
          emit('dc-timeout', { peerId: pid, age: Date.now() - p.dcLastPong });
          try { p.dc.close(); } catch (e) {}
          return;
        }
        try { p.dc.send('__wasabi_ping__'); } catch (e) {}
      });
    }, 25000);

    var api = {
      get room() { return room; },
      get key() { return key; },
      get action() { return action; },
      role: 'mobile',
      mode: 'mesh',
      get peerId() { return myPeerId; },
      connect: connect,
      reconnect: function () {
        if (closed) return api;
        manualClose = false;
        kickedOut = false;
        attempts = 0;
        connecting = false;
        clearTimeout(reconnectTimer);
        connect();
        return api;
      },
      endpoint: function () { return endpoint; },
      endpoints: function () { return endpoints.slice(); },
      version: CLIENT_VERSION,
      close: function () { close(); },
      send: send,
      sendTo: sendTo,
      broadcast: broadcast,
      sendBinary: sendBinary,
      closePeer: closePeer,
      restart: restart,
      restartAll: restartAll,
      iceServers: function () { return iceServers.slice(); },
      secureInfo: function () {
        return {
          mode: 'p256',
          deviceId: deviceId,
          nodeId: myPeerId,
          handshake: 'server-verified-claim',
          verified: serverVerified && (!verifiedDeviceId || !deviceId || verifiedDeviceId === deviceId),
          verifiedDeviceId: verifiedDeviceId
        };
      },
      peers: function () { return Object.keys(peers); },
      peerInfo: function (pid) {
        var p = peers[pid];
        return p ? { state: p.state, connected: !!(p.dc && p.dc.readyState === 'open') } : null;
      },
      on: on,
      off: off,
      state: function () { return status; },
      isConnected: function () { return openIds().length > 0; },
      get pc() { var pid = defaultId(); return pid && peers[pid] ? peers[pid].pc : null; },
      get channel() { var pid = defaultId(); return pid && peers[pid] ? peers[pid].dc : null; }
    };

    if (options.autoConnect !== false) connect();
    return api;
  }

  return { create: create, genPeerId: genPeerId, version: CLIENT_VERSION, baseline: PROTOCOL_BASELINE, magic: SECURE_MAGIC,
    endpoints: LINK_ENDPOINTS.slice(), normalizeEndpoint: normalizeEndpoint,
    normalizeRoom: normalizeRoom, isValidRoom: isValidRoom,
    normalizeKey: normalizeKey, isValidKey: isValidKey,
    DEFAULT_STUN: DEFAULT_ICE_SERVERS.slice() };
});
