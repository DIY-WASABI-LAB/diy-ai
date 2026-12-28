#!/usr/bin/env python3
"""
芥末链路 · 信令服务器 v5.0.0-open

只转发 WebRTC 的 SDP / ICE 地址声明，不做任何业务数据中继，不开 TURN。
5.0 的房间模型：
  - create：WS 首帧 {"t":"create", ...}，服务器分配 8 位字母+数字混搭房间号；
    key 可自定义（4-32 位大写字母/数字），留空由服务器生成。
  - join：WS 首帧 {"t":"join", "room":"...", "key":"..."}，房间号和 key 同时正确才准入。
  - PC 端（含 5.0 create / 带 key join）必须先由手机授权才能使用信令；未授权回 NOT_PAIRED + 8 位授权码。
    授权后进房不再做逐端配对、设备白名单或信任判定；手机端不受此限；同房间所有端点全互联。
  - keyed 房间的 key 只以 PBKDF2 摘要落盘，不保存明文。
  - 旧 4.7 无 key join / 手机授权 / PC 信任 / 设备白名单继续兼容，用于灰度过渡。
  - 身份：设备自持 P-256 密钥对，id = base32(SHA256(公钥65B)[:15]) 共 24 字符；
    服务端复算指纹。5.0 create/join 的签名域包含 key；旧 4.7 join 仍用旧签名域。
  - 版本闸门：低于 LINK_MIN_VERSION 的客户端回 CLIENT_OUTDATED + 下载地址。
  - 限流：单 IP 并发房间数、单 IP 连接速率、单连接消息速率、房间创建频率。
  - 留痕：link_seen.json、link_kick.log、link_trust.json（旧 4.7 授权）、link_rooms.json（5.0 房间 key 摘要）。
  - P2P 业务数据（WebRTC DataChannel）不设应用层大小上限；服务端只保留信令与 HTTP API 的通用请求配额。
"""
import asyncio
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sys
import threading
import time
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

# 4.7：P-256 验签。只用到 from_encoded_point / ECDSA(SHA256()) / encode_dss_signature
# 这几个 API，cryptography 3.4.8（线上）与 50.x（本机）都存在且签名一致。
try:
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
    HAVE_CRYPTO = True
except Exception as _e:  # pragma: no cover
    HAVE_CRYPTO = False
    _CRYPTO_ERR = _e

try:
    from websockets.asyncio.server import serve
except Exception:
    from websockets.server import serve

HOST = os.environ.get("WASABI_LINK_HOST", "127.0.0.1")
PORT = int(os.environ.get("WASABI_LINK_PORT", "3002"))
HTTP_HOST = os.environ.get("WASABI_LINK_HTTP_HOST", "127.0.0.1")
HTTP_PORT = int(os.environ.get("WASABI_LINK_HTTP_PORT", "3003"))

# magic 是公开协议标记（类型标识），不是凭据：它只用来粗筛“不是本服务的连接”，
# 不构成访问控制；入房不需要任何 secret / 签名 / 票据。
MAGIC = os.environ.get("WASABI_LINK_MAGIC", "")


def magic_ok(value):
    return bool(MAGIC) and hmac.compare_digest(str(value or ""), MAGIC)


# D2 版本门禁：observe 只记录不拒绝；enforce 低于 LINK_MIN_VERSION 拒绝。
LINK_GATE_MODE = os.environ.get("LINK_GATE_MODE", "enforce").strip().lower()
if LINK_GATE_MODE not in ("observe", "enforce"):
    LINK_GATE_MODE = "enforce"
LINK_MIN_VERSION = os.environ.get("LINK_MIN_VERSION", "4.7.0").strip()
# 版本过低时回给客户端的下载地址（4.5 老客户端收到 CLIENT_OUTDATED 后自己去更新）。
LINK_DOWNLOAD_URL = os.environ.get("LINK_DOWNLOAD_URL", "https://jiemoai.work/download").strip()

PUBLIC_WS = os.environ.get("WASABI_LINK_PUBLIC_WS", "wss://jiemoai.work/link")


def _resolve_data_dir():
    """数据目录：显式 env > 安装目录 data 目录 > %LOCALAPPDATA%\\DIYAI\\data 目录。"""
    raw = (os.environ.get("WASABI_LINK_DATA") or "").strip()
    if raw:
        os.makedirs(raw, exist_ok=True)
        return raw
    here = os.path.dirname(os.path.abspath(__file__))
    cand = os.path.join(here, "data")
    try:
        os.makedirs(cand, exist_ok=True)
        probe = os.path.join(cand, ".write_probe")
        with open(probe, "w", encoding="utf-8") as f:
            f.write("1")
        os.remove(probe)
        return cand
    except Exception:
        base = (os.environ.get("LOCALAPPDATA") or "").strip() or os.path.join(os.path.expanduser("~"), "AppData", "Local")
        out = os.path.join(base, "DIYAI", "data")
        os.makedirs(out, exist_ok=True)
        return out


DATA_DIR = _resolve_data_dir()
BANS_PATH = os.path.join(DATA_DIR, "link_bans.json")
STATS_PATH = os.path.join(DATA_DIR, "link_stats.json")
POLICY_PATH = os.path.join(DATA_DIR, "link_policy.json")
USAGE_PATH = os.path.join(DATA_DIR, "link_usage.json")
ENDPOINTS_PATH = os.path.join(DATA_DIR, "endpoints.json")
SEEN_PATH = os.path.join(DATA_DIR, "link_seen.json")
KICK_LOG_PATH = os.path.join(DATA_DIR, "link_kick.log")
TRUST_PATH = os.path.join(DATA_DIR, "link_trust.json")
ROOM_KEYS_PATH = os.path.join(DATA_DIR, "link_rooms.json")
REJECT_LOG = os.path.join(DATA_DIR, "link_reject.log")
DAILY_PATH = os.path.join(DATA_DIR, "link_daily.json")
print("[wasabi-link] data dir: %s" % DATA_DIR, flush=True)

# 管理令牌：env 注入，不落码、不进日志、不进 URL；未设置时管理接口整体关闭。
ADMIN_TOKEN = os.environ.get("WASABI_LINK_ADMIN_TOKEN", "").strip()
# 管理面除回环外额外放行的公网 IP（逗号分隔）；默认仅回环可达。
LINK_ADMIN_ALLOW_IPS = [x.strip() for x in os.environ.get("LINK_ADMIN_ALLOW_IPS", "").split(",") if x.strip()]

DEFAULT_POLICY = {
    "adsOn": True,
    "dailyFreeMinutes": 30,
    "adRewardMinutes": 60,
    "dailyLimitMinutes": 0,
    "failGrantMinutes": 30,
    "failCooldownMinutes": 30,
    "forceStop": False,
    "notice": "",
    "updatedAt": 0,
    "updatedBy": "",
}

policy_lock = threading.RLock()
usage_lock = threading.RLock()
LOOP = None

# ---- 协议限额（与身份无关的转发/容量保护，原样保留）----
# HTTP 面没有任何一条路由需要大 body（转发走 WS，单帧 ≤32KB）。
# 5.0 起取消 P2P 业务数据大小上限（旧 8/20/32 MiB 三项不再作为业务闸门）；
# 客户端用运行时内存保护兜底，服务端这里只保留 HTTP API 的通用请求体上限。
MAX_BODY_BYTES = max(4096, int(os.environ.get("WASABI_LINK_MAX_BODY", str(256 * 1024))))
CHUNK_BYTES = 16 * 1024
REASSEMBLY_BYTES = None
MAX_PROXY_BODY_BYTES = None

ROOM_RE = re.compile(r"^[A-Z0-9]{4,16}$")
ID_RE = re.compile(r"^[A-Z2-7]{24}$")       # base32，120 bit，无签名/无时间戳/无防重放
MAX_ROOM_PEERS = max(2, int(os.environ.get("WASABI_MAX_ROOM_PEERS", "20")))
ROOM_NUMBER_DIGITS = max(4, min(16, int(os.environ.get("WASABI_LINK_ROOM_DIGITS", "8"))))
DEVICE_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")   # 仅用于用量上报的旧设备标识
MAX_MSG = 32 * 1024
ROLES = {"pc", "mobile"}

# ---- 4.6 限流阈值（均可由环境变量压低验收）----
IP_ROOMS_MAX = max(1, int(os.environ.get("WASABI_LINK_IP_ROOMS_MAX", "3")))
IP_CONN_PER_MIN = max(1, int(os.environ.get("WASABI_LINK_IP_CONN_PER_MIN", "30")))
MSG_PER_SEC = max(1, int(os.environ.get("WASABI_LINK_MSG_PER_SEC", "60")))
KICK_REPLACE_WINDOW = 15      # 秒：旧连接建立 15 秒内重连 → 静默顶掉；超时先推 replaced

# 连接并发准入（通用洪泛保护，与身份无关）
IP_LIMIT = max(20, min(50, int(os.environ.get("WASABI_LINK_IP_CONCURRENT", "40"))))
IP_QUEUE_MAX = int(os.environ.get("WASABI_LINK_IP_QUEUE", "120"))
GLOBAL_QUEUE_MAX = int(os.environ.get("WASABI_LINK_GLOBAL_QUEUE", "400"))
ADMIT_WAIT = float(os.environ.get("WASABI_LINK_ADMIT_WAIT", "10"))

BAN_SECONDS = int(os.environ.get("WASABI_LINK_BAN_SECONDS", "86400"))
KICK_SECONDS = int(os.environ.get("WASABI_LINK_KICK_SECONDS", "600"))
SIG_TYPES = {"offer", "answer", "candidate"}

# 旧的批量接入额度已移除；保留用量上报自身的速率桶。
USAGE_PER_IP = int(os.environ.get("WASABI_LINK_USAGE_PER_IP", "120"))
USAGE_PER_DEVICE = int(os.environ.get("WASABI_LINK_USAGE_PER_DEVICE", "60"))
USAGE_WINDOW = int(os.environ.get("WASABI_LINK_USAGE_WINDOW", "600"))
ADMIN_FAIL_MAX = int(os.environ.get("WASABI_LINK_ADMIN_FAIL", "8"))
ADMIN_FAIL_WINDOW = int(os.environ.get("WASABI_LINK_ADMIN_FAIL_WINDOW", "300"))

# 三端共用的协议版本与接入点顺序。
PROTOCOL_VERSION = "5.0.0"
LINK_ENDPOINTS = [
    "wss://jiemoai.work/link",
]
_ep_cache = {"mtime": 0.0, "endpoints": []}


def _normalize_ep_url(raw):
    s = str(raw if raw is not None else "").strip()
    m = re.match(r"^(wss?|https?):\/\/([^\/?#]+)(\/[^?#]*)?$", s, re.I)
    if not m:
        return ""
    scheme_raw = m.group(1).lower()
    scheme = "wss" if scheme_raw in ("wss", "https") else "ws"
    host = m.group(2).lower()
    path = m.group(3) or "/link"
    if not re.search(r"/link/?$", path, re.I):
        path = "/link"
    return "%s://%s%s" % (scheme, host, path)


def current_endpoints():
    """读取本地 endpoints.json（mtime 缓存），返回按顺序去重的接入点清单。"""
    try:
        st = os.stat(ENDPOINTS_PATH)
        if _ep_cache["mtime"] == st.st_mtime:
            return _ep_cache["endpoints"] or LINK_ENDPOINTS
        with open(ENDPOINTS_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        enabled = data.get("enabled", True)
        if isinstance(enabled, str):
            enabled = enabled.strip().lower() in ("true", "1", "on", "yes")
        raw_list = data.get("endpoints") if isinstance(data, dict) else None
        out = []
        if enabled and isinstance(raw_list, list):
            for item in raw_list[:8]:
                url = item.get("url") if isinstance(item, dict) else item
                norm = _normalize_ep_url(url)
                if norm and norm not in out:
                    out.append(norm)
        _ep_cache.update(mtime=st.st_mtime, endpoints=out)
        return out or LINK_ENDPOINTS
    except Exception:
        return _ep_cache["endpoints"] or LINK_ENDPOINTS

# 5.0：P2P 业务数据不再设 8 MiB 等应用层上限（None = unlimited）。
P2P_BODY_LIMIT = None

rooms = {}
closed_rooms = {}
ip_active = defaultdict(int)
ip_queued = defaultdict(int)
ip_conn_hits = defaultdict(deque)
usage_ip_hits = defaultdict(deque)
usage_dev_hits = defaultdict(deque)
admin_fail_hits = defaultdict(deque)
admin_lock_state = {}
stats = {"connections": 0, "joined": 0, "blocked": 0}
# 按天连接统计：{"YYYY-MM-DD": {"joins": n, "connects": n, "ips": [ip, ...]}}
daily = {}

state_lock = threading.RLock()

# 被顶事件留痕：写失败只累加内存计数，绝不允许拖垮顶号流程。
kick_log_failures = 0

# 最近出现记录（内存 + link_seen.json，7 天滚动，无设备库/无吊销/无容量上限）
seen = {}


def _require_env(names):
    missing = [n for n in names if not (os.environ.get(n) or "").strip()]
    if missing:
        msg = ("[wasabi-link] FATAL: 缺少必需环境变量 %s；拒绝启动（不做随机兜底）。"
               % ", ".join(missing))
        try:
            sys.stderr.write(msg + "\n")
            sys.stderr.flush()
            print(msg, file=sys.stderr, flush=True)
        except Exception:
            pass
        raise SystemExit(2)
    return True


_require_env(("WASABI_LINK_MAGIC",))

if not ADMIN_TOKEN:
    print("[wasabi-link] INFO: WASABI_LINK_ADMIN_TOKEN 未设置，管理接口（/admin）整体关闭。",
          flush=True)


def now_s():
    return int(time.time())


def _ver_tuple(ver):
    nums = []
    for part in re.split(r"[.-]", str(ver or "").strip()):
        if part.isdigit():
            nums.append(int(part))
        else:
            break
    return tuple(nums)


def gate_client_version(client_version):
    """版本门禁：返回 (ok, code)。

    4.7：老客户端（4.5/4.6）统一回 CLIENT_OUTDATED，并由调用方带上下载地址，
    不再用 bad_kid / version_too_old 这种“静默重试”式的答复——4.5 与 4.7 没有双协议，
    老客户端必须换包，得让它明确知道该去下载。
    """
    v = str(client_version or "").strip()
    if LINK_GATE_MODE == "observe":
        return True, "ok"
    if not v:
        return False, "CLIENT_OUTDATED"
    t = _ver_tuple(v)
    # 旧方案客户端只报构建号（如 "183"）：元组比较会得到 (183,) > (4,7,0) 而误放行。
    # 新方案版本号一律 4.x 起，首位 >= 100 即判定为旧方案构建号。
    if t and t[0] >= 100:
        return False, "CLIENT_OUTDATED"
    if t < _ver_tuple(LINK_MIN_VERSION):
        return False, "CLIENT_OUTDATED"
    return True, "ok"


def _mask_ip(ip):
    ip = str(ip or "")
    parts = ip.split(".")
    if len(parts) == 4:
        return ".".join(parts[:2] + ["*", "*"])
    return ip[:6] + "…"


def load_json(path, default, label=None):
    """加载 JSON 字典；文件缺失/损坏/缺权限时打 WARN 并回退 default，不抛异常。"""
    try:
        with open(path, "r", encoding="utf-8") as f:
            obj = json.load(f)
        return obj if isinstance(obj, dict) else default
    except Exception as exc:
        if label:
            print("[wasabi-link] WARN load %s %s failed: %r; start with empty default"
                  % (label, path, exc), flush=True)
        return default


def save_json(path, obj, label=None):
    """同目录临时文件 + os.replace 原子写（先 flush/fsync 再替换），权限 0600。"""
    tmp = path + ".tmp"
    try:
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
            f.flush()
            try:
                os.fsync(f.fileno())
            except Exception:
                pass
        try:
            os.chmod(tmp, 0o600)
        except Exception:
            pass
        os.replace(tmp, path)
        return True
    except Exception as exc:
        print("[wasabi-link] ERROR save %s %s failed: %s; in-memory record retained"
              % (label or "json", path, exc), flush=True)
        try:
            if os.path.exists(tmp):
                os.remove(tmp)
        except Exception:
            pass
        return False


try:
    os.makedirs(DATA_DIR, exist_ok=True)
except Exception as exc:
    print("[wasabi-link] WARN create DATA_DIR %s failed: %r" % (DATA_DIR, exc), flush=True)

with state_lock:
    bans = load_json(BANS_PATH, {"ips": {}, "devices": {}}, label="bans")
    if not isinstance(bans.get("ips"), dict):
        bans["ips"] = {}
    if not isinstance(bans.get("devices"), dict):
        bans["devices"] = {}

stats_total = load_json(STATS_PATH, {})
if isinstance(stats_total, dict):
    for _k in ("joined", "blocked"):
        try:
            stats[_k] = int(stats_total.get(_k) or 0)
        except Exception:
            pass
stats_total = dict(stats)

with policy_lock:
    policy = load_json(POLICY_PATH, dict(DEFAULT_POLICY))
    if not isinstance(policy, dict):
        policy = dict(DEFAULT_POLICY)
    for key, val in DEFAULT_POLICY.items():
        policy.setdefault(key, val)

with usage_lock:
    usage = load_json(USAGE_PATH, {"devices": {}})
    if not isinstance(usage, dict) or not isinstance(usage.get("devices"), dict):
        usage = {"devices": {}}

with state_lock:
    seen = load_json(SEEN_PATH, {}, label="seen")
    if not isinstance(seen, dict):
        seen = {}
    daily = load_json(DAILY_PATH, {}, label="daily")
    if not isinstance(daily, dict):
        daily = {}


def clamp_int(value, low, high, default):
    try:
        n = int(value)
    except Exception:
        return default
    return max(low, min(high, n))


def get_policy():
    with policy_lock:
        return dict(policy)


def apply_policy(body, who=""):
    """把管理页提交的策略合并进去，返回保存后的策略。"""
    p = get_policy()
    if "adsOn" in body:
        p["adsOn"] = bool(body.get("adsOn"))
    if "forceStop" in body:
        p["forceStop"] = bool(body.get("forceStop"))
    if "dailyFreeMinutes" in body:
        p["dailyFreeMinutes"] = clamp_int(body.get("dailyFreeMinutes"), 0, 1440, p["dailyFreeMinutes"])
    if "adRewardMinutes" in body:
        p["adRewardMinutes"] = clamp_int(body.get("adRewardMinutes"), 0, 1440, p["adRewardMinutes"])
    if "dailyLimitMinutes" in body:
        p["dailyLimitMinutes"] = clamp_int(body.get("dailyLimitMinutes"), 0, 1440, p["dailyLimitMinutes"])
    if "failGrantMinutes" in body:
        p["failGrantMinutes"] = clamp_int(body.get("failGrantMinutes"), 0, 1440, p["failGrantMinutes"])
    if "failCooldownMinutes" in body:
        p["failCooldownMinutes"] = clamp_int(body.get("failCooldownMinutes"), 0, 1440, p["failCooldownMinutes"])
    if "notice" in body:
        p["notice"] = str(body.get("notice") or "")[:80]
    p["updatedAt"] = now_s()
    p["updatedBy"] = str(who or "")[:64]
    with policy_lock:
        global policy
        policy = p
        save_json(POLICY_PATH, policy)
    return get_policy()


def usage_rate_ok(ip, did):
    now = time.monotonic()
    with state_lock:
        q = usage_ip_hits[ip]
        while q and now - q[0] > USAGE_WINDOW:
            q.popleft()
        if len(q) >= USAGE_PER_IP:
            return False
        q.append(now)
        dq = usage_dev_hits[did]
        while dq and now - dq[0] > USAGE_WINDOW:
            dq.popleft()
        if len(dq) >= USAGE_PER_DEVICE:
            return False
        dq.append(now)
    return True


def note_usage(body, ip):
    """手机端上报每日使用分钟数；按 设备+日 记最新值。"""
    did = str(body.get("deviceId") or "").strip()[:64]
    if not DEVICE_RE.match(did):
        return None
    day = str(body.get("day") or "")[:10]
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", day):
        day = time.strftime("%Y-%m-%d", time.gmtime(now_s() + 8 * 3600))
    minutes = clamp_int(body.get("minutes"), 0, 1440, 0)
    app = str(body.get("app") or "")[:40]
    model = str(body.get("model") or "")[:60]
    ver = str(body.get("ver") or "")[:20]
    ts = now_s()
    with usage_lock:
        dev = usage["devices"].get(did)
        if not isinstance(dev, dict):
            dev = {"firstSeen": ts, "days": {}}
        if not isinstance(dev.get("days"), dict):
            dev["days"] = {}
        dev["lastSeen"] = ts
        dev["ip"] = ip
        if app:
            dev["app"] = app
        if model:
            dev["model"] = model
        if ver:
            dev["ver"] = ver
        prev = 0
        old = dev["days"].get(day)
        if isinstance(old, dict):
            prev = clamp_int(old.get("minutes"), 0, 1440, 0)
        minutes = max(minutes, prev)
        dev["days"][day] = {"minutes": minutes, "at": ts}
        if len(dev["days"]) > 90:
            for d in sorted(dev["days"].keys())[:-90]:
                dev["days"].pop(d, None)
        usage["devices"][did] = dev
        save_json(USAGE_PATH, usage)
    return {"deviceId": did, "day": day, "minutes": minutes}


def usage_list(day=None):
    ts = now_s()
    if not day:
        day = time.strftime("%Y-%m-%d", time.gmtime(ts + 8 * 3600))
    rows = []
    with usage_lock:
        for did, dev in usage["devices"].items():
            if not isinstance(dev, dict):
                continue
            days = dev.get("days") if isinstance(dev.get("days"), dict) else {}
            rec = days.get(day) if isinstance(days.get(day), dict) else {}
            rows.append({
                "deviceId": did,
                "todayMinutes": int(rec.get("minutes") or 0),
                "minutes": int(rec.get("minutes") or 0),
                "day": day,
                "lastSeen": int(dev.get("lastSeen") or 0),
                "firstSeen": int(dev.get("firstSeen") or 0),
                "ip": dev.get("ip") or "",
                "app": dev.get("app") or "",
                "model": dev.get("model") or "",
                "ver": dev.get("ver") or "",
            })
    rows.sort(key=lambda r: (r["todayMinutes"], r["lastSeen"]), reverse=True)
    return rows


DAILY_KEEP_DAYS = 30


def today_day_key(ts=None):
    """UTC+8 日期串，口径与 usage_list 保持一致。"""
    return time.strftime("%Y-%m-%d", time.gmtime((ts or now_s()) + 8 * 3600))


def note_daily(kind, ip):
    """记一次入会(join)或一次握手准入(connect)；当日 IP 去重并入集合。"""
    ip = str(ip or "").strip()
    if not ip:
        return
    day = today_day_key()
    with state_lock:
        bucket = daily.get(day)
        if not isinstance(bucket, dict):
            bucket = {"joins": 0, "connects": 0, "ips": []}
            daily[day] = bucket
        ips = bucket.get("ips")
        if not isinstance(ips, list):
            ips = []
            bucket["ips"] = ips
        if kind == "join":
            bucket["joins"] = int(bucket.get("joins") or 0) + 1
        elif kind == "connect":
            bucket["connects"] = int(bucket.get("connects") or 0) + 1
        if ip and ip not in ips:
            ips.append(ip)
        if len(daily) > DAILY_KEEP_DAYS:
            for d in sorted(daily.keys())[:-DAILY_KEEP_DAYS]:
                daily.pop(d, None)


def daily_snapshot(day=None):
    """指定日明细（含 IP 列表）+ 最近 14 天汇总（不含 IP 列表）。"""
    day = day or today_day_key()
    out = {}
    with state_lock:
        for d, b in daily.items():
            if not isinstance(b, dict):
                continue
            ips = b.get("ips") if isinstance(b.get("ips"), list) else []
            out[d] = {
                "day": d,
                "joins": int(b.get("joins") or 0),
                "connects": int(b.get("connects") or 0),
                "ipCount": len(ips),
                "ips": list(ips),
            }
    today = out.get(day, {"day": day, "joins": 0, "connects": 0, "ipCount": 0, "ips": []})
    history = [dict(out[d]) for d in sorted(out.keys(), reverse=True)[:14]]
    for h in history:
        h.pop("ips", None)
    return {"day": day, "today": today, "history": history}


def device_snapshot():
    """当前房间里的 peer 快照；HTTP 线程读，事件循环写，用拷贝规避并发改动。"""
    out = []
    room_rows = []
    ts = time.time()
    with state_lock:
        try:
            items = [(room, r) for room, r in rooms.items()]
        except RuntimeError:
            items = []
        for room, r in items:
            peers = r.get("peers") if isinstance(r, dict) else None
            if not isinstance(peers, dict):
                continue
            try:
                pitems = list(peers.items())
            except RuntimeError:
                continue
            room_rows.append({"room": room, "peers": len(pitems)})
            for pid, p in pitems:
                if not isinstance(p, dict):
                    continue
                since = p.get("since") or ts
                out.append({
                    "room": room,
                    "peerId": pid,
                    "role": p.get("role") or "",
                    "deviceId": p.get("id") or "",
                    "clientVersion": p.get("clientVersion") or "",
                    "ip": p.get("ip") or "",
                    "multi": bool(p.get("multi")),
                    "since": int(since),
                    "lastSeen": int(p.get("lastSeen") or since),
                    "ageMs": int(max(0, ts - since) * 1000),
                    "msgs": int(p.get("msgs") or 0),
                })
    out.sort(key=lambda d: (d["room"], d["peerId"]))
    return out, room_rows


def close_peer(room, peer_id, code, reason):
    """跨线程关闭一条在线连接；HTTP 线程调用，close 必须投回事件循环。"""
    if LOOP is None:
        return False
    with state_lock:
        peer = rooms.get(room, {}).get("peers", {}).get(peer_id)
    if not isinstance(peer, dict):
        return False
    ws = peer.get("ws")
    if ws is None:
        return False
    try:
        asyncio.run_coroutine_threadsafe(ws.close(code=code, reason=reason), LOOP)
        return True
    except Exception:
        return False


def kick_peer(room, peer_id):
    return close_peer(room, peer_id, 4001, "admin kick")


def close_room(room, seconds=120):
    """关闭整个房间：先把房间标记为临时关闭，再断开所有 peer，不封禁设备。"""
    if LOOP is None:
        return 0
    room = str(room or "").upper()
    until = now_s() + max(10, min(3600, int(seconds or 120)))
    with state_lock:
        closed_rooms[room] = until
        rr = rooms.pop(room, None) or {}
        peers = list((rr.get("peers") or {}).items())
    closed = 0
    for _pid, peer in peers:
        ws = peer.get("ws") if isinstance(peer, dict) else None
        if ws is None:
            continue
        try:
            asyncio.run_coroutine_threadsafe(ws.close(code=4003, reason="room closed"), LOOP)
            closed += 1
        except Exception:
            pass
    return closed


def is_banned(ip, device_id=""):
    ts = now_s()
    with state_lock:
        if device_id and int(bans["devices"].get(device_id, 0)) > ts:
            return True
        if ip and int(bans["ips"].get(ip, 0)) > ts:
            return True
    return False


def ban_ip(ip, seconds=BAN_SECONDS):
    if not ip:
        return
    with state_lock:
        bans["ips"][ip] = now_s() + max(60, int(seconds))
        save_json(BANS_PATH, bans)


def ban_device(device_id, seconds=BAN_SECONDS, ip=None):
    if not device_id:
        return
    with state_lock:
        bans["devices"][device_id] = now_s() + max(60, int(seconds))
        if ip:
            bans.setdefault("pairs", {})[device_id] = str(ip)
        save_json(BANS_PATH, bans)


# ---------- 最近出现记录 link_seen.json ----------

def record_seen(sid, ip, platform, ver):
    """入房成功后写入/更新；超过 7 天未见的条目在本次写入时清理。原子写 0600。"""
    global seen
    ts = now_s()
    cutoff = ts - 7 * 86400
    with state_lock:
        ent = seen.get(sid)
        if isinstance(ent, dict):
            ent["last"] = ts
            ent["ip"] = ip
            ent["platform"] = platform
            ent["ver"] = ver
        else:
            seen[sid] = {"first": ts, "last": ts, "ip": ip, "platform": platform, "ver": ver}
        for k in list(seen):
            if int(seen[k].get("last", 0)) < cutoff:
                seen.pop(k, None)
        snapshot = dict(seen)
    save_json(SEEN_PATH, snapshot, label="seen")


# ---------- 被顶事件留痕 link_kick.log ----------

def log_kick(room, victim_id, new_ip, ua):
    """追加一行被顶事件；24h 滚动裁剪；写失败吞掉并累加 kick_log_failures。

    用途：用户报「我被人顶了」时，能从日志里查到对端 IP、时间与被顶号前缀。
    列（制表符分隔，固定 5 列）：ts \\t room \\t victim_id_prefix \\t new_ip \\t ua_hash
    """
    global kick_log_failures
    try:
        ua_hash = "-" if not ua else hashlib.sha256(ua.encode("utf-8")).hexdigest()[:12]
        prefix = str(victim_id)[:6]
        line = "\t".join([str(now_s()), room, prefix, str(new_ip), ua_hash]) + "\n"
        cutoff = now_s() - 86400
        keep = []
        if os.path.isfile(KICK_LOG_PATH):
            with open(KICK_LOG_PATH, "r", encoding="utf-8") as f:
                for ln in f:
                    parts = ln.rstrip("\n").split("\t")
                    try:
                        if int(parts[0]) >= cutoff:
                            keep.append(ln if ln.endswith("\n") else ln + "\n")
                    except Exception:
                        continue
        keep.append(line)
        tmp = KICK_LOG_PATH + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.writelines(keep)
            f.flush()
            try:
                os.fsync(f.fileno())
            except Exception:
                pass
        try:
            os.chmod(tmp, 0o600)
        except Exception:
            pass
        os.replace(tmp, KICK_LOG_PATH)
    except Exception:
        kick_log_failures += 1


def note_reject(ip, ua, code, extra=""):
    """拒绝留痕；4.6 起不再携带组件身份字段（旧标识截断/注入清洗问题随之消失）。"""
    try:
        line = "%s\t%s\t-\t-\t%s\t%s\t%s\n" % (
            time.strftime("%Y-%m-%dT%H:%M:%S"), code, ip or "-",
            (ua or "-")[:120].replace("\t", " "), extra)
        newfile = not os.path.isfile(REJECT_LOG)
        fd = os.open(REJECT_LOG, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
        try:
            os.write(fd, line.encode("utf-8"))
        finally:
            os.close(fd)
        if newfile:
            try:
                os.chmod(REJECT_LOG, 0o600)
            except Exception:
                pass
    except Exception:
        pass


def _ua_of(ws):
    try:
        h = getattr(ws, "request_headers", None) or {}
        return str(h.get("User-Agent") or "")
    except Exception:
        return ""


# ---------- 4.6 限流 ----------

def ip_conn_rate_ok(ip):
    """单 IP 连接速率：滑动 60s 窗口，超限返回 False。"""
    now = time.monotonic()
    with state_lock:
        q = ip_conn_hits[ip]
        while q and now - q[0] > 60:
            q.popleft()
        if len(q) >= IP_CONN_PER_MIN:
            return False
        q.append(now)
        return True


def ip_room_slot_ok(ip, room):
    """单 IP 并发房间数：同 IP 已在目标房间不算新占；第 4 个不同房间拒绝。"""
    with state_lock:
        occupied = set()
        for rn, rr in rooms.items():
            for p in rr.get("peers", {}).values():
                if p.get("ip") == ip:
                    occupied.add(rn)
                    break
        if room in occupied:
            return True
        return len(occupied) < IP_ROOMS_MAX


# ---------- 准入队列（通用并发保护）----------

async def admit(ws, ip):
    """每 IP 并发满时排队；排队超时才关闭，不立刻拒绝正常用户。"""
    if is_banned(ip):
        stats["blocked"] += 1
        await ws.close(code=1008, reason="")
        return False

    if sum(ip_queued.values()) >= GLOBAL_QUEUE_MAX:
        stats["blocked"] += 1
        await ws.close(code=1013, reason="busy")
        return False
    if ip_active[ip] >= IP_LIMIT:
        if ip_queued[ip] >= IP_QUEUE_MAX:
            stats["blocked"] += 1
            await asyncio.sleep(0.2)
            await ws.close(code=1013, reason="busy")
            return False
        ip_queued[ip] += 1
        deadline = time.monotonic() + ADMIT_WAIT
        try:
            while time.monotonic() < deadline:
                if ip_active[ip] < IP_LIMIT:
                    break
                await asyncio.sleep(0.25)
            else:
                stats["blocked"] += 1
                await ws.close(code=1013, reason="busy")
                return False
        finally:
            ip_queued[ip] -= 1
            if ip_queued[ip] <= 0:
                ip_queued.pop(ip, None)

    ip_active[ip] += 1
    stats["connections"] += 1
    note_daily("connect", ip)
    return True


def release(ip):
    if ip and ip_active.get(ip, 0) > 0:
        ip_active[ip] -= 1
        if ip_active[ip] <= 0:
            ip_active.pop(ip, None)
    stats["connections"] = max(0, stats["connections"] - 1)


def _peer_is_loopback(ws):
    try:
        host = str(ws.remote_address[0])
        import ipaddress
        return ipaddress.ip_address(host).is_loopback
    except Exception:
        return False


def client_ip(ws):
    headers = None
    req = getattr(ws, "request", None)
    if req is not None:
        headers = getattr(req, "headers", None)
    if headers is None:
        headers = getattr(ws, "request_headers", None)
    ip = ""
    if headers and _peer_is_loopback(ws):
        try:
            ip = (headers.get("X-Real-IP") or headers.get("x-real-ip") or "").strip()
        except Exception:
            ip = ""
        if not ip:
            try:
                xff = (headers.get("X-Forwarded-For") or headers.get("x-forwarded-for") or "").strip()
                if xff:
                    ip = xff.split(",")[0].strip()
            except Exception:
                ip = ""
    if not ip:
        try:
            ip = str(ws.remote_address[0])
        except Exception:
            ip = "unknown"
    try:
        import ipaddress
        return str(ipaddress.ip_address(ip))
    except Exception:
        return ip[:64] or "unknown"


def _client_origin(ws):
    headers = None
    req = getattr(ws, "request", None)
    if req is not None:
        headers = getattr(req, "headers", None)
    if headers is None:
        headers = getattr(ws, "request_headers", None)
    if not headers:
        return ""
    try:
        value = headers.get("Origin") or headers.get("origin") or ""
    except Exception:
        value = ""
    return str(value).strip()


def _admin_ip_allowed(ip):
    if not ip or ip == "unknown":
        return False
    try:
        import ipaddress
        if ipaddress.ip_address(ip).is_loopback:
            return True
    except Exception:
        pass
    return ip in LINK_ADMIN_ALLOW_IPS


# Origin 不是认证边界，只做来源侧降噪；认证一律靠 P-256 密钥与手机担保（见 4.7 身份段）。
# 语义约定（4.7.1）：
#   - 空 Origin：非浏览器客户端（Python/CLI/原生）不发该头，**有意放行**。
#   - "null"：opaque origin 的序列化值（ArkWeb 的 resource:// 页、sandbox iframe、data:、file: 都发它），
#     不具备任何区分能力 → 只允许出现在 **join 握手且 kind=mobile**；HTTP 接口（/link/pair/*、/link/admin/*）
#     与 kind=pc 的 join 一律拒绝，回 ORIGIN_NOT_ALLOWED。
#   - 其余 Origin：**精确相等**匹配白名单，不做任何前缀放行
#     （旧实现的 `origin.startswith(a + "/")` 已删除：白名单里全部是裸 origin，没有任何一条依赖子路径，
#      前缀匹配只会让 https://jiemoai.work.evil.example 之类的近似串在将来某个配置下手滑放进来）。
NULL_ORIGIN = "null"


def _origin_list():
    allow = os.environ.get("WASABI_LINK_ORIGINS", "").strip()
    return [a.strip().rstrip("/") for a in allow.split(",") if a.strip()]


def _origin_exact(origin):
    """精确相等（大小写敏感，符合 Origin 头的实际语义）。"""
    return origin in _origin_list()


def http_origin_allowed(origin):
    """HTTP 接口（/link/pair/*、/link/admin/*）：空 Origin 放行，null 一律拒绝，其余精确匹配。"""
    origin = (origin or "").strip()
    if not origin:
        return True                      # 非浏览器客户端；有意为之，见段首注释
    if origin == NULL_ORIGIN:
        return False                     # opaque origin 不得调用配对/管理接口
    return _origin_exact(origin)


def origin_allowed(ws):
    """WS 握手：空 Origin 放行；null 放行到 role 判定处再收紧；其余精确匹配。"""
    origin = _client_origin(ws)
    if not origin:
        return True                      # 非浏览器客户端；有意为之
    if origin == NULL_ORIGIN:
        return True                      # 延后到 role 判定（只允许 mobile，见 handler）
    allowed = _origin_list()
    if not allowed:
        return _peer_is_loopback(ws)     # 未配置白名单时仅信回环
    return _origin_exact(origin)


async def send(ws, obj):
    try:
        await ws.send(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
    except Exception:
        pass


async def send_many(items):
    for ws, obj in items:
        await send(ws, obj)


def norm_peer(value):
    return str(value or "").strip().upper()


def clean_sig(data):
    if not isinstance(data, dict):
        return None
    t = data.get("type")
    if t not in SIG_TYPES:
        return None
    if t in ("offer", "answer"):
        sdp = data.get("sdp")
        if not isinstance(sdp, str) or not sdp:
            return None
        return {"type": t, "sdp": sdp}
    cand = data.get("candidate")
    if not isinstance(cand, (dict, str)) or not cand:
        return None
    return {"type": "candidate", "candidate": cand}


# ==================== 4.7 身份：P-256 密钥对 + 手机担保 ====================
# 约定：
#   pubkey 一律是 65 字节未压缩点（0x04||X||Y）的 base64url 无填充；
#   id     = base32nopad(SHA256(pubkey_65B)[:15])，24 字符，服务端必须自己复算；
#   sig    = IEEE P1363 raw r||s（各 32 字节），转 DER 后才交给 cryptography。
PAIR_CODE_TTL = int(os.environ.get("WASABI_LINK_PAIR_TTL", "300"))
PAIR_MAX_PER_APPROVER = int(os.environ.get("WASABI_LINK_PAIR_MAX", "2"))
PAIR_IP_PER_MIN = int(os.environ.get("WASABI_LINK_PAIR_IP_PER_MIN", "10"))
PAIR_MAX_CODES_PER_IP = int(os.environ.get("WASABI_LINK_PAIR_CODES_PER_IP", "8"))
PAIR_BODY_MAX = 4096          # /link/pair/* 请求体上限：三个接口的正常报文都 < 1KB
JOIN_TS_SKEW = int(os.environ.get("WASABI_LINK_JOIN_SKEW", "120"))
NONCE_TTL = 300
NONCE_RE = re.compile(r"^[A-Za-z0-9._-]{8,64}$")

trust_lock = threading.RLock()
trust = {"schema": 1, "pcs": {}}
pair_lock = threading.RLock()
pair_codes = {}
pair_ip_hits = defaultdict(deque)
nonce_lock = threading.RLock()
nonce_seen = {}


def b64u_decode(value):
    s = str(value or "").strip()
    if not s:
        return b""
    pad = "=" * (-len(s) % 4)
    try:
        return base64.urlsafe_b64decode((s + pad).encode("ascii"))
    except Exception:
        return b""


def b64u_encode(raw):
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def pubkey_from_b64(value):
    """base64url → (公钥对象, 65 字节原始点)。非法一律 (None, b"")。"""
    if not HAVE_CRYPTO:
        return None, b""
    raw = b64u_decode(value)
    if len(raw) != 65 or raw[0] != 0x04:
        return None, b""
    try:
        return ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), raw), raw
    except Exception:
        return None, b""


def device_id_from_pub(raw):
    return base64.b32encode(hashlib.sha256(raw).digest()[:15]).decode("ascii").rstrip("=")


def verify_p1363(pub, message, sig_b64):
    """P1363 raw(r||s) → DER → ECDSA(P-256, SHA256) 验签。"""
    if not HAVE_CRYPTO or pub is None:
        return False
    sig = b64u_decode(sig_b64)
    if len(sig) != 64:
        return False
    r = int.from_bytes(sig[:32], "big")
    s = int.from_bytes(sig[32:], "big")
    if r <= 0 or s <= 0:
        return False
    try:
        der = encode_dss_signature(r, s)
        pub.verify(der, message, ec.ECDSA(hashes.SHA256()))
        return True
    except InvalidSignature:
        return False
    except Exception:
        return False


def nonce_fresh(nonce, ident):
    """nonce 一次性：同 (id, nonce) 在 NONCE_TTL 内重复即判重放。"""
    nonce = str(nonce or "")
    if not NONCE_RE.match(nonce):
        return False
    now = now_s()
    key = str(ident) + "|" + nonce
    with nonce_lock:
        if len(nonce_seen) > 4096:
            for k, ts in list(nonce_seen.items()):
                if now - ts > NONCE_TTL:
                    nonce_seen.pop(k, None)
        if key in nonce_seen:
            return False
        nonce_seen[key] = now
    return True


def trust_load():
    global trust
    data = load_json(TRUST_PATH, {"schema": 1, "pcs": {}})
    if not isinstance(data, dict) or not isinstance(data.get("pcs"), dict):
        # 损坏不影响启动：先留档再重建空表。
        try:
            os.replace(TRUST_PATH, TRUST_PATH + ".corrupt-%d" % now_s())
        except Exception:
            pass
        data = {"schema": 1, "pcs": {}}
    with trust_lock:
        trust = data
        trust.setdefault("pcs", {})
        trust["schema"] = 1
    return trust


def trust_save():
    with trust_lock:
        payload = {"schema": 1, "pcs": dict(trust.get("pcs") or {})}
    try:
        save_json(TRUST_PATH, payload)
        os.chmod(TRUST_PATH, 0o600)
    except Exception as e:
        print("[wasabi-link] WARN trust save failed: %r" % (e,), flush=True)


def trust_get(pc_pub):
    with trust_lock:
        rec = (trust.get("pcs") or {}).get(str(pc_pub))
        return dict(rec) if isinstance(rec, dict) else None


def trust_is_active(pc_pub):
    rec = trust_get(pc_pub)
    return bool(rec) and not bool(rec.get("revoked"))


def approver_active_count(approver_pub):
    """名额实时统计：只数 revoked != True 的，不缓存。"""
    n = 0
    with trust_lock:
        for rec in (trust.get("pcs") or {}).values():
            if isinstance(rec, dict) and not rec.get("revoked") and rec.get("approver_pub") == str(approver_pub):
                n += 1
    return n


def trust_touch(pc_pub, ts=None):
    """更新 last_seen；落盘按 60 秒节流，避免 PC 每 15 秒重连都整表重写。

    掉电最多丢 60 秒的 last_seen，它是展示字段，不是判定字段。
    """
    now = int(ts or now_s())
    dirty = False
    with trust_lock:
        rec = (trust.get("pcs") or {}).get(str(pc_pub))
        if isinstance(rec, dict):
            prev = int(rec.get("last_seen") or 0)
            rec["last_seen"] = now
            dirty = (now - prev) >= 60
    if dirty:
        try:
            trust_save()
        except Exception:
            pass


def _trust_find(pc_pub, pc_id):
    """按 pc_pub 优先、pc_id 兜底在信任表里定位 (pc_pub, record 拷贝)。

    供 PC 自查 / 自撤销使用：客户端可能只带 pc_id（公钥就在自己那条记录里），
    也可能同时带上 pc_pub。找不到时返回 ("", None)。
    """
    pc_pub = str(pc_pub or "").strip()
    pc_id = str(pc_id or "").strip().upper()
    with trust_lock:
        pcs = dict(trust.get("pcs") or {})
    if pc_pub and pc_pub in pcs:
        rec = pcs[pc_pub]
        return pc_pub, (dict(rec) if isinstance(rec, dict) else None)
    if pc_id:
        for k, rec in pcs.items():
            if not isinstance(rec, dict):
                continue
            _pub, raw_k = pubkey_from_b64(k)
            if _pub is not None and device_id_from_pub(raw_k) == pc_id:
                return k, dict(rec)
    return "", None


def _close_peers_by_pub(pc_pub):
    """断开指定公钥当前所有在线 peer（撤销后立即生效，4003=未授权）。返回关闭条数。"""
    targets = []
    with state_lock:
        for rname, rr in list(rooms.items()):
            for pid, peer in list((rr.get("peers") or {}).items()):
                if isinstance(peer, dict) and str(peer.get("pub") or "") == pc_pub:
                    targets.append((rname, pid))
    closed = 0
    for rname, pid in targets:
        if close_peer(rname, pid, 4003, "revoked"):
            closed += 1
    return closed


def _new_pair_code():
    return base64.b32encode(secrets.token_bytes(5)).decode("ascii").rstrip("=")[:8]


def pair_issue(pc_pub, ip):
    """给未授权的 PC 发码；同一台 PC 未过期就复用原码。

    只按 pc_pub 认，不看连接 nonce：PC 端（ui47boot.js）在码有效期内每 15 秒重连
    换新 nonce，4.7.1 早期按 (pc_pub, nonce) 复用，导致每次重连都新开一个码——
    屏幕上一直是旧码、码表里堆一串新码，4096 条上限被自己的重试挤爆，别人正在
    输入的码会被淘汰。
    """
    now = now_s()
    with pair_lock:
        # 只清过期项：已用但未过期的码必须留着，否则重复提交会被误报成 PAIR_BAD_CODE
        # 而不是 PAIR_CONSUMED（三态里 CONSUMED 就变成了不可达状态）。
        for c, rec in list(pair_codes.items()):
            if rec.get("expires", 0) <= now:
                pair_codes.pop(c, None)
        if len(pair_codes) > 4096:
            for c in sorted(pair_codes, key=lambda k: pair_codes[k].get("created", 0))[:1024]:
                pair_codes.pop(c, None)
        for c, rec in pair_codes.items():
            if not rec.get("used") and rec.get("pc_pub") == pc_pub:
                return c, int(rec["expires"] - now)
        # 单 IP 活跃码上限：一个来源刷码时只淘汰它自己的，不挤占全局码表。
        own = [(c, rec) for c, rec in pair_codes.items() if rec.get("ip") == ip]
        if len(own) >= PAIR_MAX_CODES_PER_IP:
            for c, _rec in sorted(own, key=lambda kv: kv[1].get("created", 0))[:len(own) - PAIR_MAX_CODES_PER_IP + 1]:
                pair_codes.pop(c, None)
        code = _new_pair_code()
        while code in pair_codes:
            code = _new_pair_code()
        pair_codes[code] = {"pc_pub": pc_pub, "ip": ip,
                            "created": now, "expires": now + PAIR_CODE_TTL,
                            "used": False, "used_ts": 0}
        return code, PAIR_CODE_TTL


def pair_grant(code, ap_pub, ap_id):
    """原子完成：校验码 → 反查 PC 公钥 → 名额 → 消费 → 写信任表。

    4.7 把 check / 名额 / consume / 写表 分散在四段、四把锁之外：
      - 两个同码请求可同时通过校验与名额判定 → 一个码写两套信任；
      - 同一 approver 的两个不同码可同时看到 count=1 → 突破 2 台名额；
      - trust_save 是「锁内拷贝、锁外落盘」，两次写并发会丢记录。
    这些在 ThreadingHTTPServer 下是真并发，不是理论问题。
    """
    now = now_s()
    with pair_lock:
        rec = pair_codes.get(str(code))
        if rec is None:
            return False, "PAIR_BAD_CODE", None
        if rec.get("used"):
            return False, "PAIR_CONSUMED", None
        if rec.get("expires", 0) <= now:
            pair_codes.pop(str(code), None)
            return False, "PAIR_EXPIRED", None
        # 唯一信任来源：码表里登记的那台 PC 的公钥。
        pc_pub = str(rec.get("pc_pub") or "")
        pub_p, raw_p = pubkey_from_b64(pc_pub)
        if pub_p is None:
            # 码表脏数据：不写信任表，按坏码处理。
            return False, "PAIR_BAD_CODE", None
        pc_id = device_id_from_pub(raw_p)
        with trust_lock:
            prev = (trust.get("pcs") or {}).get(pc_pub)
            same = (isinstance(prev, dict) and not prev.get("revoked")
                    and prev.get("approver_pub") == ap_pub)
            # 已在本 approver 名下的同一台 PC 重批：不占新名额，直接刷新。
            if not same and approver_active_count(ap_pub) >= PAIR_MAX_PER_APPROVER:
                return False, "PAIR_LIMIT", None
            rec["used"] = True
            rec["used_ts"] = now
            trust.setdefault("pcs", {})[pc_pub] = {
                "approver_pub": ap_pub,
                "approver_id": ap_id,
                "ts": now,
                "revoked": False,
                "revoked_ts": 0,
                "last_seen": 0,
            }
            snapshot = {"schema": 1, "pcs": dict(trust.get("pcs") or {})}
            save_json(TRUST_PATH, snapshot)
    try:
        os.chmod(TRUST_PATH, 0o600)
    except Exception:
        pass
    return True, "ok", {"pc_id": pc_id, "ts": now}


def pair_ip_ok(ip):
    now = time.monotonic()
    with pair_lock:
        q = pair_ip_hits[ip]
        while q and now - q[0] > 60.0:
            q.popleft()
        if len(q) >= PAIR_IP_PER_MIN:
            return False
        q.append(now)
    return True


# ==================== 5.0 房间号 + key：服务器分配房间 ====================
# 5.0 新式房间与 4.7 旧式房间并存：
#   - 创建：WS 首帧 t="create"；服务器分配 8 位字母+数字混搭房间号，成功响应即 joined。
#   - key 可由创建者自定义（4-32 位 A-Z0-9）；留空则服务器生成随机 key。
#   - 加入：WS join 首帧带 room + key；PC 端还须先被手机授权，授权后 keyed 房间不再做逐端配对/信任。
#   - 旧 4.7 房间（房间记录不存在且客户端不带 key）继续走原来的配对/信任路径。
#   - 文件只保存盐和 PBKDF2 摘要，不保存 key 明文。
ROOM_KEY_MIN = 4
ROOM_KEY_MAX = 32
ROOM_KEY_RE = re.compile(r"^[A-Z0-9]{4,32}$")
ROOM_KEY_GENERATED_BYTES = 12
ROOM_KEY_TTL_SECONDS = max(60, int(os.environ.get("WASABI_LINK_ROOM_TTL", str(7 * 86400))))
ROOM_CREATE_PER_IP = max(1, int(os.environ.get("WASABI_LINK_ROOM_CREATE_PER_IP", "20")))
ROOM_CREATE_WINDOW = max(1, int(os.environ.get("WASABI_LINK_ROOM_CREATE_WINDOW", "600")))
MAX_KEYED_ROOMS = max(1, int(os.environ.get("WASABI_LINK_MAX_KEYED_ROOMS", "100000")))
ROOM_KEY_ITERATIONS = max(1000, int(os.environ.get("WASABI_LINK_ROOM_KEY_ITERATIONS", "120000")))

room_keys = {"schema": 1, "rooms": {}}
room_create_hits = defaultdict(deque)


def normalize_room_key(value):
    """与 5.0 客户端 normalizeKey 同口径：去首尾空白、转大写。"""
    if value is None:
        return ""
    if not isinstance(value, str):
        value = str(value)
    return value.strip().upper()


def room_key_valid(key):
    return bool(ROOM_KEY_RE.match(str(key or "")))


def _room_key_custom(value):
    """返回规范化后的自定义 key；空串表示要服务器生成；None 表示非法。"""
    s = normalize_room_key(value)
    if not s:
        return ""
    return s if room_key_valid(s) else None


def _new_room_key_value():
    # 与房间号生成同一思路：避免 0/O、1/I/L 等易读错字符；保证字母与数字混搭。
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    for _ in range(128):
        key = "".join(secrets.choice(alphabet) for _ in range(ROOM_KEY_GENERATED_BYTES))
        if any(ch.isalpha() for ch in key) and any(ch.isdigit() for ch in key):
            return key
    return key


def _room_key_digest(key, salt, iterations=None):
    iters = int(iterations or ROOM_KEY_ITERATIONS)
    return hashlib.pbkdf2_hmac("sha256", str(key).encode("utf-8"), salt,
                               iters, dklen=32).hex()


def _purge_expired_room_keys_locked(now):
    """调用方持 state_lock。只清理已过期且没有在线 peer 的房间。"""
    rmap = room_keys.get("rooms") or {}
    removed = 0
    for rn, rec in list(rmap.items()):
        if not isinstance(rec, dict):
            rmap.pop(rn, None)
            removed += 1
            continue
        if int(rec.get("expires") or 0) > now:
            continue
        active = False
        rr = rooms.get(rn)
        if isinstance(rr, dict) and rr.get("peers"):
            active = True
        if not active:
            rmap.pop(rn, None)
            removed += 1
    return removed


def room_keys_load():
    global room_keys
    data = load_json(ROOM_KEYS_PATH, {"schema": 1, "rooms": {}})
    if not isinstance(data, dict) or not isinstance(data.get("rooms"), dict):
        try:
            os.replace(ROOM_KEYS_PATH, ROOM_KEYS_PATH + ".corrupt-%d" % now_s())
        except Exception:
            pass
        data = {"schema": 1, "rooms": {}}
    now = now_s()
    clean = {}
    for rn, rec in (data.get("rooms") or {}).items():
        rn = str(rn or "").strip().upper()
        if not ROOM_RE.match(rn) or not isinstance(rec, dict):
            continue
        salt = str(rec.get("salt") or "")
        digest = str(rec.get("hash") or "")
        if not salt or not digest:
            continue
        try:
            expires = int(rec.get("expires") or 0)
            created = int(rec.get("created") or now)
            last = int(rec.get("lastSeen") or created)
            iters = int(rec.get("iters") or ROOM_KEY_ITERATIONS)
        except Exception:
            continue
        if expires <= now:
            continue
        clean[rn] = {"salt": salt, "hash": digest, "created": created,
                     "lastSeen": last, "expires": expires, "iters": iters}
    with state_lock:
        room_keys = {"schema": 1, "rooms": clean}
    try:
        if clean:
            os.chmod(ROOM_KEYS_PATH, 0o600)
    except Exception:
        pass
    return room_keys


def room_keys_save():
    with state_lock:
        snapshot = {"schema": 1,
                    "rooms": {str(k): dict(v) for k, v in (room_keys.get("rooms") or {}).items()
                              if isinstance(v, dict)}}
    try:
        save_json(ROOM_KEYS_PATH, snapshot, "room keys")
        os.chmod(ROOM_KEYS_PATH, 0o600)
        return True
    except Exception as e:
        try:
            print("[wasabi-link] WARN room keys save failed: %r" % (e,), flush=True)
        except Exception:
            pass
        return False


def room_keys_cleanup():
    with state_lock:
        return _purge_expired_room_keys_locked(now_s())


def room_create_rate_ok(ip):
    now_mono = time.monotonic()
    with state_lock:
        q = room_create_hits[ip]
        while q and now_mono - q[0] > ROOM_CREATE_WINDOW:
            q.popleft()
        if len(q) >= ROOM_CREATE_PER_IP:
            return False
        q.append(now_mono)
    return True


def _new_room_number_locked():
    """调用方持 state_lock；返回服务器分配的未使用房间号（字母+数字混搭）。"""
    length = ROOM_NUMBER_DIGITS
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    for _ in range(512):
        chars = [secrets.choice(alphabet) for _ in range(length)]
        if not any(ch.isalpha() for ch in chars) or not any(ch.isdigit() for ch in chars):
            continue
        room = "".join(chars)
        if room in rooms or room in closed_rooms or room in (room_keys.get("rooms") or {}):
            continue
        return room
    raise RuntimeError("room number exhausted")


def create_keyed_room(requested_key):
    key = _room_key_custom(requested_key)
    if key is None:
        return False, "KEY_INVALID", None
    generated = not key
    if generated:
        key = _new_room_key_value()
    salt_raw = secrets.token_bytes(16)
    salt_txt = b64u_encode(salt_raw)
    digest = _room_key_digest(key, salt_raw, ROOM_KEY_ITERATIONS)
    now = now_s()
    with state_lock:
        _purge_expired_room_keys_locked(now)
        rmap = room_keys.get("rooms")
        if not isinstance(rmap, dict):
            rmap = {}
            room_keys["rooms"] = rmap
        if len(rmap) >= MAX_KEYED_ROOMS:
            return False, "ROOM_LIMIT", None
        try:
            room = _new_room_number_locked()
        except RuntimeError:
            return False, "ROOM_NUMBER_EXHAUSTED", None
        rmap[room] = {"salt": salt_txt, "hash": digest, "created": now,
                      "lastSeen": now, "expires": now + ROOM_KEY_TTL_SECONDS,
                      "iters": ROOM_KEY_ITERATIONS}
    room_keys_save()
    return True, "ok", {"room": room, "key": key, "keyGenerated": generated,
                        "createdAt": now, "expiresAt": now + ROOM_KEY_TTL_SECONDS,
                        "ttl": ROOM_KEY_TTL_SECONDS}


def _load_room_key_record(room):
    """读取未过期（或仍有人在线）的新房间记录；过期空房会在锁内移除。"""
    now = now_s()
    should_save = False
    with state_lock:
        rec = (room_keys.get("rooms") or {}).get(room)
        if not isinstance(rec, dict):
            return None
        active = bool((rooms.get(room) or {}).get("peers"))
        if int(rec.get("expires") or 0) <= now and not active:
            room_keys["rooms"].pop(room, None)
            should_save = True
            copy = None
        else:
            copy = dict(rec)
    if should_save:
        room_keys_save()
    return copy


def room_key_exists(room):
    return _load_room_key_record(room) is not None


def check_keyed_room_access(room, key):
    """新 5.0 join 的 key 校验；返回空串表示通过，否则返回 5.0 错误码。"""
    key = normalize_room_key(key)
    if not key:
        return "KEY_REQUIRED"
    if not room_key_valid(key):
        return "KEY_INVALID"
    rec = _load_room_key_record(room)
    if rec is None:
        return "ROOM_NOT_FOUND"
    salt_txt = str(rec.get("salt") or "")
    stored = str(rec.get("hash") or "")
    try:
        iters = int(rec.get("iters") or ROOM_KEY_ITERATIONS)
    except Exception:
        iters = ROOM_KEY_ITERATIONS
    try:
        salt = b64u_decode(salt_txt)
        candidate = _room_key_digest(key, salt, iters)
    except Exception:
        return "KEY_INVALID"
    if not hmac.compare_digest(candidate, stored):
        return "BAD_KEY"
    now = now_s()
    with state_lock:
        cur = (room_keys.get("rooms") or {}).get(room)
        if not isinstance(cur, dict):
            return "ROOM_NOT_FOUND"
        cur["lastSeen"] = now
        cur["expires"] = now + ROOM_KEY_TTL_SECONDS
    room_keys_save()
    return ""


def verify_join_identity(msg, frame_type="join", key=None):
    """身份校验。顺序固定：role/id/公钥/指纹 → 时间 → 重放 → 验签。

    frame_type='join' 且 key=None  ：4.7 旧签名域（不带 key）。
    frame_type='join' 且 key!=None ：5.0 签名域（带 room + key）。
    frame_type='create'            ：5.0 创建帧签名域（不带 room，带 key）。
    """
    role = str(msg.get("role") or "").lower()
    if role not in ROLES:
        return False, "ID_INVALID", None
    sid = str(msg.get("id") or "").strip().upper()
    if not ID_RE.match(sid):
        return False, "ID_INVALID", None
    pub, raw = pubkey_from_b64(msg.get("pubkey"))
    if pub is None:
        return False, "ID_INVALID", None
    if device_id_from_pub(raw) != sid:
        return False, "ID_INVALID", None
    try:
        ts = int(msg.get("ts"))
    except Exception:
        return False, "BAD_SIG", None
    if abs(now_s() - ts) > JOIN_TS_SKEW:
        return False, "BAD_SIG", None
    nonce = str(msg.get("nonce") or "")
    if frame_type == "create":
        payload = ("create|" + role + "|" + sid + "|" + str(key or "") + "|" +
                   str(ts) + "|" + nonce).encode("utf-8")
    else:
        room = str(msg.get("room") or "").strip().upper()
        if key is not None:
            payload = ("join|" + role + "|" + sid + "|" + room + "|" + str(key) + "|" +
                       str(ts) + "|" + nonce).encode("utf-8")
        else:
            payload = ("join|" + role + "|" + sid + "|" + room + "|" + str(ts) + "|" +
                       nonce).encode("utf-8")
    if not verify_p1363(pub, payload, msg.get("sig")):
        return False, "BAD_SIG", None
    if not nonce_fresh(nonce, sid):
        return False, "BAD_SIG", None
    return True, "ok", {"id": sid, "role": role, "pub": pub, "pub_b64": b64u_encode(raw)}


trust_load()  # 信任表：此处已在函数定义之后，可安全调用
room_keys_load()

async def handler(ws, path=None):
    ip = client_ip(ws)
    origin_raw = _client_origin(ws)
    admitted = False
    room = role = peer_id = sid = None
    last_exc = None
    try:
        if not origin_allowed(ws):
            await send(ws, {"t": "error", "why": "origin not allowed"})
            await ws.close()
            return
        admitted = await admit(ws, ip)
        if not admitted:
            return

        try:
            raw = await asyncio.wait_for(ws.recv(), timeout=8)
        except asyncio.TimeoutError:
            await ws.close(code=1008, reason="")
            return
        try:
            msg = json.loads(raw)
        except Exception:
            stats["blocked"] += 1
            await ws.close(code=1008, reason="")
            return
        if not isinstance(msg, dict) or not magic_ok(msg.get("magic")):
            stats["blocked"] += 1
            try:
                ws.transport.abort()
            except Exception:
                pass
            return
        frame_type = str(msg.get("t") or "").lower()
        if frame_type not in ("join", "create"):
            stats["blocked"] += 1
            await ws.close(code=1008, reason="")
            return

        # 5.0：join 首帧带 key 字段；create 帧天然是 5.0。旧 4.7 join 没有 key。
        new_style = (frame_type == "create") or ("key" in msg)
        room = str(msg.get("room", "") or "").strip().upper()
        role = str(msg.get("role", "")).lower()
        join_key = normalize_room_key(msg.get("key") if "key" in msg else "") if new_style else None
        # 4.7.1：opaque origin（Origin: null）只放行手机端 join。
        # null 不携带任何应用身份（任何鸿蒙应用 / sandbox iframe / data: 页都发它），
        # 所以它不能出现在 PC 端：PC 端是"被担保方"，必须来自可辨识来源。
        if origin_raw == NULL_ORIGIN and role != "mobile":
            stats["blocked"] += 1
            note_reject(ip, _ua_of(ws), "ORIGIN_NOT_ALLOWED", "role=" + role)
            await send(ws, {"t": "error", "why": "ORIGIN_NOT_ALLOWED",
                            "code": "ORIGIN_NOT_ALLOWED"})
            await ws.close(code=1008, reason="ORIGIN_NOT_ALLOWED")
            return
        # 专属号：先 strip().upper() 再校验；旧安装包可能携带的凭据/签名/时间戳等旧字段
        # 一律忽略、不报错。
        sid = str(msg.get("id", "")).strip().upper()
        client_version = str(msg.get("clientVersion") or "")[:64]
        build_id = str(msg.get("buildId") or "")[:64]

        if role not in ROLES or (frame_type == "join" and not ROOM_RE.match(room)):
            await ws.close(code=1008, reason="bad_room_role")
            return

        # 版本门禁（与身份无关，原样保留）。
        ver_ok, ver_code = gate_client_version(client_version)
        if not ver_ok:
            # 没有双协议：老客户端必须换包，明确告诉它去哪下载，别让它静默重试。
            stats["blocked"] += 1
            note_reject(ip, _ua_of(ws), ver_code, "ver=" + (client_version or "-"))
            await send(ws, {"t": "error", "why": ver_code, "code": ver_code,
                            "download": LINK_DOWNLOAD_URL,
                            "minVersion": LINK_MIN_VERSION,
                            "serverVersion": PROTOCOL_VERSION})
            await ws.close(code=4009, reason=ver_code)
            return
        if LINK_GATE_MODE == "observe" and not client_version:
            print("[wasabi-link] observe join missing version room=%s role=%s" % (room, role), flush=True)

        if frame_type == "join":
            with state_lock:
                closed_until = int(closed_rooms.get(room, 0))
                if closed_until and closed_until <= now_s():
                    closed_rooms.pop(room, None)
            if closed_until > now_s():
                stats["blocked"] += 1
                await ws.close(code=4003, reason="room closed")
                return

        if sid and is_banned(ip, sid):
            stats["blocked"] += 1
            await ws.close(code=4003, reason="blocked")
            return

        if not HAVE_CRYPTO:
            stats["blocked"] += 1
            await send(ws, {"t": "error", "why": "SERVER_NO_CRYPTO", "code": "SERVER_NO_CRYPTO"})
            await ws.close(code=1011, reason="SERVER_NO_CRYPTO")
            return

        # 身份：设备号格式 / 公钥解析 / 指纹复算 / 时间窗 / 重放 / 验签。
        # 4.7 旧 join、5.0 带 key 的 join、5.0 create 使用不同的签名域。
        id_ok, id_code, id_info = verify_join_identity(msg, frame_type, join_key)
        if not id_ok:
            stats["blocked"] += 1
            note_reject(ip, _ua_of(ws), id_code, "join room=" + room)
            await send(ws, {"t": "error", "why": id_code, "code": id_code})
            await ws.close(code=1008, reason=id_code)
            return
        sid = id_info["id"]
        pc_pub = id_info["pub_b64"]

        # 连接速率：单 IP ≤ N 次/分钟（滑动窗口）。必须放在配对分支之前：
        # 未授权 PC 每次连接都会发一枚码，4.7 把这段放在配对之后，等于给刷码开了无限通道。
        if not ip_conn_rate_ok(ip):
            stats["blocked"] += 1
            note_reject(ip, _ua_of(ws), "RATE_LIMIT", "conn room=" + room)
            await send(ws, {"t": "error", "why": "RATE_LIMIT", "code": "RATE_LIMIT"})
            await ws.close(code=1008, reason="RATE_LIMIT")
            return

        # 20261225 PC 授权规则：PC 端（无论 5.0 create、带 key join，还是旧 4.7）必须先被
        # 手机授权，才可使用信令；手机端零门槛。授权后进房不再做逐端配对/白名单/信任。
        # 新式 create 在分配房间号前先拦，避免未授权 PC 留下空房间；旧 4.7 走下方原门禁。
        if new_style and role == "pc" and not trust_is_active(pc_pub):
            stats["blocked"] += 1
            code8, ttl = pair_issue(pc_pub, ip)
            note_reject(ip, _ua_of(ws), "NOT_PAIRED", "room=" + room)
            await send(ws, {"t": "error", "why": "NOT_PAIRED", "code": "NOT_PAIRED",
                            "pair_code": code8[:4] + "-" + code8[4:],
                            "pair_ttl": int(ttl),
                            "pc_id": sid})
            await ws.close(code=4003, reason="NOT_PAIRED")
            return

        # 5.0：create 帧由服务器分配房间号；join 帧带 key。
        # PC 端授权已在上面完成，keyed 房间（5.0）不再查逐端配对/设备信任；旧 4.7 保留原逻辑。
        room_mode = "legacy"
        created = False
        key_generated = False
        if frame_type == "create":
            if not room_create_rate_ok(ip):
                stats["blocked"] += 1
                note_reject(ip, _ua_of(ws), "RATE_LIMIT", "create room")
                await send(ws, {"t": "error", "why": "RATE_LIMIT", "code": "RATE_LIMIT"})
                await ws.close(code=1008, reason="RATE_LIMIT")
                return
            # 新房间不在 occupied 集合里；用占位房间查“当前 IP 是否已经占满 N 个房间”。
            if not ip_room_slot_ok(ip, ""):
                stats["blocked"] += 1
                note_reject(ip, _ua_of(ws), "RATE_LIMIT", "create rooms")
                await send(ws, {"t": "error", "why": "RATE_LIMIT", "code": "RATE_LIMIT"})
                await ws.close(code=1008, reason="RATE_LIMIT")
                return
            okc, errc, info = create_keyed_room(join_key)
            if not okc:
                code = "RATE_LIMIT" if errc in ("ROOM_LIMIT", "ROOM_NUMBER_EXHAUSTED") else errc
                stats["blocked"] += 1
                note_reject(ip, _ua_of(ws), code, "create")
                await send(ws, {"t": "error", "why": code, "code": code})
                await ws.close(code=4004 if code == "KEY_INVALID" else 1008, reason=code)
                return
            room = info["room"]
            join_key = info["key"]
            key_generated = bool(info.get("keyGenerated"))
            created = True
            room_mode = "keyed"
        elif new_style:
            room_err = check_keyed_room_access(room, join_key or "")
            if room_err:
                stats["blocked"] += 1
                note_reject(ip, _ua_of(ws), room_err, "room=" + room)
                await send(ws, {"t": "error", "why": room_err, "code": room_err})
                await ws.close(code=4004, reason=room_err)
                return
            room_mode = "keyed"
        else:
            # 旧 4.7 客户端不许混入新式房间；不存在的房间记录则继续走旧流程。
            if room_key_exists(room):
                stats["blocked"] += 1
                note_reject(ip, _ua_of(ws), "KEY_REQUIRED", "legacy room=" + room)
                await send(ws, {"t": "error", "why": "KEY_REQUIRED", "code": "KEY_REQUIRED"})
                await ws.close(code=4004, reason="KEY_REQUIRED")
                return
            room_mode = "legacy"

        # 旧 4.7 无 key join 的 PC 必须被某台手机授权过；新式房间已在上方校验。手机端零门槛。
        if room_mode == "legacy" and role == "pc" and not trust_is_active(pc_pub):
            stats["blocked"] += 1
            code8, ttl = pair_issue(pc_pub, ip)
            note_reject(ip, _ua_of(ws), "NOT_PAIRED", "room=" + room)
            await send(ws, {"t": "error", "why": "NOT_PAIRED", "code": "NOT_PAIRED",
                            "pair_code": code8[:4] + "-" + code8[4:],
                            "pair_ttl": int(ttl),
                            "pc_id": sid})
            await ws.close(code=4003, reason="NOT_PAIRED")
            return

        # 单 IP 并发房间数。
        if not ip_room_slot_ok(ip, room):
            stats["blocked"] += 1
            note_reject(ip, _ua_of(ws), "RATE_LIMIT", "rooms room=" + room)
            await send(ws, {"t": "error", "why": "RATE_LIMIT", "code": "RATE_LIMIT"})
            await ws.close(code=1008, reason="RATE_LIMIT")
            return

        with state_lock:
            existing_mode = (rooms.get(room) or {}).get("mode")
        if existing_mode and existing_mode != room_mode:
            stats["blocked"] += 1
            note_reject(ip, _ua_of(ws), "ROOM_MODE_MISMATCH", "room=" + room)
            await send(ws, {"t": "error", "why": "ROOM_MODE_MISMATCH", "code": "ROOM_MODE_MISMATCH"})
            await ws.close(code=4003, reason="ROOM_MODE_MISMATCH")
            return
        r = rooms.setdefault(room, {"peers": {}, "created": time.time(), "mode": room_mode})

        # 顶号：作用域 = room + id。
        existing = None
        with state_lock:
            for pid, p in r["peers"].items():
                if p["id"] == sid:
                    existing = (pid, p)
                    break
        if existing is not None:
            old_pid, old = existing
            old_ws = old["ws"]
            age = time.time() - float(old.get("established") or time.time())
            # 被顶事件留痕（无论静默还是推送 replaced 都记一行）。
            log_kick(room, sid, ip, _ua_of(ws))
            with state_lock:
                r["peers"].pop(old_pid, None)

            async def _drop_old(replaced: bool):
                try:
                    if replaced:
                        await send(old_ws, {"t": "replaced", "code": "REPLACED"})
                        # 让出事件循环，确保 replaced 帧先写出，再关闭握手。
                        await asyncio.sleep(0.3)
                    await old_ws.close(code=4001, reason="")
                except Exception:
                    try:
                        old_ws.close(code=4001, reason="")
                    except Exception:
                        pass

            asyncio.create_task(_drop_old(age > KICK_REPLACE_WINDOW))
            gone = []
            for pid, p in r["peers"].items():
                gone.append((p["ws"], {"t": "peer-gone", "room": room,
                                       "peerId": old_pid, "reason": "replaced"}))
            await send_many(gone)

        # 房间容量：达到上限 → ROOM_FULL。
        if len(r["peers"]) >= MAX_ROOM_PEERS:
            stats["blocked"] += 1
            note_reject(ip, _ua_of(ws), "ROOM_FULL", "room=" + room)
            await send(ws, {"t": "error", "why": "ROOM_FULL", "code": "ROOM_FULL"})
            await ws.close(code=1013, reason="ROOM_FULL")
            return

        peer_id = "SRV-" + secrets.token_hex(4).upper()
        multi = bool(msg.get("multi"))
        established = time.time()
        with state_lock:
            existing_peers = list(r["peers"].items())
            r["peers"][peer_id] = {
                "ws": ws, "id": sid, "role": role, "ip": ip,
                "established": established, "since": established,
                "lastSeen": established, "msgs": 0,
                "clientVersion": client_version, "buildId": build_id, "multi": multi,
                "pub": pc_pub,
            }
        record_seen(sid, ip, role, client_version)
        if room_mode == "legacy" and role == "pc":
            try:
                trust_touch(pc_pub)
            except Exception:
                pass
        stats["joined"] += 1
        note_daily("join", ip)
        print("[wasabi-link] join room=%s peer=%s role=%s id=%s ver=%s ip=%s"
              % (room, peer_id, role, sid[:6], client_version, _mask_ip(ip)), flush=True)

        joined_msg = {"t": "joined", "room": room, "role": role, "peerId": peer_id,
                      "peers": len(r["peers"]),
                      "roomMode": room_mode,
                      "serverVersion": PROTOCOL_VERSION, "protocol": PROTOCOL_VERSION,
                      "endpoints": current_endpoints()}
        if created:
            # 5.0 create：返回服务器分配的房间号、最终 key 与 created 标记；
            # 客户端据此把本次连接转为后续自动重连用的 join 参数。
            joined_msg["created"] = True
            joined_msg["key"] = join_key
            joined_msg["keyGenerated"] = bool(key_generated)
        await send(ws, joined_msg)
        # 4.7.2：把「服务端验签过的设备号」随对端帧下发。
        # 三端客户端的信任锚一律是 deviceId（peerId 可被同房间冒名），且 PC 侧
        # index.html 只接受 verified===true 的条目写进宿主白名单；4.7/4.7.1 只发
        # {peerId, role}，客户端 peerDevices 永远为空 → 手机的模型请求 100% 被
        # 「未信任设备」拒绝，这正是三端互通不通的根因。sid 来自 join 验签，
        # 此处标记 verified:true 是如实的，不是自报。
        await send(ws, {"t": "peer-list", "peers": [
            {"peerId": pid, "role": p["role"], "deviceId": p["id"], "verified": True}
            for pid, p in existing_peers
        ]})

        out = []
        for pid, p in existing_peers:
            # keyed（5.0）房间全员全互联：保持新端点主动向已有端点发 offer 的规则。
            # legacy（4.7）保留原来的单 PC + 新手机由 PC 发 offer 的兼容规则。
            hub_hint = (room_mode == "legacy" and len(existing_peers) == 1 and
                        p["role"] == "pc" and role == "mobile")
            out.append((p["ws"], {"t": "peer-ready", "room": room, "peerId": peer_id,
                                  "role": role, "deviceId": sid, "verified": True,
                                  "initiator": hub_hint}))
            out.append((ws, {"t": "peer-ready", "room": room, "peerId": pid,
                              "role": p["role"], "deviceId": p["id"], "verified": True,
                              "initiator": not hub_hint}))
        if not existing_peers:
            out.append((ws, {"t": "waiting", "room": room}))
        await send_many(out)

        # 单连接消息速率：滑动 1s 窗口，> MSG_PER_SEC 条 → RATE_LIMIT 并断开。
        msg_hits = deque()
        async for raw in ws:
            now_t = time.monotonic()
            while msg_hits and now_t - msg_hits[0] > 1.0:
                msg_hits.popleft()
            msg_hits.append(now_t)
            if len(msg_hits) > MSG_PER_SEC:
                stats["blocked"] += 1
                note_reject(ip, _ua_of(ws), "RATE_LIMIT", "msg flood peer=" + peer_id)
                await send(ws, {"t": "error", "why": "RATE_LIMIT", "code": "RATE_LIMIT"})
                try:
                    await ws.close(code=1008, reason="RATE_LIMIT")
                except Exception:
                    pass
                break

            if len(raw.encode("utf-8")) > MAX_MSG:
                await send(ws, {"t": "error", "why": "too large"})
                continue
            try:
                msg = json.loads(raw)
            except Exception:
                stats["malformed"] = stats.get("malformed", 0) + 1
                continue
            if not isinstance(msg, dict):
                # JSON 合法但不是对象（[1] / "x" / 3）→ 按不支持处理；
                # 4.7 直接 .get 会抛 AttributeError，把连接打成异常断开。
                stats["malformed"] = stats.get("malformed", 0) + 1
                await send(ws, {"t": "error", "why": "unsupported"})
                continue
            t = msg.get("t")
            with state_lock:
                me = r["peers"].get(peer_id)
                if isinstance(me, dict):
                    me["lastSeen"] = time.time()
                    me["msgs"] = int(me.get("msgs", 0)) + 1

            if t == "ping":
                await send(ws, {"t": "pong", "ts": now_s()})
                continue
            if t == "bye":
                break
            if t != "sig":
                await send(ws, {"t": "error", "why": "unsupported"})
                continue

            data = clean_sig(msg.get("data"))
            if data is None:
                await send(ws, {"t": "error", "why": "only sdp/ice signaling"})
                continue

            to = norm_peer(msg.get("to"))
            if not to:
                others = [pid for pid in r["peers"] if pid != peer_id]
                if len(others) == 1:
                    to = others[0]
                else:
                    await send(ws, {"t": "error", "why": "need peerId"})
                    continue
            target = r["peers"].get(to)
            if target is None:
                await send(ws, {"t": "error", "why": "peer not found"})
                continue

            await send(target["ws"], {
                "t": "sig", "from": peer_id, "peerId": peer_id, "role": role,
                "data": data,
            })

    except asyncio.TimeoutError:
        await ws.close(code=1008, reason="")
    except Exception as e:
        last_exc = e
    finally:
        try:
            _code = getattr(last_exc, "code", None)
            if hasattr(_code, "value"):
                _code = _code.value
            _reason = getattr(last_exc, "reason", "") or ""
            try:
                _scode = ws.close_code
            except Exception:
                _scode = None
            print("[wasabi-link] disconnect room=%s peer=%s role=%s id=%s ip=%s exc=%r code=%s reason=%s scode=%s"
                  % (room, peer_id, role, sid[:6] if sid else "-", _mask_ip(ip),
                     last_exc, _code, _reason, _scode), flush=True)
        except Exception:
            pass
        if admitted:
            release(ip)
        if not room or room not in rooms:
            return
        rr = rooms[room]
        if peer_id and rr["peers"].get(peer_id, {}).get("ws") is ws:
            rr["peers"].pop(peer_id, None)
            out = []
            for pid, p in list(rr["peers"].items()):
                out.append((p["ws"], {"t": "peer-gone", "room": room, "peerId": peer_id,
                                      "role": role, "why": "peer-left"}))
            await send_many(out)
        if not rr["peers"]:
            rooms.pop(room, None)


INFO_HTML = """<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>芥末链路 · 公共信令</title>
<style>
body{margin:0;background:#F7F4E9;color:#1F3A2C;font-family:"Noto Serif SC",Georgia,serif;line-height:1.8}
.wrap{max-width:760px;margin:0 auto;padding:56px 24px 72px}
.kicker{font-family:ui-monospace,monospace;font-size:10px;letter-spacing:.18em;color:#7A855F;text-transform:uppercase}
h1{font-size:38px;line-height:1.2;margin:12px 0 8px;font-weight:600}
.lead{color:#4E5B43;font-size:15px;margin-bottom:28px}
.card{background:#FFFDF6;border:1px solid #D9D5BF;border-radius:14px;padding:22px 24px;margin:14px 0;box-shadow:0 14px 36px -30px rgba(31,58,44,.35)}
h2{font-size:15px;margin:0 0 8px;letter-spacing:.02em}
p{margin:6px 0;color:#43503B;font-size:14px}
code{font-family:ui-monospace,monospace;font-size:12px;background:#EEF0DD;padding:2px 7px;border-radius:5px}
ul{margin:8px 0 0 18px;padding:0;color:#43503B;font-size:14px}
li{margin:4px 0}
.bad{color:#8A5A34}
</style></head><body><div class="wrap">
<div class="kicker">WASABI LINK / PUBLIC SIGNALING</div>
<h1>芥末链路 · 公共信令</h1>
<p class="lead">只交换 WebRTC 的 SDP / ICE 地址声明。创建或加入房间后，数据在两个设备之间点对点直连。</p>
<div class="card"><h2>服务说明</h2>
<ul><li>公共信令，免费使用。</li><li>不承诺 SLA，可随时调整或停止。</li><li>只转发地址声明，不中继任何业务数据，不开 TURN。</li><li>不保存聊天内容，不做访客追踪，不要求注册账号。</li><li>禁止滥用：洪泛、扫描、攻击、占用过多房间，一律限流或拉黑。</li></ul>
</div>
<div class="card"><h2>接入</h2>
<p>信令入口：<code>{{WS}}</code></p>
<p>当前协议 5.0：连接后首帧选择 <code>create</code>（由服务器分配 8 位字母+数字房间号，Key 可自定义或留空交由服务器生成）或 <code>join</code>（房间号 + Key）。</p>
<p>每个首帧携带设备 P-256 签名的身份和 magic；服务端复算设备号并验签。房间内所有端点全互联，不设设备白名单/信任门槛。</p>
<p>管理入口：<code>/link/admin</code>（需管理令牌；未配置令牌时入口关闭）。</p>
</div>
<div class="card"><h2>边界</h2>
<p>信令只负责把两端牵到一起。连接是否成功，取决于双方的网络与 NAT 环境；没有 TURN，复杂网络下可能连不上。</p>
<p class="bad">房间 Key 用于加入房间，服务端只保存其摘要；它不代表账号或长期身份。设备身份由各自 P-256 密钥证明，服务端不替设备担保真实身份。</p>
</div>
</div></body></html>"""


def _admin_bucket_prune(q, now):
    while q and now - q[0] > ADMIN_FAIL_WINDOW:
        q.popleft()


def _admin_bucket_locked(ip, account, now):
    worst = 0
    retry = 0
    for key in (ip, "acct:" + account):
        q = admin_fail_hits.get(key)
        if q:
            _admin_bucket_prune(q, now)
        state = admin_lock_state.get(key)
        if state and state > now:
            worst = 1
            retry = max(retry, state - now)
        if q and len(q) >= ADMIN_FAIL_MAX:
            over = min(len(q) - ADMIN_FAIL_MAX, 3)
            span = ADMIN_FAIL_WINDOW * (2 ** over)
            admin_lock_state[key] = now + span
            worst = 1
            retry = max(retry, span)
    return bool(worst), retry


def _admin_bucket_fail(ip, account, now):
    for key in (ip, "acct:" + account):
        q = admin_fail_hits[key]
        _admin_bucket_prune(q, now)
        q.append(now)


def _admin_audit(kind, ip, account, note):
    """锁/失败/成功各写一行审计；写失败不影响主流程。"""
    try:
        line = "%d\t%s\t%s\t%s\t%s\n" % (now_s(), kind, ip, account, note)
        with open(os.path.join(DATA_DIR, "admin_audit.log"), "a", encoding="utf-8") as f:
            f.write(line)
    except Exception:
        pass


def policy_sig(p):
    """管控字段签名：密钥取 POLICY_SIGN_KEY，未配置退回 ADMIN_TOKEN；都没有返回空串。
    该签名仅用于管理面策略下发，不参与入房握手，客户端入房不需要知道它。"""
    key = (os.environ.get("WASABI_LINK_POLICY_SIGN_KEY") or ADMIN_TOKEN or "").strip()
    if not key:
        return ""
    body = json.dumps({"forceStop": bool(p.get("forceStop")),
                       "adsOn": bool(p.get("adsOn")),
                       "dailyLimitMinutes": int(p.get("dailyLimitMinutes") or 0),
                       "adRewardMinutes": int(p.get("adRewardMinutes") or 0),
                       "dailyFreeMinutes": int(p.get("dailyFreeMinutes") or 0),
                       "updatedAt": int(p.get("updatedAt") or 0)},
                      sort_keys=True, separators=(",", ":"))
    return base64.urlsafe_b64encode(hmac.new(key.encode("utf-8"), body.encode("utf-8"),
                                            hashlib.sha256).digest()).decode("ascii").rstrip("=")


class LinkHTTPHandler(BaseHTTPRequestHandler):
    server_version = "wasabi-link"
    sys_version = ""

    def log_message(self, fmt, *args):
        return

    def _ip(self):
        peer = self.client_address[0]
        ip = ""
        try:
            import ipaddress
            trusted = ipaddress.ip_address(peer).is_loopback
        except Exception:
            trusted = False
        if trusted:
            ip = (self.headers.get("X-Real-IP") or "").strip()
            if not ip:
                xff = (self.headers.get("X-Forwarded-For") or "").strip()
                if xff:
                    ip = xff.split(",")[0].strip()
        if not ip:
            ip = peer
        return ip[:64] or "unknown"

    def _origin(self):
        return (self.headers.get("Origin") or "").strip()

    def _origin_ok(self):
        o = self._origin()
        return (not o) or http_origin_allowed(o)

    def _cors(self):
        o = self._origin()
        if o and http_origin_allowed(o):
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Admin-Token")

    def _send(self, status, body, content_type="application/json; charset=utf-8", extra=None):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self._cors()
        if extra:
            for k, v in extra.items():
                self.send_header(k, v)
        self.end_headers()
        try:
            self.wfile.write(body)
        except Exception:
            pass

    def _json(self, status, obj, extra=None):
        self._send(status, json.dumps(obj, ensure_ascii=False, separators=(",", ":")), extra=extra)

    def _read_json(self, limit=None):
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except Exception:
            n = 0
        cap = MAX_BODY_BYTES if not limit else min(MAX_BODY_BYTES, int(limit))
        if n <= 0 or n > cap:
            return None
        try:
            raw = self.rfile.read(n)
            obj = json.loads(raw.decode("utf-8"))
            return obj if isinstance(obj, dict) else None
        except Exception:
            return None

    def do_OPTIONS(self):
        if not self._origin_ok():
            self._send(403, b"origin not allowed", content_type="text/plain")
            return
        self._send(204, b"", content_type="text/plain")

    def _admin_ok(self):
        if not ADMIN_TOKEN:
            self._json(503, {"ok": False, "why": "admin disabled"})
            return False
        ip = self._ip()
        if not _admin_ip_allowed(ip):
            self._json(403, {"ok": False, "why": "admin forbidden"})
            return False
        account = (self.headers.get("X-Admin-Account") or "-").strip()[:64] or "-"
        now = time.monotonic()
        with state_lock:
            locked, retry = _admin_bucket_locked(ip, account, now)
        if locked:
            _admin_audit("lock", ip, account, "bucket over limit")
            self._json(429, {"ok": False, "why": "too many admin failures"},
                       {"Retry-After": str(max(1, int(retry)))})
            return False
        got = (self.headers.get("X-Admin-Token") or "").strip()
        if not got or not hmac.compare_digest(got, ADMIN_TOKEN):
            with state_lock:
                _admin_bucket_fail(ip, account, now)
            _admin_audit("fail", ip, account, "bad token")
            self._json(401, {"ok": False, "why": "unauthorized"})
            return False
        with state_lock:
            admin_fail_hits.pop(ip, None)
            admin_fail_hits.pop("acct:" + account, None)
            admin_lock_state.pop(ip, None)
            admin_lock_state.pop("acct:" + account, None)
        _admin_audit("ok", ip, account, "")
        return True

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        query = parse_qs(urlparse(self.path).query)
        if path == "/link/info":
            self._send(200, INFO_HTML.replace("{{WS}}", PUBLIC_WS), "text/html; charset=utf-8")
            return
        if path in ("/link/admin", "/link/admin/", "/link/admin.html"):
            if not self._admin_ok():
                return
            self._send(200, "管理页文件缺失（admin.html）".encode("utf-8"), "text/html; charset=utf-8")
            return
        if path == "/link/health":
            self._json(200, {
                "ok": True,
                "alive": True,
                "protocol": PROTOCOL_VERSION,
                "roomProtocol": PROTOCOL_VERSION,
                "roomCreate": True,
                "roomJoinKey": True,
                "legacyJoin": True,
            })
            return
        if path == "/link/admin/api/health":
            if not self._admin_ok():
                return
            self._json(200, {
                "ok": True,
                "alive": True,
                "service": "wasabi-link",
                "version": PROTOCOL_VERSION,
                "protocol": PROTOCOL_VERSION,
                "gate": {"mode": LINK_GATE_MODE, "minVersion": LINK_MIN_VERSION,
                         "download": LINK_DOWNLOAD_URL},
                "trust": {"pcs": len(trust.get("pcs") or {}),
                          "active": sum(1 for r in (trust.get("pcs") or {}).values()
                                        if isinstance(r, dict) and not r.get("revoked")),
                          "pairCodes": len(pair_codes),
                          "pairLimitPerApprover": PAIR_MAX_PER_APPROVER},
                "roomKeys": {"rooms": len(room_keys.get("rooms") or {}),
                             "ttlSeconds": ROOM_KEY_TTL_SECONDS,
                             "numberDigits": ROOM_NUMBER_DIGITS,
                             "createPerIp": ROOM_CREATE_PER_IP,
                             "createWindowSeconds": ROOM_CREATE_WINDOW},
                "endpoints": current_endpoints(),
                "roles": sorted(ROLES),
                "limits": {
                    "maxRoomPeers": MAX_ROOM_PEERS,
                    "maxMsg": MAX_MSG,
                    "bodyBytes": P2P_BODY_LIMIT,
                    "maxBodyBytes": MAX_BODY_BYTES,
                    "chunkBytes": CHUNK_BYTES,
                    "reassemblyBytes": REASSEMBLY_BYTES,
                    "proxyBodyBytes": MAX_PROXY_BODY_BYTES,
                    "p2pBodyLimit": "unlimited",
                    "roomPattern": ROOM_RE.pattern,
                    "idPattern": ID_RE.pattern,
                    "ipRoomsMax": IP_ROOMS_MAX,
                    "ipConnPerMin": IP_CONN_PER_MIN,
                    "msgPerSec": MSG_PER_SEC,
                },
                "connections": stats["connections"],
                "joined": stats["joined"],
                "kickLogFailures": kick_log_failures,
                "queue": {
                    "adminFailBuckets": len(admin_fail_hits),
                },
            })
            return
        if path == "/api/link-endpoints":
            self._json(200, {
                "ok": True,
                "serverTs": now_s(),
                "protocol": PROTOCOL_VERSION,
                "roomProtocol": PROTOCOL_VERSION,
                "roomCreate": True,
                "roomJoinKey": True,
                "roles": sorted(ROLES),
                "endpoints": [
                    {"url": u, "weight": i + 1, "health": "up"}
                    for i, u in enumerate(current_endpoints())
                ],
            })
            return
        if path == "/link/admin/api/devices":
            if not self._admin_ok():
                return
            devices, room_rows = device_snapshot()
            ts = now_s()
            try:
                limit = max(1, min(500, int((query.get("limit") or ["100"])[0])))
                offset = max(0, int((query.get("offset") or ["0"])[0]))
            except Exception:
                limit, offset = 100, 0
            with state_lock:
                cools = [{"deviceId": k, "left": int(v) - ts}
                         for k, v in bans["devices"].items() if int(v) >= ts]
            cools.sort(key=lambda x: x["left"])
            d_total = len(devices)
            devices = devices[offset:offset + limit]
            self._json(200, {"ok": True, "serverTs": ts,
                             "devices": devices, "total": d_total, "limit": limit, "offset": offset,
                             "rooms": room_rows, "stats": dict(stats), "cooldowns": cools[:limit]})
            return
        if path == "/link/admin/api/daily":
            if not self._admin_ok():
                return
            day = str((query.get("day") or [""])[0])[:10]
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", day):
                day = ""
            snap = daily_snapshot(day or None)
            self._json(200, {"ok": True, "serverTs": now_s(), **snap})
            return
        if path == "/link/admin/api/usage":
            if not self._admin_ok():
                return
            day = str((query.get("day") or [""])[0])[:10]
            try:
                limit = max(1, min(500, int((query.get("limit") or ["100"])[0])))
                offset = max(0, int((query.get("offset") or ["0"])[0]))
            except Exception:
                limit, offset = 100, 0
            rows = usage_list(day or None)
            total = len(rows)
            self._json(200, {"ok": True, "serverTs": now_s(), "devices": rows[offset:offset + limit],
                             "total": total, "limit": limit, "offset": offset})
            return
        if path == "/link/admin/api/policy":
            if not self._admin_ok():
                return
            full = get_policy()
            self._json(200, {"ok": True, "policy": full,
                              "sig": policy_sig(full), "sigAlg": "HMAC-SHA256"})
            return
        if path == "/link/api/policy":
            p = get_policy()
            self._json(200, {"ok": True, "serverTs": now_s(), "policy": {
                "notice": str(p.get("notice") or "")[:200],
                "updatedAt": int(p.get("updatedAt") or 0),
            }})
            return
        self._send(404, b"", "text/plain")

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        ip = self._ip()
        if path == "/link/admin/api/close-room":
            if not self._admin_ok():
                return
            body = self._read_json() or {}
            room = str(body.get("room", "")).upper()
            if not ROOM_RE.match(room):
                self._json(400, {"ok": False, "why": "bad room"})
                return
            secs = clamp_int(body.get("seconds"), 10, 3600, 120)
            closed = close_room(room, secs)
            self._json(200, {"ok": True, "room": room, "closedPeers": closed,
                             "closedUntil": now_s() + secs})
            return

        if path == "/link/admin/api/kick":
            if not self._admin_ok():
                return
            body = self._read_json() or {}
            room = str(body.get("room", "")).upper()
            peer = norm_peer(body.get("peerId", ""))
            did = str(body.get("deviceId", "")).strip()
            targets = []
            if room and peer:
                targets.append((room, peer))
            elif did:
                for d in device_snapshot()[0]:
                    if d.get("deviceId") == did:
                        targets.append((d["room"], d["peerId"]))
            if not targets:
                self._json(400, {"ok": False, "why": "need room+peerId or deviceId"})
                return
            secs = clamp_int(body.get("seconds"), 10, 86400, KICK_SECONDS)
            kicked = []
            banned = []
            for item_room, item_peer in targets:
                with state_lock:
                    p = rooms.get(item_room, {}).get("peers", {}).get(item_peer) or {}
                    item_did = str(p.get("id") or "").strip()
                if kick_peer(item_room, item_peer):
                    kicked.append(item_room + "/" + item_peer)
                if item_did:
                    ban_device(item_did, secs)
                    banned.append(item_did)
            if did and did not in banned:
                ban_device(did, secs)
                banned.append(did)
            self._json(200, {"ok": bool(kicked), "kicked": kicked,
                             "banned": banned, "seconds": secs})
            return

        if path == "/link/admin/api/unban":
            if not self._admin_ok():
                return
            body = self._read_json() or {}
            did = str(body.get("deviceId", "")).strip()
            ipx = str(body.get("ip", "")).strip()
            if not did and not ipx:
                self._json(400, {"ok": False, "why": "need deviceId or ip"})
                return
            with state_lock:
                had = False
                if did:
                    had = bool(bans["devices"].pop(did, None))
                    linked = bans.get("pairs", {}).pop(did, None)
                    if linked and not ipx:
                        ipx = str(linked)
                if ipx:
                    had = bool(bans["ips"].pop(ipx, None)) or had
                save_json(BANS_PATH, bans)
            self._json(200, {"ok": True, "deviceId": did, "ip": ipx, "unbanned": had})
            return

        if path == "/link/admin/api/policy":
            if not self._admin_ok():
                return
            body = self._read_json()
            if body is None:
                self._json(400, {"ok": False, "why": "bad body"})
                return
            self._json(200, {"ok": True, "policy": apply_policy(body, who=ip)})
            return

        if path == "/link/api/usage":
            if not self._origin_ok():
                self._json(403, {"ok": False, "why": "origin not allowed"})
                return
            body = self._read_json()
            if body is None:
                self._json(400, {"ok": False, "why": "bad body"})
                return
            did0 = str(body.get("deviceId") or "").strip()
            if not usage_rate_ok(ip, did0):
                self._json(429, {"ok": False, "why": "usage rate limited"},
                           {"Retry-After": str(USAGE_WINDOW)})
                return
            rec = note_usage(body, ip)
            if rec is None:
                self._json(400, {"ok": False, "why": "bad deviceId"})
                return
        # ---------------- 4.7 配对：手机担保 PC ----------------
        # 三条路由都只做「资格」：批准/列出/撤销。不涉及房间，不涉及“组”。
        # PC 自查：/link/pair/pc-status（PC 用自己的 P-256 私钥签名查自身授权状态）。
        if path == "/link/pair/pc-status":
            if not self._origin_ok():
                self._json(403, {"ok": False, "why": "origin not allowed"})
                return
            body = self._read_json(PAIR_BODY_MAX)
            if body is None:
                self._json(400, {"ok": False, "why": "BAD_BODY", "code": "BAD_BODY"})
                return
            pc_pub = str(body.get("pc_pub") or "").strip()
            pc_id_in = str(body.get("pc_id") or "").strip().upper()
            nonce = str(body.get("nonce") or "")
            try:
                ts = int(body.get("ts"))
            except Exception:
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            found_pub, rec = _trust_find(pc_pub, pc_id_in)
            # 未注册 / 记录不存在：200 + authorized:false，不炸 500。
            if not isinstance(rec, dict):
                self._json(200, {"ok": True, "pc_id": pc_id_in, "authorized": False,
                                 "approver_prefix": "", "ts": 0, "last_seen": 0,
                                 "revoked": False})
                return
            _pubp, raw_p = pubkey_from_b64(found_pub)
            if _pubp is None:
                self._json(200, {"ok": True, "pc_id": pc_id_in, "authorized": False,
                                 "approver_prefix": "", "ts": 0, "last_seen": 0,
                                 "revoked": False})
                return
            pc_id = device_id_from_pub(raw_p)
            if abs(now_s() - ts) > JOIN_TS_SKEW:
                self._json(409, {"ok": False, "why": "TS_EXPIRED", "code": "TS_EXPIRED"})
                return
            # 签名串（固定明文，PC 端必须按同一串拼接）：pc_status|{pc_id}|{ts}|{nonce}
            payload = ("pc_status|" + pc_id + "|" + str(ts) + "|" + nonce).encode("utf-8")
            if not verify_p1363(_pubp, payload, body.get("sig")):
                self._json(401, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            if not nonce_fresh(nonce, "pc_status:" + pc_id):
                self._json(409, {"ok": False, "why": "REPLAY", "code": "REPLAY"})
                return
            revoked = bool(rec.get("revoked"))
            ap_id = str(rec.get("approver_id") or "")
            self._json(200, {"ok": True, "pc_id": pc_id, "authorized": not revoked,
                             "approver_prefix": ap_id[:6],
                             "ts": int(rec.get("ts") or 0),
                             "last_seen": int(rec.get("last_seen") or 0),
                             "revoked": revoked})
            return

        if path == "/link/pair/approve":
            if not self._origin_ok():
                self._json(403, {"ok": False, "why": "origin not allowed"})
                return
            if not pair_ip_ok(ip):
                self._json(429, {"ok": False, "why": "RATE_LIMIT", "code": "RATE_LIMIT"})
                return
            body = self._read_json(PAIR_BODY_MAX)
            if body is None:
                self._json(400, {"ok": False, "why": "bad body"})
                return
            # 两个形态必须分开：
            #   code_in = 用户肉眼看到、客户端拿去签名的那串（可能带横线/小写/空格）；
            #   code    = 查码表用的规范形（去横线、大写、去空格）。
            # 签名域必须用 code_in。用规范形会导致「PC 屏幕显示 MSNV-PJQ2、手机按显示签名、
            # 服务端按 MSNVPJQ2 校验」→ 恒定 BAD_SIG，且错误码指向签名而非码本身，极难定位。
            code_in = str(body.get("code") or "").strip()[:64]
            code = code_in.upper().replace("-", "").replace(" ", "")
            # 4.7.1：公钥不再由客户端提交——它由服务端按码反查（见 pair_grant）。
            # 请求体里的 pc_pub 一律忽略，不读、不信任、不落库。
            ap_pub = str(body.get("approver_pub") or "").strip()
            ap_id = str(body.get("approver_id") or "").strip().upper()
            nonce = str(body.get("nonce") or "")
            try:
                ts = int(body.get("ts"))
            except Exception:
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            pub_a, raw_a = pubkey_from_b64(ap_pub)
            if pub_a is None or device_id_from_pub(raw_a) != ap_id:
                self._json(400, {"ok": False, "why": "ID_INVALID", "code": "ID_INVALID"})
                return
            if abs(now_s() - ts) > JOIN_TS_SKEW:
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            # 签名域不含 pc_pub：客户端无从得知它，也无权指定它。
            payload = ("pair|" + code_in + "|" + str(ts) + "|" + nonce).encode("utf-8")
            if not verify_p1363(pub_a, payload, body.get("sig")):
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            if not nonce_fresh(nonce, "pair:" + ap_id):
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            okc, errc, info = pair_grant(code, ap_pub, ap_id)
            if not okc:
                out = {"ok": False, "why": errc, "code": errc}
                if errc == "PAIR_LIMIT":
                    # 名额是配额：先让用户移除一台，不消费码。
                    out["limit"] = PAIR_MAX_PER_APPROVER
                self._json(409, out)
                return
            pc_id = info["pc_id"]
            print("[wasabi-link] pair approve pc=%s approver=%s ip=%s"
                  % (pc_id[:6], ap_id[:6], _mask_ip(ip)), flush=True)
            self._json(200, {"ok": True, "pc_id": pc_id, "approver_id": ap_id, "ts": info["ts"]})
            return

        if path == "/link/pair/list":
            if not self._origin_ok():
                self._json(403, {"ok": False, "why": "origin not allowed"})
                return
            body = self._read_json(PAIR_BODY_MAX)
            if body is None:
                self._json(400, {"ok": False, "why": "bad body"})
                return
            ap_pub = str(body.get("approver_pub") or "").strip()
            ap_id = str(body.get("approver_id") or "").strip().upper()
            nonce = str(body.get("nonce") or "")
            try:
                ts = int(body.get("ts"))
            except Exception:
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            pub_a, raw_a = pubkey_from_b64(ap_pub)
            if pub_a is None or device_id_from_pub(raw_a) != ap_id:
                self._json(400, {"ok": False, "why": "ID_INVALID", "code": "ID_INVALID"})
                return
            if abs(now_s() - ts) > JOIN_TS_SKEW:
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            payload = ("pairs|" + ap_id + "|" + str(ts) + "|" + nonce).encode("utf-8")
            if not verify_p1363(pub_a, payload, body.get("sig")):
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            if not nonce_fresh(nonce, "pairs:" + ap_id):
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            items = []
            with trust_lock:
                pcs = dict(trust.get("pcs") or {})
            for pc_pub_k, rec in pcs.items():
                if not isinstance(rec, dict) or rec.get("revoked"):
                    continue
                if rec.get("approver_pub") != ap_pub:
                    continue
                _pub, raw_k = pubkey_from_b64(pc_pub_k)
                if _pub is None:
                    continue
                pc_id = device_id_from_pub(raw_k)
                items.append({"pc_id": pc_id, "pc_id_prefix6": pc_id[:6],
                              "added_ts": int(rec.get("ts") or 0),
                              "last_seen": int(rec.get("last_seen") or 0)})
            items.sort(key=lambda x: x.get("added_ts") or 0)
            self._json(200, {"ok": True, "approver_id": ap_id,
                             "limit": PAIR_MAX_PER_APPROVER,
                             "count": len(items), "pcs": items})
            return

        if path == "/link/pair/revoke":
            if not self._origin_ok():
                self._json(403, {"ok": False, "why": "origin not allowed"})
                return
            body = self._read_json(PAIR_BODY_MAX)
            if body is None:
                self._json(400, {"ok": False, "why": "bad body"})
                return
            # PC 自撤销分支：body.self=true（或 role=pc）时走 PC 私钥验签；
            # 其余请求保持手机撤销分支原行为不变。
            self_revoke = (body.get("self") is True) or str(body.get("role") or "").lower() == "pc"
            if self_revoke:
                pc_pub = str(body.get("pc_pub") or "").strip()
                pc_id_in = str(body.get("pc_id") or "").strip().upper()
                nonce = str(body.get("nonce") or "")
                try:
                    ts = int(body.get("ts"))
                except Exception:
                    self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                    return
                found_pub, rec = _trust_find(pc_pub, pc_id_in)
                if not isinstance(rec, dict):
                    self._json(404, {"ok": False, "why": "NOT_FOUND", "code": "NOT_FOUND"})
                    return
                _pubp, raw_p = pubkey_from_b64(found_pub)
                if _pubp is None:
                    self._json(404, {"ok": False, "why": "NOT_FOUND", "code": "NOT_FOUND"})
                    return
                pc_id = device_id_from_pub(raw_p)
                if abs(now_s() - ts) > JOIN_TS_SKEW:
                    self._json(409, {"ok": False, "why": "TS_EXPIRED", "code": "TS_EXPIRED"})
                    return
                # 签名串（固定明文，PC 端必须按同一串拼接）：revoke_self|{pc_id}|{ts}|{nonce}
                payload = ("revoke_self|" + pc_id + "|" + str(ts) + "|" + nonce).encode("utf-8")
                if not verify_p1363(_pubp, payload, body.get("sig")):
                    self._json(401, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                    return
                if not nonce_fresh(nonce, "revoke_self:" + pc_id):
                    self._json(409, {"ok": False, "why": "REPLAY", "code": "REPLAY"})
                    return
                ap_pub_self = str(rec.get("approver_pub") or "")
                with trust_lock:
                    cur = (trust.get("pcs") or {}).get(found_pub)
                    if isinstance(cur, dict):
                        cur["revoked"] = True
                        cur["revoked_ts"] = now_s()
                    # 与 pair_grant / 手机撤销同一口径：快照与落盘都在锁内。
                    save_json(TRUST_PATH, {"schema": 1, "pcs": dict(trust.get("pcs") or {})})
                try:
                    os.chmod(TRUST_PATH, 0o600)
                except Exception:
                    pass
                closed = _close_peers_by_pub(found_pub)
                print("[wasabi-link] pair revoke-self pc=%s ip=%s"
                      % (pc_id[:6], _mask_ip(ip)), flush=True)
                self._json(200, {"ok": True, "pc_id": pc_id, "revoked": True,
                                 "active_after": approver_active_count(ap_pub_self),
                                 "closed": closed})
                return
            ap_pub = str(body.get("approver_pub") or "").strip()
            ap_id = str(body.get("approver_id") or "").strip().upper()
            pc_pub = str(body.get("pc_pub") or "").strip()
            pc_id_in = str(body.get("pc_id") or "").strip().upper()
            nonce = str(body.get("nonce") or "")
            try:
                ts = int(body.get("ts"))
            except Exception:
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            pub_a, raw_a = pubkey_from_b64(ap_pub)
            if pub_a is None or device_id_from_pub(raw_a) != ap_id:
                self._json(400, {"ok": False, "why": "ID_INVALID", "code": "ID_INVALID"})
                return
            # pc_pub 缺失时允许按 pc_id 反查（同一 approver 名下唯一命中才认）。
            if not pc_pub and pc_id_in:
                with trust_lock:
                    for k, rec in (trust.get("pcs") or {}).items():
                        if not isinstance(rec, dict) or rec.get("revoked"):
                            continue
                        if rec.get("approver_pub") != ap_pub:
                            continue
                        _pub, raw_k = pubkey_from_b64(k)
                        if _pub is not None and device_id_from_pub(raw_k) == pc_id_in:
                            pc_pub = k
                            break
            _pubp, raw_p = pubkey_from_b64(pc_pub)
            if _pubp is None:
                self._json(400, {"ok": False, "why": "ID_INVALID", "code": "ID_INVALID"})
                return
            pc_id = device_id_from_pub(raw_p)
            if abs(now_s() - ts) > JOIN_TS_SKEW:
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            payload = ("revoke|" + ap_id + "|" + pc_id + "|" + str(ts) + "|" + nonce).encode("utf-8")
            if not verify_p1363(pub_a, payload, body.get("sig")):
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            if not nonce_fresh(nonce, "revoke:" + ap_id):
                self._json(400, {"ok": False, "why": "BAD_SIG", "code": "BAD_SIG"})
                return
            rec = trust_get(pc_pub)
            if not rec or rec.get("approver_pub") != ap_pub:
                self._json(404, {"ok": False, "why": "NOT_FOUND", "code": "NOT_FOUND"})
                return
            with trust_lock:
                cur = (trust.get("pcs") or {}).get(pc_pub)
                if isinstance(cur, dict):
                    cur["revoked"] = True
                    cur["revoked_ts"] = now_s()
                # 与 pair_grant 同一口径：快照与落盘都在锁内，避免与并发 approve 互相覆盖。
                save_json(TRUST_PATH, {"schema": 1, "pcs": dict(trust.get("pcs") or {})})
            try:
                os.chmod(TRUST_PATH, 0o600)
            except Exception:
                pass
            # 撤销必须立即生效：4.7 只把 revoked 写进表，在线连接可以一直用到自己掉线。
            # 这里把该 PC 的在线连接一并断开（4003 = 未授权，客户端重连后会走 NOT_PAIRED 出码）。
            rev_targets = []
            with state_lock:
                for rname, rr in list(rooms.items()):
                    for pid, peer in list((rr.get("peers") or {}).items()):
                        if isinstance(peer, dict) and str(peer.get("pub") or "") == pc_pub:
                            rev_targets.append((rname, pid))
            rev_closed = 0
            for rname, pid in rev_targets:
                if close_peer(rname, pid, 4003, "revoked"):
                    rev_closed += 1
            print("[wasabi-link] pair revoke pc=%s approver=%s ip=%s"
                  % (pc_id[:6], ap_id[:6], _mask_ip(ip)), flush=True)
            self._json(200, {"ok": True, "pc_id": pc_id, "approver_id": ap_id,
                             "active_after": approver_active_count(ap_pub),
                             "closed": rev_closed})
            return

        self._send(404, b"", "text/plain")


def start_http():
    server = ThreadingHTTPServer((HTTP_HOST, HTTP_PORT), LinkHTTPHandler)
    server.daemon_threads = True
    t = threading.Thread(target=server.serve_forever, name="wasabi-link-http", daemon=True)
    t.start()
    return server


def persist_stats():
    try:
        keep = {k: int(v) for k, v in stats.items() if k != "connections"}
        save_json(STATS_PATH, keep)
    except Exception:
        pass
    try:
        with state_lock:
            save_json(DAILY_PATH, daily, label="daily")
    except Exception:
        pass


async def cleanup_loop():
    while True:
        await asyncio.sleep(120)
        try:
            persist_stats()
        except Exception:
            pass
        try:
            ts = now_s()
            with state_lock:
                for ip in [k for k, v in bans["ips"].items() if int(v) <= ts]:
                    bans["ips"].pop(ip, None)
                for did in [k for k, v in bans["devices"].items() if int(v) <= ts]:
                    bans["devices"].pop(did, None)
                save_json(BANS_PATH, bans)
        except Exception as e:
            try:
                print("[wasabi-link] cleanup error: %r" % (e,), flush=True)
            except Exception:
                pass
        try:
            if room_keys_cleanup():
                room_keys_save()
        except Exception as e:
            try:
                print("[wasabi-link] room cleanup error: %r" % (e,), flush=True)
            except Exception:
                pass


async def main():
    global LOOP
    LOOP = asyncio.get_running_loop()
    httpd = start_http()
    print("[wasabi-link] open signaling on ws://%s:%s/link ; http://%s:%s" %
          (HOST, PORT, HTTP_HOST, HTTP_PORT), flush=True)
    cleanup = asyncio.create_task(cleanup_loop())
    try:
        async with serve(handler, HOST, PORT, max_size=MAX_MSG, ping_interval=20, ping_timeout=30):
            await asyncio.Future()
    finally:
        cleanup.cancel()
        try:
            httpd.shutdown()
        except Exception:
            pass


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
