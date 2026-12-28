# 芥末链路 SDK · v5.0.0

信令服务器 v5：**PC 端必须先经过手机端授权**、**房间号由服务器分配（8 位字母+数字）**、**加入房间必须带 key**；PC 授权后进入房间只按房间号 + Key，同房间所有端点自动两两互联（mesh），**不再做房间级配对、设备白名单或「信任」**。

信令只转发 WebRTC 的 `offer / answer / candidate`，业务数据全部走点对点 DataChannel；没有 TURN，不中继业务数据，不解析 SDP。

## 引入

```html
<script src="wasabi-id47.js"></script>
<script src="wasabi-link-pc.js"></script>
<script src="wasabi-link-mobile.js"></script>
```

`wasabi-id47.js` 是设备身份与手机授权模块（P-256 密钥对），**必须先于插件加载**。PC、手机、网站三端使用同一套 v5 身份与信令。

## PC 设备授权（必须先完成）

- **只有 PC 端需要授权**：PC 在 `create` / `join` 时若尚未被任何手机授权，服务端会发
  `{"t":"error","code":"NOT_PAIRED","pair_code":"XXXX-XXXX","pair_ttl":300,"pc_id":"..."}` 并关闭连接。
  PC 页面应显示这 8 位授权码，由手机端输入并确认。授权一次后，这台 PC 可创建/加入任意房间。
- **手机端免授权，并负责授权 PC**：手机端可用 `WasabiId47.mountMobilePanel(...)` 打开「管理电脑授权」面板，或直接调用
  `await WasabiId47.approve('https://jiemoai.work', code)`；撤销用 `WasabiId47.revoke(...)` 或面板按钮。
  授权名额由服务端限制（`PAIR_MAX_PER_APPROVER`，默认每台手机 2 台 PC）。
- **PC 端显示授权码并重试**：

```js
const pc = WasabiLinkPC.create({ endpoints: ['wss://jiemoai.work/link'], action: 'create', autoConnect: true });

let retry = null;
pc.on('error', m => {
  if (m.code === 'NOT_PAIRED' && m.pair_code) {
    showPairCode(m.pair_code, m.pair_ttl);   // 在电脑屏幕上显示；手机端输入
    clearInterval(retry);
    retry = setInterval(() => pc.reconnect(), 5000); // 手机确认后自动继续
    return;
  }
  console.warn('信令错误', m.code, m);
});
pc.on('joined', m => {
  clearInterval(retry);
  console.log('房间号', m.room, 'Key', m.key || pc.key);
});
```

- **授权是设备级的，不是房间级的**：一旦授权，PC 进房只校验「房间号 + Key」；房间内不再逐台配对、不查设备白名单、不点「信任」，同房间端点自动互联。手机端自己不需要授权。
- 旧 4.7 的 `join`（无 key、旧配对/信任房间）仍保留作兼容过渡；PC 同样受设备授权准入。

## 创建房间 / 加入房间

```js
// PC 创建房间：key 可留空（服务器自动生成，默认 12 位），也可自带 4–32 位 A-Z0-9
const pc = WasabiLinkPC.create({
  endpoints: ['wss://jiemoai.work/link'],
  action: 'create',
  key: '',                 // 可留空；也可填 'MYKEY123'
  autoConnect: true
});
pc.on('joined', m => {
  console.log('房间号', m.room, 'Key', m.key || pc.key);
});

// 手机加入：必须同时给房间号与 key；手机端不需要设备授权
const mob = WasabiLinkMobile.create({
  endpoints: ['wss://jiemoai.work/link'],
  action: 'join',
  room: 'DA8NVCDB',
  key: 'MYKEY123',
  autoConnect: true
});
```

- 房间号由服务器在 `create` 时分配，为 8 位字母+数字（A–Z、0–9，字母与数字混搭）；`joined` 帧里只向创建者返回 `key`。实例上的 `room` / `key` 属性在入房后同步更新。
- 创建成功后，同一实例断线重连时会自动改用 `join` 加入原房间，**不会**重新建一个房间。
- 省略 `action` 时：带 `room` 视为 `join`，不带 `room` 视为 `create`。
- PC 也可以加入、手机也可以创建：`action` 只决定这一次握手是建房还是进房，不限制角色；但 **PC 必须先完成上面的手机授权**。
- 错误码：`NOT_PAIRED`（PC 尚未授权，帧内带 `pair_code` / `pair_ttl` / `pc_id`；显示授权码并重试）、`ROOM_NOT_FOUND`（房间不存在/已过期）、`BAD_KEY`（key 不正确）、`KEY_REQUIRED`、`KEY_INVALID`（4–32 位 A-Z0-9）、`CLIENT_OUTDATED`（需升级到 v5）。

## 事件与接口

```js
pc.on('joined', m => {});       // m = { room, key?, created, peerId, role, ... }
pc.on('peer-list', m => {});    // 先入房的对端
pc.on('peer', m => {});         // 新对端 peer-ready
pc.on('open', m => {});         // 某条 DataChannel 打开
pc.on('message', m => {});      // 收到对端消息
pc.on('peer-gone', m => {});
pc.on('state', m => {});        // signaling / waiting / connected / offline ...
pc.on('error', m => {});        // { code, why, message, pair_code?, pair_ttl?, pc_id? }
pc.send(text); pc.broadcast(obj); pc.sendTo(peerId, obj); pc.sendBinary(bytes);
```

- `WasabiLinkPC.create(options)` / `WasabiLinkMobile.create(options)`：`endpoints` 为空时可传 `endpoint`；两者的 `iceServers` 都可自定义（需要 TURN 时由调用方传入）。线上接入点清单：`https://jiemoai.work/api/link-endpoints`（默认主点为 `wss://jiemoai.work/link`）。
- 断线自动重连、顶号、房间关闭等终止态会通过 `kicked` / `error` 事件给出；`CLIENT_OUTDATED` 表示客户端需要升级到 5.0.0。
- `NOT_PAIRED` 不属于终止态；PC 端应显示 `pair_code` 并重试（可直接 5 秒调用 `pc.reconnect()`），手机授权后自动继续。

## v5 行为

- **PC 设备级准入**：PC 必须先经手机授权；手机端零门槛。授权一次后可创建/加入任意房间；授权后，房间内只凭房间号 + Key，取消房间级配对码、设备白名单、信任/取消信任按钮；同房间内已建立通道的端点一律互通（mesh）。
- **取消应用层 P2P 流量大小限制**：信令 WS 帧、DataChannel 单条消息、分片重组缓冲、本地代理响应都不再设 MB 级上限；16 KiB 分片仅作为传输方式保留。
- 服务器仍保留必要的连接保护：版本闸门（当前 `LINK_MIN_VERSION=4.7.0`，旧 4.7 可走 legacy 房间）、每 IP 连接/房间/消息速率限流、房间容量（默认 20，可由环境调整）、同 room + 设备号顶号、管理员关房、房间号 + Key 记录默认保留 7 天（`WASABI_LINK_ROOM_TTL`）。P2P 业务数据不设应用层大小上限；信令 WS 控制帧仍受服务端 32 KiB 保护。
- `key` 只用于入场校验，服务端只存哈希；它不是设备身份。设备身份由 P-256 密钥对证明，`id = base32(SHA256(公钥65B)[:15])`（24 字符）。
- 不对称 NAT / CGNAT / UDP 封锁仍可能打不通，这是无 TURN 的能力边界；需要时请自行传入 TURN（`iceServers`）。

## 文件

| 文件 | 说明 |
| --- | --- |
| `wasabi-id47.js` | 设备身份、手机授权面板/API（必须） |
| `wasabi-link-pc.js` | PC / 桌面 WebView 插件 |
| `wasabi-link-mobile.js` | 手机 / 内嵌 WebView 插件 |
| `demo.html` | 双端自测页（PC 创建、手机加入、手机授权 PC） |
| `README.md` | 本说明 |

版本：**5.0.0**。SDK v5 使用 `create/join + Key`，服务端同时保留旧 4.7 `join` 的 legacy（配对/信任）房间通道作过渡；新式房间需要所有端升级到 v5。**PC 端首次使用 v5 信令前必须由手机授权一次**；升级时请同时更新 PC 装载器、DIY-AI 手机端、DIY-GO 同步端以及所有使用本 SDK 的页面。
