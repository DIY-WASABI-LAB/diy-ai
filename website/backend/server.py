#!/usr/bin/env python3
"""芥末的AI记录 · 极简配置 API（v1.1）

公开接口：
  GET  /api/health          健康检查
  GET  /api/cards           素材 SQLite 检索（关键词/分类/题材/标签/排序/分页；兼容旧角色卡）
  GET  /api/cards/related   基于分类、题材和标签的相关素材（兼容旧角色卡）
  GET  /api/config          站点 JSON（不包含 handshake）
  GET  /api/mobile-version  手机版本/更新配置
  GET  /api/mobile-ads      手机广告策略
  POST /api/mobile-ad-event 手机端直客广告事件（曝光/点击/返回/关闭/发奖，公开、限流）
  GET  /api/mobile-ad-postback  广告主对端回传（click_id + event + value，公开、限流）
  GET  /api/loader-ad       PC 模型装载器广告配置（含 imageBanner 图片轮播位）
  GET  /api/3d-ad           3D 文件生成器条幅广告（图片/多图轮播）
  GET  /api/voice-ad        麦克风美声（WinForms 桌面端）底部广告带图片轮播
后台接口（需先 POST /api/login 换会话 token，放在 X-Admin-Token 头）：
  POST /api/login           口令换短期会话 token
  GET  /api/config          含 handshake 的完整配置
  POST /api/config          保存站点 JSON
  POST /api/upload-image    上传素材展示图（图片封面 / 3D 预览图，位图），返回站内 /files/images 路径（仅管理员）
  POST /api/upload-ad-image 上传桌面图片广告素材，落公开 /files/images/ads，返回 https 绝对地址（仅管理员）
  POST /api/install         在线安装请求入队（仅管理员）
  GET  /api/install/queue   查看最近的安装请求
  GET  /api/backup-link/status   主/备信令状态（仅管理员）
  POST /api/backup-link/control  启停/重启/日志备用信令（仅管理员）
  GET  /api/link/overview        主/备信令房间与连接快照（仅管理员）
  GET  /api/admin/stats        主/备服务器实时占用快照（仅管理员）
  POST /api/link/server-control  启停/重启指定信令服务（仅管理员）
  POST /api/link/room-close      关闭指定信令上的房间（仅管理员）
  GET  /api/unlock/codes         解锁码列表与统计（仅管理员）
  GET  /api/admin/mobile-ad-stats  直客广告展示/点击/返回/发奖/回传统计（仅管理员）
  POST /api/unlock/codes         批量生成解锁码（仅管理员）
  POST /api/unlock/codes/revoke  作废未使用的解锁码（仅管理员）
  POST /api/unlock/codes/delete  删除解锁码（仅管理员）
  POST /api/unlock/redeem        手机端兑换解锁码（公开、限流；成功即销毁该码）
  POST /api/unlock/verify        手机端校验激活是否仍属于本机（公开、限流）
"""
import base64
import datetime
import hashlib
import contextlib
import fcntl
import hmac
import io
import json
import os
import secrets
import shutil
import sqlite3
import subprocess
import threading
import time
import traceback
import urllib.error
import urllib.request
import zipfile
import re
import mount_util
try:
    import card_store
except Exception as _card_store_import_error:  # 检索派生库缺失时不得拖垮主配置 API
    card_store = None
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse
from email.parser import BytesParser
from email.policy import default

BASE = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get("WASABI_DATA", "/var/www/wasabi/data")
LINK_DATA = os.environ.get("WASABI_LINK_DATA", os.path.join(DATA, "link"))
CONFIG = os.path.join(DATA, "site.json")
INSTALLS = os.path.join(DATA, "installs.jsonl")
ADMIN_PASSWORD = os.environ.get("WASABI_ADMIN_PASSWORD", "").strip()
SESSION_TTL = int(os.environ.get("WASABI_SESSION_TTL", "43200"))  # 12h
SESSION_IDLE = int(os.environ.get("WASABI_SESSION_IDLE", "7200"))  # 2h 无活动即失效
MAX_CONFIG_BYTES = 4 * 1024 * 1024
MAX_INSTALL_BYTES = 32 * 1024
MAX_MOUNT_BYTES = 8 * 1024 * 1024
SITE_HOSTS = ("jiemoai.work", "www.jiemoai.work")
# 匿名 /api/config 允许下发的顶层键（deny-by-default 白名单；已登录后台仍可取完整配置）
PUBLIC_CONFIG_KEYS = frozenset({
    "images", "heroText", "meta", "ads", "adRuntime", "layout",
    "mobileAds", "loaderAds", "mobilePay", "mobileApp", "mobileApps", "moliApps", "nav", "downloads",
    "registry", "posts", "install", "regShow", "linkEndpoints", "site", "discover",
})
# registry 条目里仅后台内部使用、不随公开配置下发的字段
PUBLIC_REGISTRY_DROP = frozenset({"cmd"})
# 20261219 防抓取：访客 Cookie / 角色卡接口限流 / nginx 守卫 / 蜜罐
VISITOR_COOKIE = "wasabi_v"
VISITOR_TTL = int(os.environ.get("WASABI_VISITOR_TTL", "43200"))  # 12h
VISITOR_SECRET_FILE = os.path.join(DATA, ".visitor_secret")
# 20261219 真卡 PNG 私密存储与短时一次性下载票据（真卡不放在可公开直链的目录）
CARD_FILES_DIR = os.environ.get("WASABI_CARD_FILES", os.path.join(os.path.dirname(DATA.rstrip("/")), "files", "mods"))
CARD_FILES_FALLBACK_DIR = os.path.join(DATA, "cards")
MAX_CARD_FILE_BYTES = 20 * 1024 * 1024
COVERS_DIR = os.environ.get("WASABI_COVERS", os.path.join(os.path.dirname(DATA.rstrip("/")), "files", "covers"))
# 素材展示图（图片素材封面 / 3D 素材预览图）公开目录；素材原文件走网盘，不落服务器
IMAGES_DIR = os.environ.get("WASABI_IMAGES", os.path.join(os.path.dirname(DATA.rstrip("/")), "files", "images"))
AD_IMAGES_DIR = os.environ.get("WASABI_AD_IMAGES", os.path.join(IMAGES_DIR, "ads"))
# 后台上传白名单：真卡只收 PNG / JSON；封面与展示图只收常见位图（不接收 SVG）
CARD_CARD_EXTS = {".png", ".json"}
COVER_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
CARD_UPLOAD_MAX_BYTES = MAX_CARD_FILE_BYTES
COVER_UPLOAD_MAX_BYTES = 8 * 1024 * 1024
IMAGE_UPLOAD_MAX_BYTES = 8 * 1024 * 1024
ZIP_UPLOAD_MAX_BYTES = 64 * 1024 * 1024
ZIP_MAX_ENTRIES = 2000
ZIP_MAX_TOTAL_BYTES = 256 * 1024 * 1024
CARD_TICKET_TTL = int(os.environ.get("WASABI_CARD_TICKET_TTL", "90"))
CARD_TICKET_MAX_USES = 4  # WebView 探测 + 系统下载器重试可能多次请求同一 URL
CARD_TICKET_WINDOW = 600
CARD_TICKET_LIMIT = 30
# 素材板块：一级分类与图片分辨率子类（条目 kind/installType=material，或 group/category 命中素材）
MATERIAL_KIND = "material"
MATERIAL_CATEGORIES = ("图片素材", "3D素材", "其他素材")
MATERIAL_IMAGE_GENRES = ("1080p", "手机分辨率", "2K", "4K")
VISITOR_LOCK = threading.Lock()
_VISITOR_SECRET = ""
CARD_API_WINDOW = 600
CARD_API_LIMIT = 60
CARD_ANON_MAX_PAGE_SIZE = 48
GUARD_STRIKE_WINDOW = 600
GUARD_STRIKE_LIMIT = 5
GUARD_BAN_TTL = 3600
BACKUP_HOST = os.environ.get("WASABI_BACKUP_HOST", "").strip()
BACKUP_USER = os.environ.get("WASABI_BACKUP_USER", "root").strip() or "root"
BACKUP_KEY = os.environ.get("WASABI_BACKUP_KEY", "/root/.ssh/wasabi-backup-ctl").strip()
BACKUP_SSH_TIMEOUT = 10
LINK_ADMIN_TOKEN = os.environ.get("WASABI_LINK_ADMIN_TOKEN", "").strip()
# 20261215 修复：本机 3003 无监听，管理 API 改走隧道 3103（env WASABI_LINK_ADMIN_BASE 可覆盖）
LINK_ADMIN_BASE = os.environ.get("WASABI_LINK_ADMIN_BASE", "http://127.0.0.1:3103").strip() or "http://127.0.0.1:3103"
LINK_ROOM_RE = re.compile(r"^[A-Z0-9]{4,16}$")

# 20261215 修复：CORS 白名单（env WASABI_CORS_ORIGINS 可覆盖）；无 Origin（原生直连/服务端到端）不返回 ACAO 头
CORS_ALLOWED_ORIGINS = tuple(
    o.strip().rstrip("/") for o in os.environ.get(
        "WASABI_CORS_ORIGINS",
        "https://jiemoai.work,https://www.jiemoai.work,http://127.0.0.1:8766,http://127.0.0.1:*,http://localhost:*"
    ).split(",") if o.strip()
)


def _cors_origin(origin):
    """回显被白名单命中的 Origin；未命中或无 Origin 返回 None（不加 ACAO 头）。"""
    origin = (origin or "").strip()
    if not origin:
        return None
    for allowed in CORS_ALLOWED_ORIGINS:
        if allowed.endswith(":*"):
            prefix = allowed[:-2]  # scheme://host
            if origin == prefix or origin.startswith(prefix + ":"):
                return origin
        elif origin == allowed:
            return origin
    return None

LOCK = threading.Lock()
SESSION_LOCK = threading.Lock()
CARD_INDEX_LOCK = threading.Lock()
CARD_INDEX = None
# 只存 token 的 SHA-256 摘要，不落明文；值为 {"exp": 单调秒, "last": 最近活动单调秒}
SESSIONS = {}
LOGIN_FAILS = {}       # ip -> [timestamps]
INSTALL_HITS = {}      # ip -> [timestamps]
UNLOCK_CODES = os.path.join(DATA, "unlock-codes.json")
UNLOCK_ACTIVATIONS = os.path.join(DATA, "unlock-activations.json")
REDEEM_HITS = {}       # ip -> [timestamps]
VERIFY_HITS = {}       # ip -> [timestamps]
AD_EVENT_HITS = {}     # ip -> [timestamps] 直客广告事件上报限流
AD_POSTBACK_HITS = {}  # ip -> [timestamps] 对端回传限流
GUARD_LOCK = threading.Lock()
CARD_API_HITS = {}     # ip -> [timestamps]
MATERIAL_HITS = {}     # ip -> [timestamps] 4K 素材下载/预览限流
CARD_TICKET_HITS = {}  # ip -> [timestamps]
CARD_TICKETS = {}      # nonce -> {"exp": unix 秒, "ip": 客户端 IP, "ua": UA 指纹, "uses": 已用次数}
GUARD_EVENTS = {}      # ip -> [timestamps]
GUARD_BANS = {}        # ip -> 单调秒（到期时间）
UNLOCK_LOCK = threading.RLock()
UNLOCK_PLANS = {
    "month": {"days": 30, "label": "免费 30 天"},
    "year": {"days": 365, "label": "免费 1 年"},
    "forever": {"days": 0, "label": "永久免费（关闭全部广告）"},
}
UNLOCK_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def find_registry_item(ident):
    """按 id 从服务端配置里查组件；安装队列只信这里，不信客户端上送的 name/cmd。"""
    ident = str(ident or "").strip()
    if not ident or not os.path.exists(CONFIG):
        return None
    with LOCK:
        try:
            with open(CONFIG, "r", encoding="utf-8") as f:
                cfg = json.load(f)
        except Exception:
            return None
    registry = cfg.get("registry") if isinstance(cfg, dict) else []
    if not isinstance(registry, list):
        return None
    for r in registry:
        if isinstance(r, dict) and str(r.get("id") or "") == ident:
            return r
    return None


def is_material_registry_item(item):
    """素材条目判定：kind/installType=material，或 group 含“素材”，或 category 命中素材分类。"""
    if not isinstance(item, dict):
        return False
    kind = str(item.get("kind") or item.get("installType") or "").lower()
    group = str(item.get("group") or "")
    category = str(item.get("category") or "")
    return kind == MATERIAL_KIND or ("素材" in group) or (category in MATERIAL_CATEGORIES)


def is_card_registry_item(item):
    """与前台一致的“角色卡/素材”判定；匿名配置不携带这些条目，统一改走 /api/cards。"""
    if not isinstance(item, dict) or not item.get("name"):
        return False
    if is_material_registry_item(item):
        return True
    kind = item.get("kind") or item.get("installType") or "mod"
    return kind == "mod" or ("角色" in str(item.get("group") or ""))


def moli_splash_off(app):
    """adMaster 关闭时：三款 MOLI APK 开屏广告全部停用（不初始化 SDK、不显示直链）。"""
    if not isinstance(app, dict):
        return app
    sp = app.get("splash")
    if isinstance(sp, dict):
        sp["enabled"] = False
        sp["mode"] = "off"
        sdk = sp.get("sdk")
        if isinstance(sdk, dict):
            sdk["enabled"] = False
        direct = sp.get("direct")
        if isinstance(direct, dict):
            direct["url"] = ""
    return app


def public_config_view(cfg):
    """匿名视角：只投影白名单顶层键；registry 剥离内部字段与角色卡条目。"""
    if not isinstance(cfg, dict):
        return cfg
    out = {}
    for key in PUBLIC_CONFIG_KEYS:
        if key in cfg:
            out[key] = cfg[key]
    if "linkEndpoints" in out:
        out["linkEndpoints"] = normalize_link_endpoints(out["linkEndpoints"])
    _master_on = ads_master_enabled(cfg)
    if "loaderAds" in out:
        out["loaderAds"] = normalize_loader_ads(out["loaderAds"])
        if not _master_on:
            out["loaderAds"]["enabled"] = False
    if "mobileAds" in out:
        out["mobileAds"] = normalize_mobile_ads(out["mobileAds"], for_public=True)
        if not _master_on and isinstance(out["mobileAds"], dict):
            out["mobileAds"]["enabled"] = False
    if not _master_on:
        # 20261225：广告总开关也覆盖旧站点广告位，避免 ads/adRuntime 绕过总开关。
        if isinstance(out.get("adRuntime"), dict):
            out["adRuntime"]["enabled"] = False
        if "ads" in out:
            out["ads"] = []
    if "moliApps" in out:
        out["moliApps"] = normalize_moli_apps(out["moliApps"])
        if not _master_on and isinstance(out["moliApps"], dict):
            for _moli in out["moliApps"].values():
                moli_splash_off(_moli)
    if "mobileApps" in out:
        out["mobileApps"] = normalize_mobile_apps(out["mobileApps"])
        _prof = mobile_app_profile_from(out)
        if isinstance(out["mobileApps"], dict):
            out["mobileApps"] = {k: align_mobile_app_view(v, _prof) for k, v in out["mobileApps"].items()}
    if isinstance(out.get("mobileApp"), dict):
        out["mobileApp"] = align_mobile_app_view(out["mobileApp"], mobile_app_profile_from(out))
    reg = out.get("registry")
    if isinstance(reg, list):
        out["registry"] = [
            {kk: vv for kk, vv in x.items() if kk not in PUBLIC_REGISTRY_DROP}
            if isinstance(x, dict) else x
            for x in reg
            if not is_card_registry_item(x)
        ]
    return out


# 匿名 /api/cards 只下发展示所需字段；真卡文件名 pkg、内部命令和正文一律不外泄。
CARD_PUBLIC_FIELDS = (
    "id", "name", "category", "genre", "group", "desc", "description", "excerpt",
    "cover", "coverUrl", "updated", "version", "compat", "downloads", "tags",
    "url", "code", "width", "height", "credit", "commercial", "commercialNote", "sourceSite", "sourceUrl", "license", "nasaId",
    "aiGenerated", "aiNote", "origin", "theme", "style",
)


def public_card_view(item):
    if not isinstance(item, dict):
        return item
    out = {}
    for key in CARD_PUBLIC_FIELDS:
        if key in item:
            out[key] = item[key]
    if not isinstance(out.get("tags"), list):
        out["tags"] = []
    return out


def build_plugins_index(cfg):
    """把 registry 里 installType=dsh 的条目转成 DSH 兼容索引。"""
    registry = cfg.get("registry") if isinstance(cfg, dict) else []
    if not isinstance(registry, list):
        registry = []
    plugins = []
    for r in registry:
        if not isinstance(r, dict) or r.get("installType") != "dsh":
            continue
        pkg = str(r.get("pkg") or "").strip()
        if not pkg:
            continue
        compat = str(r.get("compat") or "*").replace("DSH", "").strip() or "*"
        item = {
            "name": pkg,
            "title": {"zh": r.get("name") or pkg, "en": r.get("name") or pkg},
            "homepage": r.get("url") or "",
            "metadata": {
                "category": r.get("category") or "tools",
                "keywords": ["dsh", "dsh-plugin", "wasabi"],
            },
            "versions": [{
                "version": str(r.get("version") or "1.0.0").lstrip("v"),
                "publishTimestamp": r.get("updated") or "",
                "source": {"type": "npm", "registry": "https://registry.npmjs.org/"},
                "engines": {"dsh": compat},
            }],
            "description": {
                "zh": r.get("desc") or "",
                "en": r.get("desc") or "",
            },
        }
        if r.get("sha"):
            item["metadata"]["sha256"] = r.get("sha")
        plugins.append(item)
    return {
        "format": 1,
        "title": {"zh": "芥末的AI记录 · 插件索引", "en": "Wasabi DIY-AI Plugin Index"},
        "description": {
            "zh": "DSH 可直接添加的插件索引；只收录 installType=dsh 的条目。",
            "en": "DSH-compatible plugin index; only installType=dsh entries.",
        },
        "metadata": {
            "categories": ["appearance", "tools", "model"],
            "sortKeys": ["name"],
            "labels": {"zh": "芥末插件", "en": "Wasabi Plugins"},
        },
        "plugins": plugins,
    }


def _run(cmd, timeout=10, stdin_text=None):
    try:
        p = subprocess.run(cmd, input=stdin_text, capture_output=True, text=True, timeout=timeout)
        return p.returncode, p.stdout.strip(), p.stderr.strip()
    except Exception as exc:
        return 1, "", str(exc)


def _systemctl_value(*args):
    code, out, err = _run(["systemctl", *args], timeout=6)
    return out if code == 0 else (err or out)


def _link_health(url=None):
    # 20261215 修复：默认探隧道 3103；env WASABI_LINK_HEALTH_URL 可覆盖，未传参不再探已死的本机 3003
    url = url or os.environ.get("WASABI_LINK_HEALTH_URL", "http://127.0.0.1:3103/link/health")
    try:
        with urllib.request.urlopen(url, timeout=3) as resp:
            return json.loads(resp.read().decode("utf-8", "replace"))
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:160]}


def primary_link_status():
    active = _systemctl_value("is-active", "wasabi-link") or "unknown"
    enabled = _systemctl_value("is-enabled", "wasabi-link") or "unknown"
    pid = _systemctl_value("show", "-p", "MainPID", "--value", "wasabi-link") or "0"
    since = _systemctl_value("show", "-p", "ActiveEnterTimestamp", "--value", "wasabi-link") or ""
    return {
        "ok": active == "active",
        "role": "primary",
        "host": SITE_HOSTS[0],
        "service": "wasabi-link",
        "active": active,
        "enabled": enabled,
        "pid": int(pid) if pid.isdigit() else 0,
        "since": since,
        "health": _link_health() if active == "active" else None,
    }


def _backup_ssh(action, stdin_text=None):
    if not BACKUP_HOST:
        return {"ok": False, "configured": False, "error": "WASABI_BACKUP_HOST not configured"}
    if not os.path.exists(BACKUP_KEY):
        return {"ok": False, "configured": False, "error": "backup SSH key missing"}
    cmd = [
        "ssh", "-i", BACKUP_KEY,
        "-o", "BatchMode=yes",
        "-o", "StrictHostKeyChecking=yes",
        "-o", "ConnectTimeout=5",
        "-o", "ServerAliveInterval=5",
        "%s@%s" % (BACKUP_USER, BACKUP_HOST),
        action,
    ]
    code, out, err = _run(cmd, timeout=BACKUP_SSH_TIMEOUT, stdin_text=stdin_text)
    try:
        result = json.loads(out)
    except Exception:
        result = {"ok": False, "error": (err or out or "backup command failed")[:300]}
    result.setdefault("configured", True)
    result.setdefault("host", BACKUP_HOST)
    if code != 0 and result.get("ok") is not False:
        result["ok"] = False
        result.setdefault("error", (err or out or "backup command failed")[:300])
    return result


BACKUP_SYNC_FILES = ("link_tickets.json", "link_bans.json", "link_policy.json", "endpoints.json")


def sync_backup_data():
    payload = {"files": {}}
    for name in BACKUP_SYNC_FILES:
        path = os.path.join(LINK_DATA, name)
        if not os.path.exists(path):
            continue
        try:
            with open(path, "r", encoding="utf-8") as f:
                payload["files"][name] = f.read()
        except Exception as exc:
            return {"ok": False, "error": "read %s: %s" % (name, exc)}
    if not payload["files"]:
        return {"ok": False, "error": "no link data files to sync"}
    result = _backup_ssh("sync", stdin_text=json.dumps(payload, ensure_ascii=False))
    if result.get("ok"):
        result["files"] = sorted(payload["files"].keys())
    return result


def backup_control(action):
    if action not in ("status", "start", "stop", "restart", "logs"):
        return {"ok": False, "error": "unsupported action"}
    if action == "logs":
        return _backup_ssh("logs")
    if action in ("start", "restart"):
        # 先停掉旧进程，避免它把内存里的旧票据回写到磁盘；再同步票据快照后启动。
        stop = _backup_ssh("stop")
        if not stop.get("ok"):
            return stop
        sync = sync_backup_data()
        if not sync.get("ok"):
            return sync
        result = _backup_ssh("start")
        result["sync"] = {"ok": True, "files": sync.get("files", [])}
        return result
    return _backup_ssh(action)


def backup_status():
    result = _backup_ssh("status")
    result["checkedAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    return result


def _link_admin_json(path, payload=None, timeout=8):
    if not LINK_ADMIN_TOKEN:
        return {"ok": False, "error": "WASABI_LINK_ADMIN_TOKEN not configured"}
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        LINK_ADMIN_BASE + path,
        data=data,
        headers={"X-Admin-Token": LINK_ADMIN_TOKEN, **({"Content-Type": "application/json"} if data else {})},
        method="POST" if data else "GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as exc:
        try:
            return json.loads(exc.read().decode("utf-8", "replace"))
        except Exception:
            return {"ok": False, "error": "link admin HTTP %s" % exc.code}
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:160]}


def link_policy_get():
    return _link_admin_json("/link/admin/api/policy")


def link_policy_set(body):
    payload = {}
    if isinstance(body, dict):
        for key in ("dailyFreeMinutes", "adRewardMinutes", "dailyLimitMinutes", "failGrantMinutes", "failCooldownMinutes"):
            if key in body:
                try:
                    payload[key] = max(0, min(1440, int(body[key])))
                except Exception:
                    pass
    return _link_admin_json("/link/admin/api/policy", payload)


def primary_link_snapshot():
    status = primary_link_status()
    admin = _link_admin_json("/link/admin/api/devices?limit=500")
    rooms = admin.get("rooms") if isinstance(admin.get("rooms"), list) else []
    devices = admin.get("devices") if isinstance(admin.get("devices"), list) else []
    stats = admin.get("stats") if isinstance(admin.get("stats"), dict) else {}
    return {
        "id": "primary",
        "label": "主信令",
        "host": SITE_HOSTS[0],
        "status": status,
        "rooms": rooms,
        "devices": devices,
        "stats": stats,
        "total": admin.get("total") or len(devices),
        "error": admin.get("error") or admin.get("why") or "",
    }


def backup_link_snapshot():
    raw = _backup_ssh("rooms")
    status_fields = ("ok", "configured", "active", "enabled", "pid", "since", "service", "health", "checkedAt")
    status = {key: raw.get(key) for key in status_fields}
    status["host"] = BACKUP_HOST
    rooms = raw.get("rooms") if isinstance(raw.get("rooms"), list) else []
    devices = raw.get("devices") if isinstance(raw.get("devices"), list) else []
    stats = raw.get("stats") if isinstance(raw.get("stats"), dict) else {}
    return {
        "id": "backup",
        "label": "备用信令",
        "host": BACKUP_HOST,
        "status": status,
        "rooms": rooms,
        "devices": devices,
        "stats": stats,
        "total": raw.get("total") or len(devices),
        "error": raw.get("error") or "",
    }


def link_overview():
    return {
        "ok": True,
        "servers": [primary_link_snapshot(), backup_link_snapshot()],
        "checkedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
    }


def link_daily_snapshot(day=None):
    path = "/link/admin/api/daily"
    if day:
        path += "?day=" + str(day)
    return _link_admin_json(path)


def _read_proc_cpu():
    def sample():
        try:
            with open("/proc/stat", "r", encoding="utf-8") as f:
                parts = f.readline().split()[1:]
            vals = [int(x) for x in parts]
            idle = vals[3] + (vals[4] if len(vals) > 4 else 0)
            return sum(vals), idle
        except Exception:
            return None, None
    total1, idle1 = sample()
    time.sleep(0.12)
    total2, idle2 = sample()
    if total1 is None or total2 is None or total2 == total1:
        return None
    delta_total = total2 - total1
    delta_idle = idle2 - idle1
    if delta_total <= 0:
        return None
    return round(max(0.0, min(100.0, (1 - delta_idle / delta_total) * 100)), 1)


def _read_mem():
    info = {}
    try:
        with open("/proc/meminfo", "r", encoding="utf-8") as f:
            for line in f:
                k, _, rest = line.partition(":")
                v = rest.strip().split()
                if v:
                    info[k] = int(v[0])  # kB
        total = info.get("MemTotal")
        avail = info.get("MemAvailable")
        if not total:
            return None
        used = total - avail if avail is not None else total - info.get("MemFree", 0)
        pct = round(used / total * 100, 1) if total else None
        return {
            "memTotalMb": round(total / 1024, 1),
            "memUsedMb": round(used / 1024, 1),
            "memPct": pct,
        }
    except Exception:
        return None


def _read_disk():
    try:
        usage = shutil.disk_usage("/")
        total = usage.total
        used = usage.used
        return {
            "diskTotalGb": round(total / 1024 / 1024 / 1024, 1),
            "diskUsedGb": round(used / 1024 / 1024 / 1024, 1),
            "diskPct": round(used / total * 100, 1) if total else None,
        }
    except Exception:
        return None


def _read_proc_count():
    try:
        return len([p for p in os.listdir("/proc") if p.isdigit()])
    except Exception:
        return None


def admin_stats():
    primary = {"host": SITE_HOSTS[0], "role": "primary"}
    cpu = _read_proc_cpu()
    mem = _read_mem() or {}
    disk = _read_disk() or {}
    try:
        load = list(os.getloadavg())
    except Exception:
        load = None
    try:
        with open("/proc/uptime", "r", encoding="utf-8") as f:
            uptime = float(f.read().split()[0])
    except Exception:
        uptime = None
    primary.update({
        "cpuPct": cpu,
        "loadAvg": load,
        "uptimeSec": uptime,
        "procs": _read_proc_count(),
    })
    primary.update(mem)
    primary.update(disk)

    backup = {"host": BACKUP_HOST, "configured": bool(BACKUP_HOST), "status": None}
    snap = link_overview()
    for srv in snap.get("servers") or []:
        if srv.get("id") == "primary":
            primary["rooms"] = len(srv.get("rooms") or [])
            primary["devices"] = len(srv.get("devices") or [])
        elif srv.get("id") == "backup":
            backup.update({
                "host": srv.get("host") or BACKUP_HOST,
                "status": srv.get("status"),
                "rooms": len(srv.get("rooms") or []),
                "devices": len(srv.get("devices") or []),
                "error": srv.get("error") or "",
            })

    # 备用机主机级指标：受控脚本开放 stats 动作后返回；未开放时这些字段留空，前端降级展示状态行。
    bk = _backup_ssh("stats")
    if isinstance(bk, dict) and bk.get("ok"):
        for k in ("cpuPct", "memPct", "diskPct", "loadAvg", "uptimeSec", "procs",
                  "memUsedMb", "memTotalMb", "diskUsedGb", "diskTotalGb"):
            if k in bk:
                backup[k] = bk[k]

    return {
        "ok": True,
        "primary": primary,
        "backup": backup,
        "checkedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
    }


def close_link_room(target, room, seconds=120):
    body = {"room": room, "seconds": max(10, min(3600, int(seconds or 120)))}
    if target == "primary":
        return _link_admin_json("/link/admin/api/close-room", body)
    if target == "backup":
        return _backup_ssh("close-room", stdin_text=json.dumps(body, ensure_ascii=False))
    return {"ok": False, "error": "unknown signaling server"}


def control_link_server(target, action):
    if action not in ("start", "stop", "restart"):
        return {"ok": False, "error": "unsupported action"}
    if target == "primary":
        code, out, err = _run(["systemctl", action, "wasabi-link"], timeout=20)
        if code != 0:
            return {"ok": False, "target": target, "action": action,
                    "error": (err or out or "systemctl failed")[:300]}
        time.sleep(1)
        return {"ok": True, "target": target, "action": action, "status": primary_link_status()}
    if target == "backup":
        result = backup_control(action)
        result["target"] = target
        result["action"] = action
        return result
    return {"ok": False, "error": "unknown signaling server"}


def ensure_dir():
    os.makedirs(DATA, exist_ok=True)


def json_bytes(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def client_ip(handler):
    peer = handler.client_address[0]
    # 20261215 修复：仅当直连对端是回环（nginx 反代进来）才采信 X-Real-IP；外网直连一律用连接对端，防伪造头
    if peer in ("127.0.0.1", "::1"):
        forwarded = handler.headers.get("X-Real-IP", "")
        if forwarded:
            return forwarded.strip()
    return peer


# 20261215 修复：内部错误落完整 traceback；单条截断 8KB 避免爆盘
_TRACEBACK_LIMIT = 8192


def _log_internal(exc, context=""):
    tb = traceback.format_exc()
    if len(tb) > _TRACEBACK_LIMIT:
        tb = tb[:_TRACEBACK_LIMIT] + "\n...(traceback truncated)"
    tag = (" [" + context + "]") if context else ""
    print("internal error: %s%s\n%s" % (exc, tag, tb), flush=True)


def prune_bucket(bucket, ip, window, limit):
    now = time.monotonic()
    arr = [t for t in bucket.get(ip, []) if now - t < window]
    bucket[ip] = arr
    return len(arr) < limit


def add_hit(bucket, ip):
    bucket.setdefault(ip, []).append(time.monotonic())


# ---------- 20261219 防抓取：访客 Cookie / 接口限流 / 守卫与蜜罐 ----------
_SCRIPT_UA_RE = re.compile(
    r"(?i)(python|curl|wget|scrapy|aiohttp|httpx|requests|urllib|go-http-client|"
    r"java/|okhttp|libwww|httpclient|node-fetch|axios|phantomjs|headlesschrome|"
    r"playwright|puppeteer|selenium|spider|crawler|bot/)"
)


def is_script_ua(ua):
    ua = str(ua or "").strip()
    return (not ua) or bool(_SCRIPT_UA_RE.search(ua))


def visitor_secret():
    global _VISITOR_SECRET
    if _VISITOR_SECRET:
        return _VISITOR_SECRET
    with VISITOR_LOCK:
        if _VISITOR_SECRET:
            return _VISITOR_SECRET
        secret = ""
        try:
            if os.path.exists(VISITOR_SECRET_FILE):
                with open(VISITOR_SECRET_FILE, "r", encoding="utf-8") as f:
                    secret = f.read().strip()
            if len(secret) < 32:
                secret = secrets.token_hex(32)
                ensure_dir()
                fd = os.open(VISITOR_SECRET_FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as f:
                    f.write(secret)
        except Exception as exc:
            _log_internal(exc, "visitor-secret")
            secret = secrets.token_hex(32)
        _VISITOR_SECRET = secret
        return secret


def _visitor_ua_tag(ua):
    msg = ("ua|" + str(ua or "")).encode("utf-8", "replace")
    return hmac.new(visitor_secret().encode("utf-8"), msg, hashlib.sha256).hexdigest()[:16]


def make_visitor_token(ua, now=None):
    exp = int((time.time() if now is None else now) + VISITOR_TTL)
    tag = _visitor_ua_tag(ua)
    sig = hmac.new(
        visitor_secret().encode("utf-8"),
        ("v1|%d|%s" % (exp, tag)).encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return "v1.%d.%s.%s" % (exp, tag, sig)


def check_visitor_token(token, ua, now=None):
    try:
        parts = str(token or "").split(".")
        if len(parts) != 4 or parts[0] != "v1":
            return False
        exp = int(parts[1])
        tag = parts[2]
        sig = parts[3]
        now_i = int(time.time() if now is None else now)
        if exp <= now_i or exp > now_i + VISITOR_TTL + 300:
            return False
        if not hmac.compare_digest(tag, _visitor_ua_tag(ua)):
            return False
        expected = hmac.new(
            visitor_secret().encode("utf-8"),
            ("v1|%d|%s" % (exp, tag)).encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(sig, expected)
    except Exception:
        return False


def parse_cookie_header(header):
    out = {}
    for part in str(header or "").split(";"):
        if "=" in part:
            key, val = part.split("=", 1)
            out[key.strip()] = val.strip()
    return out


def should_issue_visitor_cookie(handler):
    """只给同源页面里的浏览器请求发访客 Cookie；脚本/跨站/无头 UA 不发。"""
    ua = handler.headers.get("User-Agent", "")
    if is_script_ua(ua):
        return False
    mode = (handler.headers.get("Sec-Fetch-Mode", "") or "").strip().lower()
    site = (handler.headers.get("Sec-Fetch-Site", "") or "").strip().lower()
    if site in ("same-origin", "same-site") and mode in ("cors", "same-origin", "navigate"):
        return True
    ref = handler.headers.get("Referer", "")
    host = (handler.headers.get("Host", "") or "").split(":")[0].lower()
    if ref and host and mode != "no-cors":
        try:
            ref_host = urlparse(ref).netloc.split("@")[-1].split(":")[0].lower()
        except Exception:
            ref_host = ""
        if ref_host == host:
            return True
    return False


def rate_limit_allow(bucket, ip, window, limit):
    """线程安全的滑动窗口限流；放行时记一次，超限返回 (False, retry_after_sec)。"""
    now = time.monotonic()
    with GUARD_LOCK:
        arr = [t for t in bucket.get(ip, []) if now - t < window]
        if len(arr) >= limit:
            bucket[ip] = arr
            return False, max(1, int(window - (now - arr[0])) + 1)
        arr.append(now)
        bucket[ip] = arr
        if len(bucket) > 4096:
            for key in list(bucket.keys()):
                if not bucket[key] or now - bucket[key][-1] >= window:
                    bucket.pop(key, None)
        return True, 0


def guard_banned(ip):
    now = time.monotonic()
    with GUARD_LOCK:
        exp = GUARD_BANS.get(ip, 0)
        if exp and exp <= now:
            GUARD_BANS.pop(ip, None)
            return False
        return exp > now


def guard_record_violation(ip, reason="violation"):
    if not ip:
        return
    now = time.monotonic()
    with GUARD_LOCK:
        if GUARD_BANS.get(ip, 0) > now:
            return
        arr = [t for t in GUARD_EVENTS.get(ip, []) if now - t < GUARD_STRIKE_WINDOW]
        arr.append(now)
        if len(arr) >= GUARD_STRIKE_LIMIT:
            GUARD_BANS[ip] = now + GUARD_BAN_TTL
            GUARD_EVENTS.pop(ip, None)
            print("guard ban ip=%s reason=%s" % (ip, reason), flush=True)
            return
        GUARD_EVENTS[ip] = arr
        if len(GUARD_EVENTS) > 4096:
            for key in list(GUARD_EVENTS.keys()):
                if not GUARD_EVENTS[key] or now - GUARD_EVENTS[key][-1] >= GUARD_STRIKE_WINDOW:
                    GUARD_EVENTS.pop(key, None)


# ---------------- 后台角色卡 / 封面上传辅助 ----------------

def _safe_upload_name(filename):
    """清洗上传文件名：去路径与穿越、替换非法文件名字符，保留 unicode；空则回退。"""
    base = os.path.basename(str(filename or "").replace("\\", "/"))
    base = base.strip().strip(".")
    base = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "-", base)
    base = re.sub(r"-{2,}", "-", base).strip("-._")
    if not base:
        base = "card"
    return base[:120]


def _sniff_image_ext(data):
    if data[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if data[:8].startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return ".gif"
    return None


def _parse_multipart(handler, limit_bytes):
    """解析 multipart/form-data，返回 ({field: [(filename, bytes), ...]}, error)。"""
    try:
        n = int(handler.headers.get("Content-Length", "0") or "0")
    except ValueError:
        n = 0
    if n <= 0:
        return {}, "empty body"
    if n > limit_bytes:
        return {}, "body too large"
    ctype = handler.headers.get("Content-Type", "")
    if "multipart/form-data" not in ctype.lower():
        return {}, "multipart required"
    body = handler.rfile.read(n)
    message = BytesParser(policy=default).parsebytes(
        b"Content-Type: " + ctype.encode("utf-8") + b"\r\nMIME-Version: 1.0\r\n\r\n" + body
    )
    out = {}
    for part in message.iter_parts():
        name = part.get_param("name", header="content-disposition")
        if not name:
            continue
        filename = part.get_filename() or ""
        payload = part.get_payload(decode=True) or b""
        out.setdefault(name, []).append((filename, payload))
    return out, None


def _store_file(directory, filename, data, public_prefix, allowed_exts, max_bytes, kind):
    """落盘到指定目录，做后缀/大小/魔数/穿越校验；返回 (public_path, error)。"""
    if not data:
        return None, "empty file"
    if len(data) > max_bytes:
        return None, "file too large"
    ext = os.path.splitext(os.path.basename(filename))[1].lower()
    if ext not in allowed_exts:
        return None, "extension %s not allowed" % (ext or "(none)")
    if kind == "cover":
        if _sniff_image_ext(data) is None:
            return None, "image magic mismatch"
    elif kind == "card" and ext == ".json":
        try:
            json.loads(data.decode("utf-8"))
        except Exception:
            return None, "invalid json"
    elif kind == "card" and ext == ".png":
        if not data[:8].startswith(b"\x89PNG\r\n\x1a\n"):
            return None, "png magic mismatch"
    os.makedirs(directory, exist_ok=True)
    safe = _safe_upload_name(filename)
    root, e = os.path.splitext(safe)
    if e.lower() != ext:
        safe = root + ext
    full = os.path.realpath(os.path.join(directory, safe))
    base = os.path.realpath(directory)
    if not (full == base or full.startswith(base + os.sep)):
        return None, "invalid path"
    with open(full, "wb") as f:
        f.write(data)
    return "%s/%s" % (public_prefix, safe), None


def resolve_card_file(card):
    """把卡片条目解析到私密目录中的真卡文件，禁止路径穿越；找不到返回空串。"""
    if not isinstance(card, dict):
        return ""
    ident = str(card.get("id") or "").strip()
    pkg = str(card.get("pkg") or "").strip()
    names = []
    if pkg:
        raw_path = urlparse(pkg).path if "://" in pkg else pkg.split("?", 1)[0].split("#", 1)[0]
        name = os.path.basename(raw_path.replace("\\", "/"))
        if name and name not in (".", ".."):
            names.append(name)
    if ident and ident not in (".", ".."):
        for suffix in (".png", ".json"):
            cand = ident + suffix
            if cand not in names:
                names.append(cand)
    if ident and ident not in names:
        names.append(ident)
    for directory in (CARD_FILES_DIR, CARD_FILES_FALLBACK_DIR):
        if not directory:
            continue
        base = os.path.realpath(directory)
        for name in names:
            full = os.path.realpath(os.path.join(base, name))
            if full.startswith(base + os.sep) and os.path.isfile(full):
                return full
    return ""


def card_file_meta(path, card):
    ext = os.path.splitext(path)[1].lower()
    content_type = {
        ".png": "image/png",
        ".json": "application/json; charset=utf-8",
    }.get(ext, "application/octet-stream")
    raw_name = str((card or {}).get("name") or (card or {}).get("id") or "card")
    safe = re.sub(r"[^A-Za-z0-9._-]+", "-", raw_name).strip("-._")[:60] or "card"
    if len(safe) < 2:
        fallback = re.sub(r"[^A-Za-z0-9._-]+", "-", str((card or {}).get("id") or "card")).strip("-._")[:60]
        if fallback:
            safe = fallback
    return safe + (ext if ext in (".png", ".json") else ".bin"), content_type


def issue_card_ticket(card_id, ip, now=None):
    now_i = int(time.time() if now is None else now)
    exp = now_i + CARD_TICKET_TTL
    nonce = secrets.token_hex(12)
    idpart = base64.urlsafe_b64encode(str(card_id).encode("utf-8")).decode("ascii").rstrip("=")
    msg = "card-ticket|%s|%d|%s" % (idpart, exp, nonce)
    sig = hmac.new(visitor_secret().encode("utf-8"), msg.encode("utf-8"), hashlib.sha256).hexdigest()[:32]
    with GUARD_LOCK:
        for key in [k for k, v in CARD_TICKETS.items() if not isinstance(v, dict) or v.get("exp", 0) <= now_i]:
            CARD_TICKETS.pop(key, None)
        if len(CARD_TICKETS) > 4096:
            for key in list(CARD_TICKETS.keys())[:1024]:
                CARD_TICKETS.pop(key, None)
        CARD_TICKETS[nonce] = {"exp": exp, "ip": str(ip or ""), "uses": 0}
    url = "/api/cards/file?id=%s&exp=%d&n=%s&sig=%s" % (idpart, exp, nonce, sig)
    return {"url": url, "expiresIn": CARD_TICKET_TTL}


def consume_card_ticket(query, ip):
    """校验短时下载票据（绑定 IP，短时间内允许 WebView/下载器多次读取）；返回 card_id 或 None。"""
    idpart = str((query.get("id") or [""])[0])
    exp_s = str((query.get("exp") or [""])[0])
    nonce = str((query.get("n") or [""])[0])
    sig = str((query.get("sig") or [""])[0])
    if not idpart or not nonce or not sig:
        return None
    try:
        exp = int(exp_s)
    except (TypeError, ValueError):
        return None
    now_i = int(time.time())
    if exp < now_i or exp > now_i + CARD_TICKET_TTL + 10:
        return None
    msg = "card-ticket|%s|%s|%s" % (idpart, exp_s, nonce)
    expected = hmac.new(visitor_secret().encode("utf-8"), msg.encode("utf-8"), hashlib.sha256).hexdigest()[:32]
    if not hmac.compare_digest(sig, expected):
        return None
    with GUARD_LOCK:
        stored = CARD_TICKETS.get(nonce)
        if not isinstance(stored, dict):
            return None
        if stored.get("exp") != exp or stored.get("exp", 0) < now_i:
            CARD_TICKETS.pop(nonce, None)
            return None
        if stored.get("ip") != str(ip or ""):
            return None
        uses = int(stored.get("uses") or 0)
        if uses >= CARD_TICKET_MAX_USES:
            CARD_TICKETS.pop(nonce, None)
            return None
        stored["uses"] = uses + 1
        if uses + 1 >= CARD_TICKET_MAX_USES:
            CARD_TICKETS.pop(nonce, None)
    try:
        pad = "=" * (-len(idpart) % 4)
        card_id = base64.urlsafe_b64decode((idpart + pad).encode("ascii")).decode("utf-8")
    except Exception:
        return None
    return card_id or None


def config_version():
    """配置文件内容的短哈希；作为乐观锁版本号，避免两个后台互相覆盖。"""
    try:
        with open(CONFIG, "rb") as f:
            return hashlib.sha256(f.read()).hexdigest()[:32]
    except Exception:
        return ""


def get_card_index():
    """惰性创建 SQLite 派生检索库；调用方负责捕获检索层异常。"""
    global CARD_INDEX
    if card_store is None:
        raise RuntimeError("card_store module unavailable: %s" % _card_store_import_error)
    if CARD_INDEX is None:
        with CARD_INDEX_LOCK:
            if CARD_INDEX is None:
                CARD_INDEX = card_store.CardIndex(DATA, CONFIG)
    return CARD_INDEX


def schedule_card_index_sync(config_obj):
    """配置提交后异步重建/增量同步卡片索引；site.json 仍是唯一真值。"""
    if card_store is None or not isinstance(config_obj, dict):
        return

    def _run():
        try:
            index = get_card_index()
            registry = config_obj.get("registry")
            # 4K 图片素材清单在独立的 materials.jsonl，必须与 registry 合并对账；
            # 否则只喂空 registry 会把素材索引整表清空。
            index.sync_registry_with_materials(registry if isinstance(registry, list) else [])
        except Exception as exc:
            _log_internal(exc, "card-index-sync")

    threading.Thread(target=_run, name="card-index-sync", daemon=True).start()


def _has_dangerous_keys(obj, depth=0):
    if depth > 24:
        return True
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in ("__proto__", "constructor", "prototype"):
                return True
            if _has_dangerous_keys(v, depth + 1):
                return True
    elif isinstance(obj, list):
        for v in obj[:2000]:
            if _has_dangerous_keys(v, depth + 1):
                return True
    return False


def normalize_loader_ads(raw):
    """PC 模型装载器广告段白名单归一。
    输出扁平对象：enabled 布尔、mode 单/双槽、slots 最多 2 条 {text,url}；
    跳转链接仅放行 http/https，文案截断 60 字。
    """
    p = raw if isinstance(raw, dict) else {}

    def _s(v):
        return str(v if v is not None else "").strip()

    raw_enabled = p.get("enabled", False)
    if isinstance(raw_enabled, str):
        enabled = raw_enabled.strip().lower() in ("true", "1", "on", "yes")
    else:
        enabled = bool(raw_enabled)
    mode = _s(p.get("mode")).lower()
    if mode not in ("one", "two"):
        mode = "one"
    raw_slots = p.get("slots")
    if not isinstance(raw_slots, list):
        # 兼容旧版单槽 text/url
        raw_slots = [{"text": p.get("text"), "url": p.get("url")}]
    slots = []
    for item in raw_slots[:2]:
        if not isinstance(item, dict):
            continue
        text = _s(item.get("text"))[:60]
        url = _s(item.get("url"))
        if not re.match(r"^https?://", url):
            url = ""
        # H5/JS 版广告位：装载器用 WebView2 直接加载，双槽可各挂一家的 web tag
        web = _s(item.get("webUrl"))
        if not re.match(r"^https?://", web):
            web = ""
        # 图片：兼容 image/img/imageUrl/imgUrl 四种写法；放行 http/https 绝对地址，
        # 以及后台「上传图片」返回的站内相对路径 /files/images/<文件名>（20261216 第八轮：原实现只认
        # http(s)，把 /files/images/xxx.png 归一成空串 → 后台上传图片后装载器端永远拿不到新图）。
        image = ""
        for alias in ("image", "img", "imageUrl", "imgUrl"):
            image = _s(item.get(alias))
            if image:
                break
        if image and not (re.match(r"^https?://", image) or re.match(r"^/files/images/[A-Za-z0-9._-]+$", image)):
            image = ""
        if not text and not url and not web and not image:
            continue
        slots.append({"text": text, "url": url, "webUrl": web[:500], "image": image[:500]})
    sdk_raw = p.get("sdk") if isinstance(p.get("sdk"), dict) else {}
    sdk = _sdk_block(sdk_raw)
    # 位 ID 按槽位拆：单槽只用 A；双槽 A/B 各自独立（A 兼容旧 adUnitId 字段）
    sdk["adUnitIdA"] = _as_text(sdk_raw.get("adUnitIdA") or sdk_raw.get("adUnitId"), 120)
    sdk["adUnitIdB"] = _as_text(sdk_raw.get("adUnitIdB"), 120)
    sdk["adUnitId"] = sdk["adUnitIdA"]

    # 槽位二可以挂另一家 SDK：sdkB 只要填了供应商 / 应用 ID / 初始化类 / 位 ID 任一即视为独立
    sdk_b_raw = p.get("sdkB") if isinstance(p.get("sdkB"), dict) else {}
    sdk_b = None
    if any(_s(sdk_b_raw.get(k)) for k in ("sdk", "appId", "initClass", "sdkUrl", "adUnitId")):
        sdk_b = _sdk_block(sdk_b_raw)
        if "enabled" not in sdk_b_raw:
            sdk_b["enabled"] = True
        sdk_b["adUnitId"] = _as_text(sdk_b_raw.get("adUnitId") or sdk_b_raw.get("adUnitIdB"), 120)

    def _slot_sdk(i):
        """槽位 i（0=槽位一）实际生效的 SDK：槽位二有独立 SDK 就用它，否则沿用槽位一那一家。"""
        if i == 1 and sdk_b:
            own = dict(sdk_b)
            own["source"] = "own"
            return own
        one = dict(sdk)
        one["source"] = "inherit"
        if i == 0:
            one["adUnitId"] = sdk["adUnitIdA"]
        else:
            one["adUnitId"] = sdk["adUnitIdB"] or sdk["adUnitIdA"]
        return one

    for i, s in enumerate(slots):
        s["index"] = i + 1
        s["sdk"] = _slot_sdk(i)
        s["unitId"] = s["sdk"]["adUnitId"]

    units = [s["sdk"]["adUnitId"] for s in slots]
    if not units:
        sdk["activeUnit"] = ""
    elif len(units) == 1:
        sdk["activeUnit"] = units[0]
    else:
        sdk["activeUnit"] = units
    sdk["slotTwoOwnSdk"] = bool(sdk_b)
    return {"enabled": enabled, "mode": mode, "slots": slots, "sdk": sdk, "sdkB": sdk_b}


def normalize_screenrec_ads(raw):
    """录屏工作台底部赞助条白名单归一。

    单槽纯文本（标签 + 文案 + http/https 跳转），只下发给录屏工作台；
    不接收 HTML、脚本或任意 SDK 配置。后台关闭或字段不完整时客户端自行隐藏。
    """
    p = raw if isinstance(raw, dict) else {}

    def _s(v):
        return str(v if v is not None else "").strip()

    raw_enabled = p.get("enabled", False)
    if isinstance(raw_enabled, str):
        enabled = raw_enabled.strip().lower() in ("true", "1", "on", "yes")
    else:
        enabled = bool(raw_enabled)
    label = _s(p.get("label"))[:8] or "赞助"
    text = _s(p.get("text"))[:80]
    url = _s(p.get("url"))
    if not re.match(r"^https?://", url):
        url = ""
    try:
        version = int(p.get("version") or 0)
    except Exception:
        version = 0
    return {
        "enabled": enabled,
        "label": label,
        "text": text,
        "url": url[:500],
        "version": version,
        "updatedAt": _s(p.get("updatedAt"))[:64],
    }



IMAGE_AD_SLOT_KEYS = ("ad3d", "loader", "screenrec", "voice")
IMAGE_AD_MAX_SLIDES = 10
IMAGE_AD_IMAGE_RE = re.compile(r"^(?:https?://|/files/images/ads/[A-Za-z0-9._-]+$|/(?:files/images|diyai-assets)/[A-Za-z0-9._-]+$)")


def _norm_image_ad_slot(raw):
    """图片轮播广告位的白名单归一：最多 10 张图，每张图必须有 http(s) 点击链接。"""
    p = raw if isinstance(raw, dict) else {}

    def _s(v):
        return str(v if v is not None else "").strip()

    raw_enabled = p.get("enabled", False)
    if isinstance(raw_enabled, str):
        enabled = raw_enabled.strip().lower() in ("true", "1", "on", "yes")
    else:
        enabled = bool(raw_enabled)
    try:
        interval = int(p.get("intervalSeconds") or 8)
    except Exception:
        interval = 8
    interval = max(3, min(60, interval))
    button = _s(p.get("buttonText"))[:12] or "查看详情"
    raw_slides = p.get("slides")
    if not isinstance(raw_slides, list):
        raw_slides = []
    mode = _s(p.get("mode")).lower()
    if mode not in ("single", "double"):
        mode = "single"
    slides = []
    for item in raw_slides[:IMAGE_AD_MAX_SLIDES]:
        if not isinstance(item, dict):
            continue
        image = _s(item.get("image") or item.get("img") or item.get("imageUrl") or item.get("imgUrl"))
        if not image or not IMAGE_AD_IMAGE_RE.match(image):
            continue
        url = _s(item.get("url") or item.get("clickUrl"))
        if not re.match(r"^https?://", url, re.I):
            continue
        try:
            width = max(0, min(100000, int(item.get("width") or 0)))
        except Exception:
            width = 0
        try:
            height = max(0, min(100000, int(item.get("height") or 0)))
        except Exception:
            height = 0
        aspect = _s(item.get("aspectRatio"))
        if not re.match(r"^[0-9]{1,5}:[0-9]{1,5}$", aspect):
            aspect = ""
        if width and height and not aspect:
            a, b = width, height
            while b:
                a, b = b, a % b
            aspect = "%d:%d" % (width // a, height // a)
        slides.append({"image": image[:500], "url": url[:500], "title": _s(item.get("title"))[:60],
                       "width": width, "height": height, "aspectRatio": aspect[:20]})
    try:
        version = int(p.get("version") or 1)
    except Exception:
        version = 1
    return {
        "enabled": enabled,
        "mode": mode,
        "intervalSeconds": interval,
        "intervalMs": interval * 1000,
        "buttonText": button,
        "slides": slides,
        "version": max(1, version),
        "updatedAt": _s(p.get("updatedAt"))[:64],
    }


def normalize_image_ads(raw):
    p = raw if isinstance(raw, dict) else {}
    slots_raw = p.get("slots") if isinstance(p.get("slots"), dict) else {}
    return {"slots": {k: _norm_image_ad_slot(slots_raw.get(k)) for k in IMAGE_AD_SLOT_KEYS}}


def normalize_ad_master(raw):
    p = raw if isinstance(raw, dict) else {}
    v = p.get("enabled", True)
    if isinstance(v, str):
        enabled = v.strip().lower() in ("true", "1", "on", "yes")
    else:
        enabled = bool(v)
    return {"enabled": enabled}


def ads_master_enabled(cfg):
    return bool(normalize_ad_master(cfg.get("adMaster") if isinstance(cfg, dict) else None).get("enabled", True))


def image_ad_public(cfg, key):
    ads = normalize_image_ads(cfg.get("imageAds") if isinstance(cfg, dict) else None)
    slot = ads["slots"].get(key) or _norm_image_ad_slot(None)
    if not ads_master_enabled(cfg):
        slot["enabled"] = False
    return slot


def merge_image_ads(old_raw, incoming_raw):
    """保存时逐槽位归一；内容变化才递增 version 并写 updatedAt。"""
    old = normalize_image_ads(old_raw)
    new = normalize_image_ads(incoming_raw)
    tz8 = datetime.timezone(datetime.timedelta(hours=8))
    for key in IMAGE_AD_SLOT_KEYS:
        o = old["slots"][key]
        n = new["slots"][key]
        content = lambda d: {k: v for k, v in d.items() if k not in ("version", "updatedAt")}
        if content(o) != content(n):
            n["version"] = max(1, int(o.get("version") or 1)) + 1
            n["updatedAt"] = datetime.datetime.now(tz8).isoformat(timespec="seconds")
        else:
            n["version"] = o.get("version") or 1
            n["updatedAt"] = o.get("updatedAt") or ""
    return new



def normalize_sync_splash_ad(raw):
    """DIY-GO 同步端独立开屏广告白名单归一（独立于模型装载器 imageBanner）。
    单图直链开屏：enabled/mode(image)/image/url/title/buttonText/durationSeconds/
    closeButton(恒为 true)/version/updatedAt。图片与跳转链接只放行站内广告图或 http(s)。
    """
    p = raw if isinstance(raw, dict) else {}

    def _s(v):
        return str(v if v is not None else "").strip()

    raw_enabled = p.get("enabled", False)
    if isinstance(raw_enabled, str):
        enabled = raw_enabled.strip().lower() in ("true", "1", "on", "yes")
    else:
        enabled = bool(raw_enabled)
    image = _s(p.get("image") or p.get("img") or p.get("imageUrl") or p.get("imgUrl"))
    if image and not IMAGE_AD_IMAGE_RE.match(image):
        image = ""
    url = _s(p.get("url") or p.get("clickUrl"))
    if url and not re.match(r"^https?://", url, re.I):
        url = ""
    try:
        duration = int(float(p.get("durationSeconds") or 5))
    except Exception:
        duration = 5
    duration = max(1, min(15, duration))
    try:
        version = int(p.get("version") or 1)
    except Exception:
        version = 1
    return {
        "enabled": enabled,
        "mode": "image",
        "image": image[:500],
        "url": url[:500],
        "title": _s(p.get("title"))[:60],
        "buttonText": _s(p.get("buttonText"))[:12] or "查看详情",
        "durationSeconds": duration,
        "closeButton": True,
        "version": max(1, version),
        "updatedAt": _s(p.get("updatedAt"))[:64],
    }


def merge_sync_splash_ad(old_raw, incoming_raw):
    """保存同步端开屏配置：内容变化才递增 version 并写 updatedAt。"""
    old = normalize_sync_splash_ad(old_raw)
    new = normalize_sync_splash_ad(incoming_raw)
    content = lambda d: {k: v for k, v in d.items() if k not in ("version", "updatedAt")}
    if content(old) != content(new):
        new["version"] = max(1, int(old.get("version") or 1)) + 1
        tz8 = datetime.timezone(datetime.timedelta(hours=8))
        new["updatedAt"] = datetime.datetime.now(tz8).isoformat(timespec="seconds")
    else:
        new["version"] = old.get("version") or 1
        new["updatedAt"] = old.get("updatedAt") or ""
    return new


def normalize_link_endpoints(raw):
    """信令接入点清单白名单归一。
    输出 {enabled: bool, endpoints: [{id,name,url}]}；url 仅放行 wss/ws(容忍 http/https 自动换算)，
    补齐 /link 后缀，去重保序，最多 8 条。顺序即四端探测顺序。
    """
    p = raw if isinstance(raw, dict) else {}

    def _s(v):
        return str(v if v is not None else "").strip()

    raw_enabled = p.get("enabled", True)
    if isinstance(raw_enabled, str):
        enabled = raw_enabled.strip().lower() in ("true", "1", "on", "yes")
    else:
        enabled = bool(raw_enabled)

    raw_list = p.get("endpoints")
    if not isinstance(raw_list, list):
        raw_list = []
    endpoints = []
    seen = set()
    for item in raw_list[:8]:
        if isinstance(item, str):
            item = {"url": item}
        if not isinstance(item, dict):
            continue
        url = _s(item.get("url"))
        if not url:
            continue
        m = re.match(r"^(wss?|https?):\/\/([^\/?#]+)(\/[^?#]*)?$", url, re.I)
        if not m:
            continue
        scheme_raw = m.group(1).lower()
        scheme = "wss" if scheme_raw in ("wss", "https") else "ws"
        host = m.group(2).lower()
        path = m.group(3) or "/link"
        if not re.search(r"/link/?$", path, re.I):
            path = "/link"
        norm = "%s://%s%s" % (scheme, host, path)
        if norm in seen:
            continue
        seen.add(norm)
        endpoints.append({
            "id": _s(item.get("id"))[:16],
            "name": _s(item.get("name"))[:30],
            "url": norm,
        })
    return {"enabled": enabled, "endpoints": endpoints}


MOBILE_AD_SDKS = ("dsh", "admob", "pangle", "custom")


def _as_bool(v, default=False):
    if isinstance(v, str):
        return v.strip().lower() in ("true", "1", "on", "yes")
    if v is None:
        return default
    return bool(v)


def _as_int(v, lo, hi, default):
    try:
        n = int(float(v))
    except Exception:
        n = default
    return max(lo, min(hi, n))


def _as_text(v, limit):
    return str(v if v is not None else "").strip()[:limit]


def _safe_http_url(v):
    """252 收紧（U-P3-05）：跳转链接只放行 https://；明文 http 仅放行本机开发调试地址
    （http://localhost / http://127.0.0.1，供本地联调），其余 http 一律置空拒绝。"""
    s = _as_text(v, 400)
    if not s:
        return ""
    if re.match(r"^https://", s, re.I):
        return s
    if re.match(r"^http://(localhost|127\.0\.0\.1)([:/]|$)", s, re.I):
        return s
    return ""


def _as_link(v):
    return _safe_http_url(v)


def _sdk_block(src, default_enabled=False):
    """一段广告能力（激励视频 / 广告流）的 SDK 配置；两段各自独立，可分别换供应商。"""
    s = src if isinstance(src, dict) else {}
    sdk = _as_text(s.get("sdk"), 16).lower()
    if sdk not in MOBILE_AD_SDKS:
        sdk = "dsh"
    return {
        "enabled": _as_bool(s.get("enabled"), default_enabled),
        "sdk": sdk,
        "sdkVersion": _as_text(s.get("sdkVersion"), 16) or "1.0.0",
        "appId": _as_text(s.get("appId"), 80),
        "initClass": _as_text(s.get("initClass"), 120),
        "sdkUrl": _as_link(s.get("sdkUrl")),
        "adUnitId": _as_text(s.get("adUnitId") or s.get("unitId"), 120),
        "testMode": _as_bool(s.get("testMode"), False),
    }


_MOBILE_APPID_RE = re.compile(r"^[0-9]{3,12}$")
_MOBILE_UNIT_RE = re.compile(r"^[0-9]{8,24}$")


def _mobile_app_id(v):
    s = str(v if v is not None else "").strip()
    return s if _MOBILE_APPID_RE.fullmatch(s) else ""


def _mobile_unit_id(v):
    s = str(v if v is not None else "").strip()
    return s if _MOBILE_UNIT_RE.fullmatch(s) else ""


def _dig_get(d, path):
    cur = d
    for k in str(path).split("."):
        if not isinstance(cur, dict):
            return None
        cur = cur.get(k)
    return cur


# ---------- 手机端广告：SDK / 直客自己填充 两种填充方式 ----------
MOBILE_ADS_FILL_MODES = ("sdk", "self")


def _mobile_direct_image(v):
    """直客素材图：只接受 https:// 绝对地址、本机开发调试 http 地址，或后台上传接口返回的 /files/images/…。

    252 收紧（U-P3-05）：非本机的明文 http 素材图一律置空拒绝（明文传输下图/链可被替换抓包）。
    """
    s = _as_text(v, 500)
    if not s:
        return ""
    if _safe_http_url(s):
        return s
    if re.match(r"^/files/images/[A-Za-z0-9._-]+$", s):
        return s
    return ""


def _mobile_direct_slot(raw):
    s = raw if isinstance(raw, dict) else {}
    return {
        "image": _mobile_direct_image(s.get("image")),
        "title": _as_text(s.get("title"), 40),
        "subtitle": _as_text(s.get("subtitle"), 80),
        "buttonText": _as_text(s.get("buttonText"), 12),
        "url": _as_link(s.get("url")),
    }


def normalize_mobile_direct(raw):
    p = raw if isinstance(raw, dict) else {}
    return {
        "banner": _mobile_direct_slot(p.get("banner")),
        "reward": _mobile_direct_slot(p.get("reward")),
    }


def _mobile_fill_mode(v, default="sdk"):
    s = str(v if v is not None else "").strip().lower()
    return s if s in MOBILE_ADS_FILL_MODES else default


# 对端回传（postback）签名密钥：32~128 位 hex；非法值按空处理，不在归一化阶段自动重生成
# （自动生成只发生在后台合并落盘时，避免每次读取配置都换密钥）。
_POSTBACK_SECRET_RE = re.compile(r"^[0-9a-fA-F]{32,128}$")


def _postback_secret(v):
    s = _as_text(v, 128)
    return s if _POSTBACK_SECRET_RE.fullmatch(s) else ""


def normalize_mobile_ads(raw, for_public=False):
    """手机端广告策略归一（新 schema，APK 唯一真源）。

    分组：顶层 appId + fillMode（sdk 灰鲸聚合 / self 自己填充·直客）/ reward（激励插屏）/
    feed（banner 位）/ signin（签到）/ directFill（直客素材：banner 与 reward 两组）/
    postback（对端回传签名开关与密钥）。
    旧扁平键仅作为只读镜像由服务端摊平生成；sdk / initClass / testMode / slots 等
    已不下发。旧结构（feedAdUnitId / bannerId / rewardId…）在读取时兜底迁移。

    for_public=True（公开出口 /api/config、/api/mobile-ads）时剥离 postback.secret，
    密钥绝不下发到公开接口；后台读盘路径保持完整（含 secret）。
    """
    p = raw if isinstance(raw, dict) else {}
    rw = p.get("reward") if isinstance(p.get("reward"), dict) else {}
    fd = p.get("feed") if isinstance(p.get("feed"), dict) else {}
    sg = p.get("signin") if isinstance(p.get("signin"), dict) else {}
    pb = p.get("postback") if isinstance(p.get("postback"), dict) else {}

    # —— 对端回传签名：requireSig 默认 True；secret 非法按空串处理（不在此自动重生成）——
    pb_require_sig = _as_bool(pb.get("requireSig"), True)
    pb_secret = _postback_secret(pb.get("secret"))

    # —— 读取迁移（旧结构兜底）——
    app_id = p.get("appId") or rw.get("appId") or fd.get("appId") or ""
    reward_id = rw.get("adUnitId") or p.get("rewardId") or ""
    backup_id = rw.get("backupAdUnitId") or p.get("rewardBackupId") or ""
    feed_id = fd.get("adUnitId") or p.get("feedAdUnitId") or p.get("bannerId") or ""

    def _pick(nested, flat, default):
        return nested if nested is not None else (flat if flat is not None else default)

    reward = {
        "enabled": _as_bool(rw.get("enabled"), True),
        "adUnitId": _mobile_unit_id(reward_id),
        "backupAdUnitId": _mobile_unit_id(backup_id),
        "watchSeconds": _as_int(_pick(rw.get("watchSeconds"), p.get("watchSeconds"), 8), 3, 60, 8),
        "grantMinutes": _as_int(_pick(rw.get("grantMinutes"), p.get("grantMinutes"), 60), 0, 1440, 60),
        # v16：点击冷却（秒）。成功播放一次后 60 秒内禁止再点；未成功 5 秒后可再点。
        "successCooldownSeconds": _as_int(_pick(rw.get("successCooldownSeconds"), p.get("successCooldownSeconds"), 60), 0, 3600, 60),
        "failCooldownSeconds": _as_int(_pick(rw.get("failCooldownSeconds"), p.get("failCooldownSeconds"), 5), 0, 600, 5),
        # v261：广告播放失败 → 5 秒冷却；连续失败 failGrantAfter 次且剩余 < failGrantBelowMinutes 分钟 → 赠 failGrantMinutes 分钟
        "failGrantAfter": _as_int(_pick(rw.get("failGrantAfter"), p.get("failGrantAfter"), 2), 0, 10, 2),
        "failGrantBelowMinutes": _as_int(_pick(rw.get("failGrantBelowMinutes"), p.get("failGrantBelowMinutes"), 10), 0, 1440, 10),
        "failGrantMinutes": _as_int(_pick(rw.get("failGrantMinutes"), p.get("failGrantMinutes"), 60), 0, 1440, 60),
    }
    feed = {
        "enabled": _as_bool(fd.get("enabled"), True),
        "adUnitId": _mobile_unit_id(feed_id),
        "refreshSeconds": _as_int(_pick(fd.get("refreshSeconds"), p.get("refreshSeconds"), 60), 15, 300, 60),
    }
    signin = {
        "enabled": _as_bool(sg.get("enabled"), True),
        "rewardMinutes": _as_int(_pick(sg.get("rewardMinutes"), p.get("signinRewardMinutes"), 30), 0, 1440, 30),
    }

    try:
        version = int(p.get("version") or 1)
    except Exception:
        version = 1

    out = {
        "enabled": _as_bool(p.get("enabled"), True),
        "appId": _mobile_app_id(app_id),
        "fillMode": _mobile_fill_mode(p.get("fillMode")),
        "reward": reward,
        "feed": feed,
        "signin": signin,
        "directFill": normalize_mobile_direct(p.get("directFill")),
        "postback": {"requireSig": pb_require_sig} if for_public else {"requireSig": pb_require_sig, "secret": pb_secret},
        "version": max(1, version),
        "updatedAt": _as_text(p.get("updatedAt"), 40),
        # 合规文案字段保持原样，前端在用，不参与去杂
        "disclosure": p.get("disclosure") if isinstance(p.get("disclosure"), list) else [],
        "consentVersion": _as_int(p.get("consentVersion"), 0, 999, 0),
        "disclosureEffective": _as_text(p.get("disclosureEffective"), 40),
    }
    # —— 旧客户端扁平镜像（服务端生成，不接受后台单独编辑）——
    out["allowReward"] = reward["enabled"]
    out["rewardId"] = reward["adUnitId"]
    out["rewardBackupId"] = reward["backupAdUnitId"]
    out["watchSeconds"] = reward["watchSeconds"]
    out["grantMinutes"] = reward["grantMinutes"]
    out["browserBanner"] = feed["enabled"]
    out["bannerId"] = feed["adUnitId"]
    out["feedAdUnitId"] = feed["adUnitId"]
    out["refreshSeconds"] = feed["refreshSeconds"]
    out["signinEnabled"] = signin["enabled"]
    out["signinRewardMinutes"] = signin["rewardMinutes"]
    return out


def merge_mobile_ads(old, incoming):
    """后台提交 mobileAds 时与线上旧值合并。

    四个 id 字段（appId / reward.adUnitId / reward.backupAdUnitId / feed.adUnitId）：
      - 入参为空 / 缺失 → 沿用 old 的线上值（绝不把好 id 清空）；
      - 入参非空但不符合正则 → 返回 err（调用方据此回 400，不落盘）；
      - 合法 → 覆盖。
    其余字段按入参覆盖。返回 (merged, err)，err 为空字符串表示通过。
    """
    old = old if isinstance(old, dict) else {}
    incoming = incoming if isinstance(incoming, dict) else {}

    def _b(in_key, old_key, default):
        iv = _dig_get(incoming, in_key)
        if iv is not None:
            return _as_bool(iv, default)
        ov = _dig_get(old, old_key)
        return _as_bool(ov, default) if ov is not None else default

    def _i(in_key, old_key, lo, hi, default):
        iv = _dig_get(incoming, in_key)
        if iv is None:
            iv = _dig_get(old, old_key)
        return _as_int(iv, lo, hi, default)

    merged = {
        "enabled": _as_bool(incoming.get("enabled", old.get("enabled", True)), True),
        "appId": _dig_get(old, "appId") or "",
        # 填充方式：sdk = 灰鲸聚合；self = 自己填充（直客）。旧后台不带该字段时沿用线上值。
        "fillMode": _mobile_fill_mode(incoming.get("fillMode"), _mobile_fill_mode(old.get("fillMode"))),
        "reward": {
            "enabled": _b("reward.enabled", "reward.enabled", True),
            "adUnitId": _dig_get(old, "reward.adUnitId") or "",
            "backupAdUnitId": _dig_get(old, "reward.backupAdUnitId") or "",
            "watchSeconds": _i("reward.watchSeconds", "reward.watchSeconds", 3, 60, 8),
            "grantMinutes": _i("reward.grantMinutes", "reward.grantMinutes", 0, 1440, 60),
            "successCooldownSeconds": _i("reward.successCooldownSeconds", "reward.successCooldownSeconds", 0, 3600, 60),
            "failCooldownSeconds": _i("reward.failCooldownSeconds", "reward.failCooldownSeconds", 0, 600, 5),
            "failGrantAfter": _i("reward.failGrantAfter", "reward.failGrantAfter", 0, 10, 2),
            "failGrantBelowMinutes": _i("reward.failGrantBelowMinutes", "reward.failGrantBelowMinutes", 0, 1440, 10),
            "failGrantMinutes": _i("reward.failGrantMinutes", "reward.failGrantMinutes", 0, 1440, 60),
        },
        "feed": {
            "enabled": _b("feed.enabled", "feed.enabled", True),
            "adUnitId": _dig_get(old, "feed.adUnitId") or "",
            "refreshSeconds": _i("feed.refreshSeconds", "feed.refreshSeconds", 15, 300, 60),
        },
        "signin": {
            "enabled": _b("signin.enabled", "signin.enabled", True),
            "rewardMinutes": _i("signin.rewardMinutes", "signin.rewardMinutes", 0, 1440, 30),
        },
    }
    # 直客素材：新后台每次都带 directFill（允许清空）；旧后台不带该键时沿用线上值，避免误清。
    if isinstance(incoming.get("directFill"), dict):
        merged["directFill"] = normalize_mobile_direct(incoming.get("directFill"))
    else:
        merged["directFill"] = normalize_mobile_direct(old.get("directFill"))

    # —— 对端回传签名（postback）合并 ——
    # requireSig：入参给了按入参布尔；缺失沿用旧值，缺省 True。
    # secret：入参非空且合法 → 用入参；入参非空但非法 → 400 不落盘；入参空/缺失且旧值非空 →
    # 沿用旧值（避免误清）；双方都空 → 自动生成 48 位 hex（secrets.token_hex(24)）。
    old_pb = old.get("postback") if isinstance(old.get("postback"), dict) else {}
    in_pb = incoming.get("postback") if isinstance(incoming.get("postback"), dict) else {}
    if "requireSig" in in_pb:
        pb_require_sig = _as_bool(in_pb.get("requireSig"), True)
    elif "requireSig" in old_pb:
        pb_require_sig = _as_bool(old_pb.get("requireSig"), True)
    else:
        pb_require_sig = True
    raw_in_secret = in_pb.get("secret")
    in_secret = str(raw_in_secret).strip() if raw_in_secret is not None else ""
    old_secret = str(old_pb.get("secret") or "").strip()
    if in_secret:
        if not _POSTBACK_SECRET_RE.fullmatch(in_secret):
            return None, "回传签名密钥必须是 32-128 位 hex 字符串"
        merged_secret = in_secret
    elif old_secret:
        merged_secret = old_secret
    else:
        merged_secret = secrets.token_hex(24)  # 48 位 hex
    merged["postback"] = {"requireSig": pb_require_sig, "secret": merged_secret}

    id_rules = (
        ("应用 ID", "appId", None, _MOBILE_APPID_RE, "3-12"),
        ("全屏插屏首选位 ID", "reward", "adUnitId", _MOBILE_UNIT_RE, "8-24"),
        ("插屏备用位 ID", "reward", "backupAdUnitId", _MOBILE_UNIT_RE, "8-24"),
        ("banner 位 ID", "feed", "adUnitId", _MOBILE_UNIT_RE, "8-24"),
    )
    for label, grp, key, rx, rng in id_rules:
        if grp == "appId":
            raw_in = incoming.get("appId")
        else:
            g = incoming.get(grp) if isinstance(incoming.get(grp), dict) else {}
            raw_in = g.get(key)
        s = str(raw_in).strip() if raw_in is not None else ""
        if not s:
            continue  # 空 / 缺失：沿用旧值
        if not rx.fullmatch(s):
            return None, "%s 必须是纯数字 %s 位" % (label, rng)
        if grp == "appId":
            merged["appId"] = s
        else:
            merged[grp][key] = s
    return merged, ""


# ---------- DIY余额 / DIY收益 / DIY副业：SDK 开屏广告控制、作者信息与合规信息 ----------
MOLI_APP_KEYS = ("balance", "earn", "diyfuye")
MOLI_APP_NAMES = {"balance": "DIY余额", "earn": "DIY收益", "diyfuye": "DIY副业"}
# 手机端版本/更新槽位：主包走顶层 mobileApp；以下副 App 走 mobileApps 多应用列表，字段与主包对齐。
MOBILE_APP_KEYS = ("earn", "balance", "fuye", "eryuan")
MOBILE_APP_NAMES = {"earn": "DIY收益", "balance": "DIY余额", "fuye": "DIY副业", "eryuan": "二元铺子"}
MOLI_SDK_PROVIDERS = ("guijing",)  # 20261225: 三款 MOLI 客户端目前只实现灰鲸；其他供应商选择后会静默无开屏
# 开屏广告来源（余额 / 收益）：sdk=灰鲸 SDK（开屏主位 → 全屏辅位），direct=直链（点击跳转外部浏览器），off=关（不展示开屏）。
# 三者互不兜底；旧配置里的 builtin 一律归一为 off。
MOLI_SPLASH_MODES = ("sdk", "direct", "off")
MOLI_AUTHOR_URL_RE = re.compile(r"^(https?://|mailto:|mqqwpa://|tencent://|tel:|sms:)", re.I)
# DIY副业：站点后台保存后，把作者 / 合规 / 两页 / 开屏 SDK 同步到 App 读取的 config.json
DIYFUYE_CONFIG = os.path.join("/var/www/wasabi/diyfuye", "config.json")
MOLI_LEGAL_DEFAULT_DEVELOPER = "杰墨工作室"


def _moli_default_author_links():
    return [
        {"label": "QQ", "value": "1057787214", "url": "mqqwpa://im/chat?chat_type=wpa&uin=1057787214"},
        {"label": "邮箱", "value": "1057787214@qq.com", "url": "mailto:1057787214@qq.com"},
        {"label": "哔哩哔哩", "value": "454168353", "url": "https://space.bilibili.com/454168353"},
        {"label": "赞助联系", "value": "1057787214@qq.com（邮件联系，标题写「赞助」即可）",
         "url": "mailto:1057787214@qq.com?subject=%E8%B5%9E%E5%8A%A9"},
    ]


def _moli_author_url(v):
    s = _as_text(v, 500)
    if not s or any(ord(ch) < 32 for ch in s):
        return ""
    return s if MOLI_AUTHOR_URL_RE.match(s) else ""


def _moli_author_link(raw):
    if not isinstance(raw, dict):
        return None
    label = _as_text(raw.get("label"), 24)
    value = _as_text(raw.get("value"), 120)
    url = _moli_author_url(raw.get("url"))
    if not label or (not value and not url):
        return None
    return {"label": label, "value": value, "url": url}


def normalize_moli_app(raw, app_key):
    p = raw if isinstance(raw, dict) else {}
    sp = p.get("splash") if isinstance(p.get("splash"), dict) else {}
    sdk = sp.get("sdk") if isinstance(sp.get("sdk"), dict) else {}
    direct = sp.get("direct") if isinstance(sp.get("direct"), dict) else {}
    provider = _as_text(sdk.get("provider"), 16).lower()
    if provider not in MOLI_SDK_PROVIDERS:
        provider = "guijing"
    sdk_enabled_raw = _as_bool(sdk.get("enabled"), False)
    mode_raw = _as_text(sp.get("mode"), 16).lower()
    if app_key == "diyfuye":
        # DIY副业：三态互斥 —— sdk（开屏位→全屏插屏位两级）/ direct（自己的开屏图+点击链接）/ off（不开屏）。
        if mode_raw in ("sdk", "direct", "off"):
            splash_mode = mode_raw
        elif mode_raw in ("none", "close", "closed", "builtin"):
            splash_mode = "off"
        elif _as_bool(sp.get("enabled"), True) is False:
            splash_mode = "off"
        elif sdk_enabled_raw:
            splash_mode = "sdk"
        else:
            splash_mode = "direct"
    elif mode_raw in MOLI_SPLASH_MODES:
        splash_mode = mode_raw
    elif mode_raw == "builtin":
        splash_mode = "off"
    else:
        # 余额 / 收益旧配置没有 mode：sdk.enabled=true 视为 sdk，否则视为关（不再提供内置自营兜底）。
        splash_mode = "sdk" if sdk_enabled_raw else "off"
    # 全屏辅位 ID 同时兼容旧字段 fullPosId 与 DIY副业字段 fullscreenPosId。
    full_pos_id = _as_text(sdk.get("fullPosId") or sdk.get("fullscreenPosId"), 120)
    au = p.get("author") if isinstance(p.get("author"), dict) else {}
    if isinstance(au.get("links"), list):
        links = []
        for item in au.get("links")[:12]:
            link = _moli_author_link(item)
            if link:
                links.append(link)
    else:
        links = _moli_default_author_links()
    try:
        version = max(1, int(p.get("version") or 1))
    except Exception:
        version = 1
    lg = p.get("legal") if isinstance(p.get("legal"), dict) else {}
    raw_pages = p.get("pages") if isinstance(p.get("pages"), list) else []
    pages = []
    for i, item in enumerate(raw_pages[:2]):
        it = item if isinstance(item, dict) else {}
        pages.append({
            "title": _as_text(it.get("title"), 12) or ("行情" if i == 0 else "副业"),
            "url": _moli_author_url(it.get("url")),
        })
    while len(pages) < 2:
        pages.append({"title": "行情" if len(pages) == 0 else "副业", "url": ""})
    return {
        "appId": app_key,
        "name": MOLI_APP_NAMES.get(app_key, app_key),
        "version": version,
        "updatedAt": _as_text(p.get("updatedAt"), 40),
        "splash": {
            "enabled": splash_mode != "off",
            "mode": splash_mode,
            "sdk": {
                "enabled": splash_mode == "sdk",
                "provider": provider,
                "appId": _as_text(sdk.get("appId"), 120),
                "posId": _as_text(sdk.get("posId"), 120),
                "fullPosId": full_pos_id,
                "fullscreenPosId": full_pos_id,
                "testMode": _as_bool(sdk.get("testMode"), False),
            },
            # 直链开屏地址：只放行 https://（本机联调允许 localhost / 127.0.0.1 的 http）。
            "direct": {"url": _safe_http_url(direct.get("url"))},
            # 三态互斥，不做任何内置自营 / 直链互相兜底：老客户端读到 false 也会直接跳过兜底。
            "fallbackBuiltin": False,
            "cooldownSeconds": _as_int(sp.get("cooldownSeconds"), 0, 3600, 300),
        },
        "author": {
            "name": _as_text(au.get("name"), 60) or "芥末（个人开发者）",
            "desc": _as_text(au.get("desc"), 200),
            "url": _moli_author_url(au.get("url")),
            "links": links,
        },
        "legal": {
            "developer": _as_text(lg.get("developer"), 60) or MOLI_LEGAL_DEFAULT_DEVELOPER,
            "icp": _as_text(lg.get("icp"), 60),
            "contact": _as_text(lg.get("contact"), 120),
            "privacy": _moli_author_url(lg.get("privacy")),
            "terms": _moli_author_url(lg.get("terms")),
        },
        "pages": pages,
    }


def normalize_moli_apps(raw):
    p = raw if isinstance(raw, dict) else {}
    return {key: normalize_moli_app(p.get(key), key) for key in MOLI_APP_KEYS}


def normalize_mobile_app_entry(raw, key):
    """单条副 App 版本/更新信息归一化；字段与主包 mobileApp 对齐，缺失给安全默认值。"""
    p = raw if isinstance(raw, dict) else {}
    return {
        "enabled": _as_bool(p.get("enabled"), True),
        "appKey": key,
        "name": _as_text(p.get("name"), 60) or MOBILE_APP_NAMES.get(key, key),
        "packageName": _as_text(p.get("packageName"), 120),
        "versionName": _as_text(p.get("versionName"), 24),
        "versionCode": _as_int(p.get("versionCode"), 0, 999999999, 0),
        "downloadUrl": _as_text(p.get("downloadUrl"), 300),
        "sha256": re.sub(r"[^a-fA-F0-9]", "", _as_text(p.get("sha256"), 80))[:64],
        "size": _as_int(p.get("size"), 0, 10737418240, 0),
        "changelog": _as_text(p.get("changelog"), 2000),
        "forceUpdate": _as_bool(p.get("forceUpdate"), False),
        "autoDownload": _as_bool(p.get("autoDownload"), False),
        "minVersionCode": _as_int(p.get("minVersionCode"), 0, 999999999, 0),
        "latestVersionCode": _as_int(p.get("latestVersionCode"), 0, 999999999, 0),
        "refreshHours": _as_int(p.get("refreshHours"), 1, 72, 6),
        "authorName": _as_text(p.get("authorName"), 60) or "芥末",
        "siteUrl": _safe_http_url(p.get("siteUrl")) or "https://jiemoai.work",
        "contactEmail": _as_text(p.get("contactEmail"), 200),
        "contactNote": _as_text(p.get("contactNote"), 300),
        "updatedAt": _as_text(p.get("updatedAt"), 40),
    }


def normalize_mobile_apps(raw):
    p = raw if isinstance(raw, dict) else {}
    return {key: normalize_mobile_app_entry(p.get(key), key) for key in MOBILE_APP_KEYS}


def mobile_app_size_text(size):
    try:
        n = int(size or 0)
    except Exception:
        n = 0
    if n <= 0:
        return ""
    return "%.2f MiB" % (n / 1048576.0)


def mobile_app_profile_from(cfg):
    m = (cfg or {}).get("mobileApp") if isinstance(cfg, dict) else None
    prof = m.get("authorProfile") if isinstance(m, dict) else None
    return prof if isinstance(prof, dict) else None


def align_mobile_app_view(app, profile=None):
    """响应时补齐主包 / 副包对齐字段（sizeText、authorProfile），不回写配置。"""
    if not isinstance(app, dict):
        return app
    out = dict(app)
    if not out.get("sizeText"):
        out["sizeText"] = mobile_app_size_text(out.get("size"))
    if not isinstance(out.get("authorProfile"), dict) and isinstance(profile, dict):
        out["authorProfile"] = profile
    return out


def merge_moli_apps(old, incoming):
    """保存时逐应用归一；内容变化才递增 version 并写 updatedAt，显式空 links 不回填默认。"""
    old_norm = normalize_moli_apps(old)
    in_raw = incoming if isinstance(incoming, dict) else {}
    tz8 = datetime.timezone(datetime.timedelta(hours=8))
    out = {}
    for key in MOLI_APP_KEYS:
        if key in in_raw and isinstance(in_raw.get(key), dict):
            item = normalize_moli_app(in_raw.get(key), key)
        else:
            item = old_norm[key]
        old_item = old_norm[key]
        content = lambda x: {k: v for k, v in x.items() if k not in ("version", "updatedAt")}
        if content(item) != content(old_item):
            item["version"] = max(1, int(old_item.get("version") or 1)) + 1
            item["updatedAt"] = datetime.datetime.now(tz8).isoformat(timespec="seconds")
        else:
            item["version"] = old_item.get("version") or 1
            item["updatedAt"] = old_item.get("updatedAt") or ""
        out[key] = item
    return out


def export_diyfuye_config(site_cfg):
    """把站点后台里的 DIY副业（作者 / 合规 / 两页 / 开屏）同步到 App 读取的 config.json。

    只覆盖上述字段，页面内容、主题、开屏图等仍由 DIY副业 自己的配置维护；
    写失败不影响站点配置保存，只打日志。
    """
    try:
        app = normalize_moli_apps((site_cfg or {}).get("moliApps") if isinstance(site_cfg, dict) else None).get("diyfuye")
        if not app:
            return False
        cur = {}
        if os.path.exists(DIYFUYE_CONFIG):
            try:
                with open(DIYFUYE_CONFIG, "r", encoding="utf-8") as f:
                    cur = json.load(f)
            except Exception:
                cur = {}
        if not isinstance(cur, dict):
            cur = {}
        au = app["author"]
        cur["author"] = {"name": au["name"], "desc": au["desc"], "url": au.get("url") or ""}
        # 相关链接沿用 DIY副业 自己已有的 links（App 设置页「更多」那份），站点后台不另建一份
        cur["legal"] = dict(app["legal"])
        old_tabs = cur.get("tabs") if isinstance(cur.get("tabs"), list) else []
        tabs = []
        for i, pg in enumerate(app["pages"][:2]):
            url = pg.get("url") or ""
            if not url and i < len(old_tabs) and isinstance(old_tabs[i], dict):
                url = _as_text(old_tabs[i].get("url"), 500)
            tabs.append({"title": pg.get("title") or ("行情" if i == 0 else "副业"), "url": url})
        cur["tabs"] = tabs
        sp = cur.get("splash") if isinstance(cur.get("splash"), dict) else {}
        sp["mode"] = app["splash"].get("mode") if app["splash"].get("mode") in ("sdk", "direct", "off") else "direct"
        if not ads_master_enabled(site_cfg):
            sp["mode"] = "off"
        sp["enabled"] = sp["mode"] != "off"
        sp["fallbackBuiltin"] = False
        sdk = sp.get("sdk") if isinstance(sp.get("sdk"), dict) else {}
        # SDK 标识留空 = 沿用线上现值（不把已经在跑的广告位清掉）
        for key in ("provider", "appId", "posId", "fullscreenPosId"):
            v = app["splash"]["sdk"].get(key) or ""
            if v:
                sdk[key] = v
            sdk.setdefault(key, "")
        sdk["enabled"] = sp["mode"] == "sdk"
        sp["sdk"] = sdk
        cur["splash"] = sp
        try:
            cur["configVersion"] = max(1, int(cur.get("configVersion") or 1)) + 1
        except Exception:
            cur["configVersion"] = 2
        tz8 = datetime.timezone(datetime.timedelta(hours=8))
        cur["updatedAt"] = datetime.datetime.now(tz8).isoformat(timespec="seconds")
        tmp = DIYFUYE_CONFIG + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(cur, f, ensure_ascii=False, indent=2)
        try:
            os.chmod(tmp, 0o644)
        except Exception:
            pass
        os.replace(tmp, DIYFUYE_CONFIG)
        return True
    except Exception as exc:
        print("export diyfuye config failed: %s" % exc, flush=True)
        return False


def _read_live_diyfuye_splash():
    """读 App 真正在用的 /diyfuye/config.json 里的 splash（读失败返回空 dict，不抛错）。"""
    try:
        if not os.path.exists(DIYFUYE_CONFIG):
            return {}
        with open(DIYFUYE_CONFIG, "r", encoding="utf-8") as f:
            data = json.load(f)
        sp = data.get("splash") if isinstance(data, dict) else None
        return sp if isinstance(sp, dict) else {}
    except Exception:
        return {}


def seed_diyfuye_splash_from_live(cfg):
    """站点后台打开「DIY副业」时，把线上真实在用的开屏形态 / SDK 字段回填进空白项。

    只改返回给后台的展示副本，不写盘；后台里留空的字段保存时也不会覆盖线上值。
    """
    try:
        apps = cfg.get("moliApps") if isinstance(cfg, dict) else None
        if not isinstance(apps, dict):
            return cfg
        live = _read_live_diyfuye_splash()
        if not live:
            return cfg
        raw = apps.get("diyfuye") if isinstance(apps.get("diyfuye"), dict) else {}
        raw_sp = raw.get("splash") if isinstance(raw.get("splash"), dict) else {}
        raw_sdk = raw_sp.get("sdk") if isinstance(raw_sp.get("sdk"), dict) else {}
        live_sdk = live.get("sdk") if isinstance(live.get("sdk"), dict) else {}
        app = normalize_moli_app(raw, "diyfuye")
        sp = app["splash"]
        sdk = sp["sdk"]
        if "enabled" not in raw_sp and "enabled" in live:
            sp["enabled"] = bool(live.get("enabled"))
        live_mode = _as_text(live.get("mode"), 16).lower()
        if not _as_text(raw_sp.get("mode"), 16) and live_mode in ("sdk", "direct", "off"):
            sp["mode"] = live_mode
        if not _as_text(raw_sdk.get("provider"), 16) and _as_text(live_sdk.get("provider"), 16):
            sdk["provider"] = _as_text(live_sdk.get("provider"), 16).lower()
        for key in ("appId", "posId"):
            if not _as_text(raw_sdk.get(key), 120):
                v = _as_text(live_sdk.get(key), 120)
                if v:
                    sdk[key] = v
        # 全屏辅位：后台已填（不论存在哪个字段）以后台为准；两个都空才从线上回填
        if not _as_text(raw_sdk.get("fullPosId") or raw_sdk.get("fullscreenPosId"), 120):
            v = _as_text(live_sdk.get("fullscreenPosId") or live_sdk.get("fullPosId"), 120)
            if v:
                sdk["fullPosId"] = v
                sdk["fullscreenPosId"] = v
        # 形态与开关保持一致，避免后台显示「形态=SDK / 开关=关闭」这种自相矛盾的组合
        sp["enabled"] = sp.get("mode") != "off"
        sdk["enabled"] = sp.get("mode") == "sdk"
        apps["diyfuye"] = app
        return cfg
    except Exception:
        return cfg


# ---------- 邀请激活码（手机端：每成功邀请 1 台设备激活，邀请人免开屏 +7 天） ----------
# 20261221：在 DIY副业旧邀请池基础上扩展为按应用隔离的邀请池（balance / earn / diyfuye）。
# - 旧版 invite.json 只有根级 codes/devices，读取时自动归入 diyfuye，写回时统一为 apps 结构。
# - 邀请码全局唯一；激活时按 app 查找，填错应用会给出明确提示。
# - 服务端为每台设备在每个应用下维护 adFreeUntil（绝对毫秒），激活成功当场累加 7 天；
#   客户端只需按服务端到期时间判断是否免开屏，清数据重装也不能重复叠加同一批奖励。
INVITE_FILE = os.path.join(DATA, "invite.json")
INVITE_LOCK = threading.Lock()
INVITE_HITS = {}
INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
INVITE_CODE_LEN = 8
INVITE_REWARD_DAYS = 7
INVITE_REWARD_MS = INVITE_REWARD_DAYS * 86400000
INVITE_APP_KEYS = ("diyfuye", "balance", "earn", "diyai", "eryuanpuzi")
INVITE_APP_NAMES = {"diyfuye": "DIY副业", "balance": "DIY余额", "earn": "DIY收益", "diyai": "DIY-AI", "eryuanpuzi": "二元铺子"}
INVITE_APP_ALIASES = {
    "diyfuye": "diyfuye", "fuye": "diyfuye",
    "balance": "balance", "moli-balance": "balance", "moli_balance": "balance",
    "earn": "earn", "moli-earn": "earn", "moli_earn": "earn",
    "diyai": "diyai",
    "eryuanpuzi": "eryuanpuzi", "erpuzi": "eryuanpuzi", "puzi": "eryuanpuzi",
}


def _invite_app_key(app, default=""):
    """空值走调用方指定默认（公开接口默认 diyfuye 兼容旧客户端）；未知显式值返回空串。"""
    raw = _as_text(app, 32).lower()
    if not raw:
        return default
    return INVITE_APP_ALIASES.get(raw, "")


def _invite_key(device):
    """设备号只以 SHA-256 前 24 位落盘，和签到模块同一口径，不保存明文设备号。"""
    dev = _as_text(device, 64)
    if len(dev) < 6:
        return ""
    return hashlib.sha256(dev.encode("utf-8")).hexdigest()[:24]


def _invite_norm_code(code):
    raw = _as_text(code, 32)
    s = re.sub(r"[^A-Za-z0-9]", "", raw).upper()
    if len(s) != INVITE_CODE_LEN:
        return ""
    for ch in s:
        if ch not in INVITE_ALPHABET:
            return ""
    return s


def _invite_read():
    """读失败一律抛错，绝不返回空结构 —— 否则一次误读就会把全部邀请码写没。"""
    ensure_dir()
    if not os.path.exists(INVITE_FILE):
        data = {}
    else:
        with open(INVITE_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict):
            raise RuntimeError("invite store is not an object")
    apps = data.get("apps") if isinstance(data.get("apps"), dict) else {}
    # 旧版根级数据自动归入 DIY副业（只在内存迁移；下一次写盘落成 v2 结构）。
    legacy_codes = data.get("codes") if isinstance(data.get("codes"), dict) else None
    legacy_devices = data.get("devices") if isinstance(data.get("devices"), dict) else None
    legacy_hws = data.get("hws") if isinstance(data.get("hws"), dict) else None
    for key in INVITE_APP_KEYS:
        sc = apps.get(key) if isinstance(apps.get(key), dict) else {}
        if not isinstance(sc.get("codes"), dict):
            sc["codes"] = {}
        if not isinstance(sc.get("devices"), dict):
            sc["devices"] = {}
        if not isinstance(sc.get("hws"), dict):
            sc["hws"] = {}
        apps[key] = sc
    if legacy_codes is not None or legacy_devices is not None or legacy_hws is not None:
        fuye = apps["diyfuye"]
        if legacy_codes is not None:
            for code, rec in legacy_codes.items():
                fuye["codes"].setdefault(code, rec)
        if legacy_devices is not None:
            for dkey, rec in legacy_devices.items():
                fuye["devices"].setdefault(dkey, rec)
        if legacy_hws is not None:
            for hwk, rec in legacy_hws.items():
                fuye["hws"].setdefault(hwk, rec)
    data["version"] = 2
    data["apps"] = apps
    data.pop("codes", None)
    data.pop("devices", None)
    data.pop("hws", None)
    return data


@contextlib.contextmanager
def _invite_txn():
    """进程内互斥 + flock 跨进程互斥，保证读-改-写不互相覆盖。"""
    with INVITE_LOCK:
        ensure_dir()
        fh = open(INVITE_FILE + ".lock", "a+")
        try:
            fcntl.flock(fh.fileno(), fcntl.LOCK_EX)
            yield
        finally:
            try:
                fcntl.flock(fh.fileno(), fcntl.LOCK_UN)
            finally:
                fh.close()


def _invite_write(data):
    ensure_dir()
    data["version"] = 2
    if not isinstance(data.get("apps"), dict):
        data["apps"] = {}
    data.pop("codes", None)
    data.pop("devices", None)
    _daily_backup(INVITE_FILE)
    tmp = INVITE_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, INVITE_FILE)
    try:
        os.chmod(INVITE_FILE, 0o600)
    except Exception:
        pass


def _invite_new_code(data):
    """邀请码在所有应用间全局唯一，避免用户填错应用却命中另一个池。"""
    taken = set()
    apps = data.get("apps") if isinstance(data.get("apps"), dict) else {}
    for sc in apps.values():
        if isinstance(sc, dict) and isinstance(sc.get("codes"), dict):
            taken.update(k for k in sc["codes"].keys() if isinstance(k, str))
    for _ in range(128):
        c = "".join(secrets.choice(INVITE_ALPHABET) for _ in range(INVITE_CODE_LEN))
        if c not in taken:
            return c
    raise RuntimeError("invite code space exhausted")


def invite_mine(device, free_until=None, applied_ms=None, app=None, hw=None):
    """取得（首次自动生成）本机激活码 + 邀请统计 + 服务端免开屏到期时间。"""
    app_key = _invite_app_key(app, default="diyfuye")
    if not app_key:
        return {"ok": False, "error": "invalid_app", "message": "不支持的客户端应用"}
    dkey = _invite_key(device)
    if not dkey:
        return {"ok": False, "error": "device required"}
    try:
        free_until_ms = max(0, int(free_until or 0))
    except Exception:
        free_until_ms = 0
    try:
        applied = max(0, int(applied_ms or 0))
    except Exception:
        applied = 0
    now = unlock_now_iso()
    now_ms = int(time.time() * 1000)
    with _invite_txn():
        data = _invite_read()
        scope = data["apps"][app_key]
        codes = scope["codes"]
        devices = scope["devices"]
        hws = scope.get("hws") if isinstance(scope.get("hws"), dict) else {}
        first_install = False
        hw = _as_text(hw, 40).lower()
        if len(hw) < 8 or not re.fullmatch(r"[0-9a-f]+", hw or ""):
            hw = ""
        if hw:
            rec_hw = hws.get(hw)
            if not isinstance(rec_hw, dict):
                hws[hw] = {"first": now, "devices": [dkey]}
                first_install = True
            else:
                seen_hw = rec_hw.get("devices")
                if not isinstance(seen_hw, list):
                    seen_hw = []
                if dkey not in seen_hw:
                    seen_hw.append(dkey)
                rec_hw["devices"] = seen_hw[:20]
                hws[hw] = rec_hw
            scope["hws"] = hws
        old = devices.get(dkey) if isinstance(devices.get(dkey), dict) else {}
        if hw:
            old["hw"] = hw
        code = _invite_norm_code(old.get("code"))
        rec = codes.get(code) if code else None
        if not code or not isinstance(rec, dict) or rec.get("owner") != dkey:
            code = _invite_new_code(data)
            rec = {"owner": dkey, "invited": [], "count": 0, "createdAt": now, "updatedAt": now}
            codes[code] = rec
        invited = rec.get("invited") if isinstance(rec.get("invited"), list) else []
        # 去重并只计已落盘的有效设备 key
        clean = []
        seen = set()
        for k in invited:
            kk = _as_text(k, 40)
            if kk and kk not in seen:
                seen.add(kk)
                clean.append(kk)
        count = len(clean)
        rec["invited"] = clean
        rec["count"] = count
        extra_ms = max(0, int(rec.get("extraMs") or 0))
        bonus_ms = count * INVITE_REWARD_MS + extra_ms
        ad_free_until = max(0, int(old.get("adFreeUntil") or 0))
        # 兼容旧 DIY副业设备：旧版只让客户端记免费到期，这里把其上报值接管为服务端到期。
        if app_key == "diyfuye" and ad_free_until <= 0 and free_until_ms > 0 and count > 0:
            ad_free_until = free_until_ms
        old["code"] = code
        old["first"] = old.get("first") or now
        old["last"] = now
        old["count"] = count
        old["bonusMs"] = bonus_ms
        old["adFreeUntil"] = ad_free_until
        if free_until_ms:
            old["freeUntil"] = max(int(old.get("freeUntil") or 0), free_until_ms)
        if applied:
            old["appliedMs"] = max(int(old.get("appliedMs") or 0), applied)
        devices[dkey] = old
        _invite_write(data)
        return {
            "ok": True,
            "app": app_key,
            "code": code,
            "invited": count,
            "bonusMs": bonus_ms,
            "extraMs": extra_ms,
            "rewardDays": INVITE_REWARD_DAYS,
            "adFreeUntil": ad_free_until,
            "adFreeActive": ad_free_until > now_ms,
            "invitedBy": _invite_norm_code(old.get("invitedBy")) or "",
            "firstInstall": bool(first_install),
            "serverNow": now_ms,
        }


def invite_activate(device, code, app=None, hw=None):
    """新设备填写邀请人的激活码：每台设备在每个应用只能填写一次，邀请人 +7 天；
    同一台手机（hw 设备指纹相同）即使卸载重装换了安装号，也不能再次填写。"""
    app_key = _invite_app_key(app, default="diyfuye")
    if not app_key:
        return {"ok": False, "error": "invalid_app", "message": "不支持的客户端应用"}
    dkey = _invite_key(device)
    if not dkey:
        return {"ok": False, "error": "device required", "message": "缺少设备标识"}
    c = _invite_norm_code(code)
    if not c:
        return {"ok": False, "error": "invalid_code", "message": "激活码格式不对，应为 8 位字母数字"}
    hw = _as_text(hw, 40).lower()
    if len(hw) < 8 or not re.fullmatch(r"[0-9a-f]+", hw or ""):
        hw = ""
    now = unlock_now_iso()
    now_ms = int(time.time() * 1000)
    with _invite_txn():
        data = _invite_read()
        scope = data["apps"][app_key]
        codes = scope["codes"]
        devices = scope["devices"]
        hws = scope.get("hws") if isinstance(scope.get("hws"), dict) else {}
        inviter = codes.get(c)
        if not isinstance(inviter, dict) or not _as_text(inviter.get("owner"), 40):
            other_name = ""
            for key in INVITE_APP_KEYS:
                if key != app_key and c in data["apps"][key]["codes"]:
                    other_name = INVITE_APP_NAMES.get(key, key)
                    break
            if other_name:
                return {
                    "ok": False, "error": "wrong_app",
                    "message": "这是【%s】的激活码，请到 %s 中填写" % (other_name, other_name),
                }
            return {"ok": False, "error": "invalid_code", "message": "激活码不存在，请核对后重试"}
        owner = _as_text(inviter.get("owner"), 40)
        entry = devices.get(dkey) if isinstance(devices.get(dkey), dict) else {}
        if hw:
            entry["hw"] = hw
        prev = _invite_norm_code(entry.get("invitedBy"))
        if owner == dkey:
            return {"ok": False, "error": "self_code", "message": "不能填写自己的激活码"}
        hw = _as_text(entry.get("hw"), 40)
        if hw:
            for other_key, other in devices.items():
                if other_key == dkey or not isinstance(other, dict):
                    continue
                if _as_text(other.get("hw"), 40) == hw and _invite_norm_code(other.get("invitedBy")):
                    return {"ok": False, "error": "already_activated",
                            "message": "这台手机已激活过邀请码，重装后不能再填"}
        if prev:
            if prev == c:
                invited = inviter.get("invited") if isinstance(inviter.get("invited"), list) else []
                count = len(set(_as_text(x, 40) for x in invited if _as_text(x, 40)))
                return {
                    "ok": True, "already": True, "app": app_key, "code": c, "invited": count,
                    "bonusMs": count * INVITE_REWARD_MS + max(0, int(inviter.get("extraMs") or 0)),
                    "rewardDays": INVITE_REWARD_DAYS,
                    "adFreeUntil": max(0, int((devices.get(owner) or {}).get("adFreeUntil") or 0)),
                    "serverNow": now_ms,
                }
            return {"ok": False, "error": "already_activated", "message": "本机已经填写过激活码，每台设备只能激活一次"}
        owner_entry = devices.get(owner) if isinstance(devices.get(owner), dict) else {}
        # 防互刷：如果邀请人此前已经用本机激活码激活过，则拒绝反向再激活。
        my_code = _invite_norm_code(entry.get("code"))
        if my_code and _invite_norm_code(owner_entry.get("invitedBy")) == my_code:
            return {"ok": False, "error": "mutual_invite", "message": "不能与已使用你激活码的好友互相激活"}
        invited = inviter.get("invited") if isinstance(inviter.get("invited"), list) else []
        if dkey not in invited:
            invited.append(dkey)
        inviter["invited"] = invited
        count = len(invited)
        inviter["count"] = count
        inviter["updatedAt"] = now
        entry["invitedBy"] = c
        entry["invitedAt"] = now
        entry["first"] = entry.get("first") or now
        entry["last"] = now
        devices[dkey] = entry
        owner_extra = max(0, int(inviter.get("extraMs") or 0))
        ad_free_until = max(now_ms, int(owner_entry.get("adFreeUntil") or 0)) + INVITE_REWARD_MS
        owner_entry["code"] = c
        owner_entry["first"] = owner_entry.get("first") or now
        owner_entry["count"] = count
        owner_entry["bonusMs"] = count * INVITE_REWARD_MS + owner_extra
        owner_entry["adFreeUntil"] = ad_free_until
        devices[owner] = owner_entry
        if hw:
            rec_hw = hws.get(hw)
            if not isinstance(rec_hw, dict):
                rec_hw = {"first": now, "devices": []}
            seen_hw = rec_hw.get("devices") if isinstance(rec_hw.get("devices"), list) else []
            if dkey not in seen_hw:
                seen_hw.append(dkey)
            rec_hw["devices"] = seen_hw[:20]
            hws[hw] = rec_hw
            scope["hws"] = hws
        _invite_write(data)
        return {
            "ok": True, "already": False, "app": app_key, "code": c, "invited": count,
            "bonusMs": count * INVITE_REWARD_MS + owner_extra,
            "rewardDays": INVITE_REWARD_DAYS,
            "adFreeUntil": ad_free_until,
            "serverNow": now_ms,
        }


# ---------- 邀请激活：后台统计 / 手动补时长（仅 jiemoai.work 站点后台） ----------
def _invite_app_snapshot(scope, now_ms, app_key):
    """单个应用邀请池的后台汇总；格式与旧版 DIY副业快照兼容并补充 adFreeUntil 字段。"""
    codes = scope.get("codes") if isinstance(scope.get("codes"), dict) else {}
    devices = scope.get("devices") if isinstance(scope.get("devices"), dict) else {}
    rows = []
    activations = 0
    days_total = 0.0
    active = 0
    ad_free_now = 0
    for dkey, dev in devices.items():
        if not isinstance(dev, dict):
            continue
        ad_until = max(int(dev.get("adFreeUntil") or 0), int(dev.get("freeUntil") or 0))
        if ad_until > now_ms:
            ad_free_now += 1
    for code, rec in codes.items():
        if not isinstance(rec, dict):
            continue
        owner = _as_text(rec.get("owner"), 40)
        count = int(rec.get("count") or 0)
        extra_ms = max(0, int(rec.get("extraMs") or 0))
        bonus_ms = count * INVITE_REWARD_MS + extra_ms
        dev = devices.get(owner) if isinstance(devices.get(owner), dict) else {}
        today_ms = int(dev.get("appliedMs") or 0)
        ad_until = max(int(dev.get("adFreeUntil") or 0), int(dev.get("freeUntil") or 0))
        rows.append({
            "app": app_key,
            "code": code,
            "owner": owner,
            "invited": count,
            "bonusDays": round(bonus_ms / 86400000.0, 2),
            "extraDays": round(extra_ms / 86400000.0, 2),
            "createdAt": _as_text(rec.get("createdAt"), 40),
            "updatedAt": _as_text(rec.get("updatedAt"), 40) or _as_text(rec.get("createdAt"), 40),
            "clientAppliedDays": round(today_ms / 86400000.0, 2),
            "adFreeUntil": ad_until,
            "adFreeActive": ad_until > now_ms,
        })
        activations += count
        days_total += bonus_ms / 86400000.0
        if count > 0:
            active += 1
    rows.sort(key=lambda r: (-r["invited"], r["code"]))
    recent = []
    for dkey, dev in devices.items():
        if not isinstance(dev, dict) or not _as_text(dev.get("invitedBy"), 32):
            continue
        recent.append({
            "app": app_key,
            "device": dkey,
            "code": _as_text(dev.get("invitedBy"), 32),
            "at": _as_text(dev.get("invitedAt"), 40),
        })
    recent.sort(key=lambda r: r["at"] or "", reverse=True)
    return {
        "ok": True,
        "app": app_key,
        "appName": INVITE_APP_NAMES.get(app_key, app_key),
        "codes": len(rows),
        "devices": len(devices),
        "activations": activations,
        "activeSharers": active,
        "daysGranted": round(days_total, 2),
        "rewardDays": INVITE_REWARD_DAYS,
        "adFreeNow": ad_free_now,
        "rows": rows,
        "recent": recent,
    }


def invite_admin_snapshot(app=None):
    """后台看板：默认汇总三个应用；指定 app 时只返回该应用，并始终附带 apps 分应用明细。"""
    now_ms = int(time.time() * 1000)
    with _invite_txn():
        data = _invite_read()
        keys = [app] if app in INVITE_APP_KEYS else list(INVITE_APP_KEYS)
        apps = {}
        for key in keys:
            apps[key] = _invite_app_snapshot(data["apps"][key], now_ms, key)
    if app in INVITE_APP_KEYS:
        out = dict(apps[app])
        out["apps"] = apps
        return out
    rows = []
    recent = []
    for key in keys:
        rows.extend(apps[key]["rows"])
        recent.extend(apps[key]["recent"])
    rows.sort(key=lambda r: (-r["invited"], r["app"], r["code"]))
    recent.sort(key=lambda r: r["at"] or "", reverse=True)
    return {
        "ok": True,
        "app": "all",
        "appName": "全部应用",
        "codes": sum(apps[k]["codes"] for k in keys),
        "devices": sum(apps[k]["devices"] for k in keys),
        "activations": sum(apps[k]["activations"] for k in keys),
        "activeSharers": sum(apps[k]["activeSharers"] for k in keys),
        "daysGranted": round(sum(apps[k]["daysGranted"] for k in keys), 2),
        "rewardDays": INVITE_REWARD_DAYS,
        "adFreeNow": sum(apps[k]["adFreeNow"] for k in keys),
        "rows": rows[:200],
        "recent": recent[:30],
        "apps": apps,
    }


def _invite_adfree_now(devices, now_ms):
    """兼容旧调用：按服务端 adFreeUntil 与客户端上报 freeUntil 的较晚值估算免广告设备数。"""
    n = 0
    for dev in devices.values():
        if not isinstance(dev, dict):
            continue
        until = max(int(dev.get("adFreeUntil") or 0), int(dev.get("freeUntil") or 0))
        if until > now_ms:
            n += 1
    return n


def invite_admin_grant(target, days, app=None):
    """按邀请码手动补免广告天数（补偿、活动发放）；指定 app 时只在该应用内查找。"""
    c = _invite_norm_code(target)
    if not c:
        return 400, {"ok": False, "error": "invalid_code", "message": "请填写 8 位邀请码"}
    app_filter = None
    if _as_text(app, 32):
        app_filter = _invite_app_key(app)
        if not app_filter:
            return 400, {"ok": False, "error": "invalid_app", "message": "不支持的应用"}
    try:
        add_days = int(days)
    except Exception:
        add_days = INVITE_REWARD_DAYS
    # 正数补发、负数回退误加；单个邀请码累计最多 3650 天
    add_days = max(-3650, min(3650, add_days))
    if add_days == 0:
        return 400, {"ok": False, "error": "invalid_days", "message": "补的天数不能为 0"}
    now = unlock_now_iso()
    now_ms = int(time.time() * 1000)
    with _invite_txn():
        data = _invite_read()
        keys = [app_filter] if app_filter else list(INVITE_APP_KEYS)
        found_key = ""
        found_rec = None
        for key in keys:
            rec = data["apps"][key]["codes"].get(c)
            if isinstance(rec, dict):
                found_key = key
                found_rec = rec
                break
        if found_rec is None:
            return 404, {"ok": False, "error": "not_found", "message": "没有这个邀请码"}
        scope = data["apps"][found_key]
        rec = found_rec
        old_extra = max(0, int(rec.get("extraMs") or 0))
        new_extra = max(0, old_extra + add_days * 86400000)
        delta_ms = new_extra - old_extra
        rec["extraMs"] = new_extra
        rec["updatedAt"] = now
        owner = _as_text(rec.get("owner"), 40)
        count = int(rec.get("count") or 0)
        owner_entry = scope["devices"].get(owner) if isinstance(scope["devices"].get(owner), dict) else {}
        owner_entry["code"] = c
        owner_entry["bonusMs"] = count * INVITE_REWARD_MS + new_extra
        base_until = max(now_ms, int(owner_entry.get("adFreeUntil") or 0))
        owner_entry["adFreeUntil"] = max(0, base_until + delta_ms)
        owner_entry["last"] = now
        scope["devices"][owner] = owner_entry
        ad_free_until = owner_entry["adFreeUntil"]
        bonus_ms = owner_entry["bonusMs"]
        _invite_write(data)
    verb = "补" if add_days > 0 else "扣"
    return 200, {
        "ok": True,
        "app": found_key,
        "appName": INVITE_APP_NAMES.get(found_key, found_key),
        "code": c,
        "grantedDays": add_days,
        "bonusDays": round(bonus_ms / 86400000.0, 2),
        "adFreeUntil": ad_free_until,
        "message": "已给 %s（%s）%s %d 天" % (INVITE_APP_NAMES.get(found_key, found_key), c, verb, abs(add_days)),
    }


# ---------- 签到 / 日活（手机端与 DIY余额/DIY收益 每次启动上报一次，按应用分桶、按设备去重） ----------
SIGNIN_FILE = os.path.join(DATA, "signin.json")
SIGNIN_LOCK = threading.Lock()
SIGNIN_HITS = {}
SIGNIN_KEEP_DAYS = 90
SIGNIN_APP_KEYS = ("balance", "earn", "diyai", "diyfuye", "eryuanpuzi")
SIGNIN_APP_ALIASES = {
    "balance": "balance", "moli-balance": "balance", "moli_balance": "balance",
    "earn": "earn", "moli-earn": "earn", "moli_earn": "earn",
    "diyai": "diyai",
    "diyfuye": "diyfuye", "fuye": "diyfuye",
    "eryuanpuzi": "eryuanpuzi", "erpuzi": "eryuanpuzi", "puzi": "eryuanpuzi",
}


def _signin_today():
    tz = datetime.timezone(datetime.timedelta(hours=8))
    return datetime.datetime.now(tz).strftime("%Y-%m-%d")


def _signin_app_key(app):
    """空值 → 旧手机端主桶；balance/earn → 各自独立日活桶；其他 → None（非法）。"""
    raw = _as_text(app, 32).lower()
    if not raw:
        return ""
    return SIGNIN_APP_ALIASES.get(raw)


def _signin_read():
    try:
        with open(SIGNIN_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict):
            return {"days": {}, "devices": {}}
    except Exception:
        return {"days": {}, "devices": {}}
    data.setdefault("days", {})
    data.setdefault("devices", {})
    return data


def _signin_prune_days(days):
    if not isinstance(days, dict) or len(days) <= SIGNIN_KEEP_DAYS:
        return
    for key in sorted(days.keys())[:-SIGNIN_KEEP_DAYS]:
        days.pop(key, None)


def _signin_write(data):
    ensure_dir()
    _signin_prune_days(data.get("days"))
    apps = data.get("apps") if isinstance(data.get("apps"), dict) else {}
    for scope in apps.values():
        if isinstance(scope, dict):
            _signin_prune_days(scope.get("days"))
    tmp = SIGNIN_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, SIGNIN_FILE)


def _signin_scope_view(days, devices, today, day):
    series = []
    for i in range(6, -1, -1):
        d = (today - datetime.timedelta(days=i)).strftime("%Y-%m-%d")
        b = days.get(d) if isinstance(days.get(d), dict) else {}
        series.append({
            "date": d,
            "active": len(b.get("active") or []),
            "signin": len(b.get("signin") or []),
        })
    cur = days.get(day) if isinstance(days.get(day), dict) else {}
    total_signin = 0
    total_active_days = 0
    for v in devices.values():
        if isinstance(v, dict):
            total_signin += int(v.get("signins") or 0)
            total_active_days += int(v.get("days") or 0)
    return {
        "today": {"date": day, "active": len(cur.get("active") or []), "signin": len(cur.get("signin") or [])},
        "series": series,
        "total": {"devices": len(devices), "signins": total_signin, "activeDays": total_active_days},
    }


def signin_record(device, is_signin, app="", platform="", version=""):
    """同一应用同一设备同一天只记一次日活；签到单独计数，也只加一次。app 为空沿用旧手机端主桶。"""
    scope_key = _signin_app_key(app)
    if scope_key is None:
        return {"ok": False, "error": "invalid app"}
    dev = _as_text(device, 64)
    if not dev:
        return {"ok": False, "error": "device required"}
    key = hashlib.sha256(dev.encode("utf-8")).hexdigest()[:24]
    day = _signin_today()
    now = unlock_now_iso()
    with SIGNIN_LOCK:
        data = _signin_read()
        if scope_key:
            apps = data.get("apps") if isinstance(data.get("apps"), dict) else {}
            scope = apps.get(scope_key) if isinstance(apps.get(scope_key), dict) else {}
            days = scope.get("days") if isinstance(scope.get("days"), dict) else {}
            devices = scope.get("devices") if isinstance(scope.get("devices"), dict) else {}
        else:
            days = data["days"]
            devices = data["devices"]
        bucket = days.get(day)
        if not isinstance(bucket, dict):
            bucket = {"active": [], "signin": []}
            days[day] = bucket
        active = bucket.get("active") if isinstance(bucket.get("active"), list) else []
        signed = bucket.get("signin") if isinstance(bucket.get("signin"), list) else []
        fresh_active = key not in active
        fresh_signin = is_signin and key not in signed
        if fresh_active and len(active) < 50000:
            active.append(key)
        if fresh_signin and len(signed) < 50000:
            signed.append(key)
        bucket["active"] = active
        bucket["signin"] = signed
        entry = devices.get(key) if isinstance(devices.get(key), dict) else {}
        entry["first"] = entry.get("first") or now
        entry["last"] = now
        entry["days"] = int(entry.get("days") or 0) + (1 if fresh_active else 0)
        entry["signins"] = int(entry.get("signins") or 0) + (1 if fresh_signin else 0)
        if platform := _as_text(platform, 16):
            entry["platform"] = platform
        if version := _as_text(version, 32):
            entry["version"] = version
        devices[key] = entry
        if scope_key:
            apps[scope_key] = {"days": days, "devices": devices}
            data["apps"] = apps
        _signin_write(data)
        return {
            "ok": True, "app": scope_key or "mobile", "day": day, "active": len(active), "signins": len(signed),
            "freshActive": fresh_active, "freshSignin": fresh_signin,
            "daysThisDevice": entry["days"], "signinsThisDevice": entry["signins"],
            # 服务器毫秒时间：手机端据此校正本地时钟（改系统时间续免费时长会被拉回）。
            "serverNow": int(time.time() * 1000),
        }


def signin_stats():
    day = _signin_today()
    tz = datetime.timezone(datetime.timedelta(hours=8))
    today = datetime.datetime.now(tz)
    with SIGNIN_LOCK:
        data = _signin_read()
    days = data.get("days") if isinstance(data.get("days"), dict) else {}
    devices = data.get("devices") if isinstance(data.get("devices"), dict) else {}
    main = _signin_scope_view(days, devices, today, day)
    app_scopes = data.get("apps") if isinstance(data.get("apps"), dict) else {}
    apps = {}
    for key in SIGNIN_APP_KEYS:
        sc = app_scopes.get(key) if isinstance(app_scopes.get(key), dict) else {}
        apps[key] = _signin_scope_view(
            sc.get("days") if isinstance(sc.get("days"), dict) else {},
            sc.get("devices") if isinstance(sc.get("devices"), dict) else {},
            today, day,
        )
    return {
        "ok": True,
        "today": main["today"],
        "series": main["series"],
        "total": main["total"],
        "apps": apps,
        "checkedAt": unlock_now_iso(),
    }


# ---------- 20261221 后台登录签到（管理后台登录日活，与手机端签到互不影响） ----------
ADMIN_LOGIN_FILE = os.path.join(DATA, "admin-login.json")
ADMIN_LOGIN_LOCK = threading.Lock()
ADMIN_LOGIN_KEEP_DAYS = 90


def _admin_login_read():
    try:
        with open(ADMIN_LOGIN_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict):
            return {"days": {}}
    except Exception:
        return {"days": {}}
    data.setdefault("days", {})
    return data


def _admin_login_prune(days):
    if not isinstance(days, dict) or len(days) <= ADMIN_LOGIN_KEEP_DAYS:
        return
    for key in sorted(days.keys())[:-ADMIN_LOGIN_KEEP_DAYS]:
        days.pop(key, None)


def _admin_login_write(data):
    ensure_dir()
    _admin_login_prune(data.get("days"))
    tmp = ADMIN_LOGIN_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, ADMIN_LOGIN_FILE)


def admin_login_record(ip):
    day = _signin_today()
    now = unlock_now_iso()
    ip = _as_text(ip, 64)
    with ADMIN_LOGIN_LOCK:
        data = _admin_login_read()
        days = data["days"]
        bucket = days.get(day)
        if not isinstance(bucket, dict):
            bucket = {"count": 0}
            days[day] = bucket
        bucket["count"] = int(bucket.get("count") or 0) + 1
        bucket["last"] = now
        if ip:
            bucket["lastIp"] = ip
        data["firstAt"] = data.get("firstAt") or now
        data["lastAt"] = now
        _admin_login_write(data)
    return data


def admin_login_stats():
    tz = datetime.timezone(datetime.timedelta(hours=8))
    today = datetime.datetime.now(tz)
    day = today.strftime("%Y-%m-%d")
    with ADMIN_LOGIN_LOCK:
        data = _admin_login_read()
    days = data.get("days") if isinstance(data.get("days"), dict) else {}
    series = []
    total_logins = 0
    for i in range(6, -1, -1):
        d = (today - datetime.timedelta(days=i)).strftime("%Y-%m-%d")
        b = days.get(d) if isinstance(days.get(d), dict) else {}
        series.append({"date": d, "count": int(b.get("count") or 0)})
    for b in days.values():
        if isinstance(b, dict):
            total_logins += int(b.get("count") or 0)
    cur = days.get(day) if isinstance(days.get(day), dict) else {}
    return {
        "ok": True,
        "today": {
            "date": day,
            "count": int(cur.get("count") or 0),
            "last": cur.get("last") or "",
            "lastIp": cur.get("lastIp") or "",
        },
        "series": series,
        "total": {
            "logins": total_logins,
            "activeDays": len(days),
            "days": ADMIN_LOGIN_KEEP_DAYS,
            "firstAt": data.get("firstAt") or "",
            "lastAt": data.get("lastAt") or "",
        },
        "checkedAt": unlock_now_iso(),
    }


# ---------- 20261221 直客广告事件 / 对端回传（SQLite，不依赖第三方库） ----------
AD_EVENTS_DB = os.environ.get("WASABI_AD_EVENTS_DB", os.path.join(DATA, "mobile-ad-events.db"))
AD_EVENT_LOCK = threading.Lock()
_AD_SCHEMA_READY = False
AD_EVENT_TYPES = (
    "banner_show", "banner_click", "banner_return",
    "reward_show", "reward_click", "reward_return", "reward_close", "reward_grant",
)
AD_EVENT_SLOT = {
    "banner_show": "banner", "banner_click": "banner", "banner_return": "banner",
    "reward_show": "reward", "reward_click": "reward", "reward_return": "reward",
    "reward_close": "reward", "reward_grant": "reward",
}
_AD_SCHEMA = """
CREATE TABLE IF NOT EXISTS mobile_ad_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  slot TEXT NOT NULL DEFAULT '',
  click_id TEXT NOT NULL DEFAULT '',
  device_key TEXT NOT NULL DEFAULT '',
  app TEXT NOT NULL DEFAULT '',
  watch_ms INTEGER NOT NULL DEFAULT 0,
  jump_ms INTEGER NOT NULL DEFAULT 0,
  stay_ms INTEGER NOT NULL DEFAULT 0,
  granted INTEGER NOT NULL DEFAULT 0,
  day TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mobile_ad_events_day ON mobile_ad_events(day);
CREATE INDEX IF NOT EXISTS idx_mobile_ad_events_type_day ON mobile_ad_events(event_type, day);
CREATE INDEX IF NOT EXISTS idx_mobile_ad_events_click ON mobile_ad_events(click_id);
CREATE TABLE IF NOT EXISTS mobile_ad_conversions (
  click_id TEXT PRIMARY KEY,
  slot TEXT NOT NULL DEFAULT '',
  device_key TEXT NOT NULL DEFAULT '',
  event_name TEXT NOT NULL DEFAULT 'convert',
  value REAL NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 0,
  day TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mobile_ad_conversions_day ON mobile_ad_conversions(day);
"""
_AD_EVENT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


def _ad_db():
    """打开直客广告事件库；首次调用建表（WAL + busy_timeout 支持并发读写）。"""
    global _AD_SCHEMA_READY
    ensure_dir()
    conn = sqlite3.connect(AD_EVENTS_DB, timeout=5.0)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA busy_timeout=5000")
        conn.execute("PRAGMA journal_mode=WAL")
    except Exception:
        pass
    if not _AD_SCHEMA_READY:
        with AD_EVENT_LOCK:
            if not _AD_SCHEMA_READY:
                conn.executescript(_AD_SCHEMA)
                # 已有库迁移：旧表可能缺 verified 列，检测后补列（252 U-P1-01）
                cols = {r[1] for r in conn.execute("PRAGMA table_info(mobile_ad_conversions)").fetchall()}
                if "verified" not in cols:
                    conn.execute("ALTER TABLE mobile_ad_conversions ADD COLUMN verified INTEGER NOT NULL DEFAULT 0")
                # 旧事件表可能缺 app 列，检测后补列
                ev_cols = {r[1] for r in conn.execute("PRAGMA table_info(mobile_ad_events)").fetchall()}
                if "app" not in ev_cols:
                    conn.execute("ALTER TABLE mobile_ad_events ADD COLUMN app TEXT NOT NULL DEFAULT ''")
                conn.commit()
                _AD_SCHEMA_READY = True
    return conn


def _load_mobile_ads_config():
    """读取盘上当前 mobileAds 配置（容错、带锁）；任何异常都返回 {}，不得拖垮事件/回传链路。"""
    try:
        if os.path.exists(CONFIG):
            with LOCK:
                with open(CONFIG, "r", encoding="utf-8") as f:
                    cfg = json.load(f)
            if isinstance(cfg, dict) and isinstance(cfg.get("mobileAds"), dict):
                return normalize_mobile_ads(cfg["mobileAds"])
    except Exception as exc:
        _log_internal(exc, "postback-config")
    return {}


def _ad_watch_threshold_ms():
    """奖励时长复核阈值（毫秒）：读 reward.watchSeconds，clamp 3~60 秒，读失败兜底 8 秒。"""
    try:
        ads = _load_mobile_ads_config()
        return _as_int(_dig_get(ads, "reward.watchSeconds"), 3, 60, 8) * 1000
    except Exception:
        return 8 * 1000


def ad_event_record(raw):
    """记录手机端直客广告事件；event_id 幂等去重，时间/日切一律以服务器为准。"""
    if not isinstance(raw, dict):
        return None, "body must be object"
    typ = _as_text(raw.get("event") or raw.get("type"), 32).lower()
    if typ not in AD_EVENT_TYPES:
        return None, "unknown event"
    slot = AD_EVENT_SLOT[typ]
    eid = _as_text(raw.get("eventId"), 80)
    if not _AD_EVENT_ID_RE.fullmatch(eid or ""):
        eid = "srv-" + secrets.token_hex(12)
    click_id = _as_text(raw.get("clickId"), 80)
    if not _AD_EVENT_ID_RE.fullmatch(click_id or ""):
        click_id = ""
    device = _as_text(raw.get("deviceId"), 80)
    device_key = hashlib.sha256(device.encode("utf-8")).hexdigest()[:24] if device else ""
    app_raw = _as_text(raw.get("app"), 32).lower()
    app = SIGNIN_APP_ALIASES.get(app_raw, app_raw) if app_raw else ""
    watch_ms = _as_int(raw.get("watchMs", raw.get("dwellMs")), 0, 86400000, 0)
    jump_ms = _as_int(raw.get("jumpMs"), 0, 86400000, 0)
    stay_ms = _as_int(raw.get("stayMs"), 0, 86400000, 0)
    # 252 U-P1-02：服务端按 reward.watchSeconds 复核观看时长，不信任客户端自报的发奖标志。
    # 阈值不足时强制 granted=0；非奖励事件一律不计发奖。事件白名单与 eventId 幂等去重保持不变。
    th_ms = _ad_watch_threshold_ms()
    claimed = _as_bool(raw.get("granted"), False)
    watch_ok = watch_ms >= th_ms
    if typ in ("reward_close", "reward_grant"):
        granted = 1 if (claimed and watch_ok) else 0
    else:
        granted = 0
        watch_ok = False
    now = int(time.time())
    day = _signin_today()
    conn = _ad_db()
    try:
        cur = conn.execute(
            "INSERT OR IGNORE INTO mobile_ad_events"
            "(event_id,event_type,slot,click_id,device_key,app,watch_ms,jump_ms,stay_ms,granted,day,created_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (eid, typ, slot, click_id, device_key, app, watch_ms, jump_ms, stay_ms, granted, day, now),
        )
        conn.commit()
        duplicate = cur.rowcount == 0
    finally:
        conn.close()
    return {"ok": True, "eventId": eid, "duplicate": duplicate,
            "granted": bool(granted), "watchOk": bool(watch_ok),
            "requiredWatchMs": th_ms}, None


# 对端回传允许的事件名；缺省 reward（252 U-P1-01）
_POSTBACK_EVENTS = ("reward", "banner")
_POSTBACK_TS_WINDOW = 600  # 时间戳有效窗口（秒），|now - ts| 超出即拒绝


def _postback_sign(secret, click_id, event_name, value, ts):
    """HMAC-SHA256 签名。canonical = click_id|event|value(两位小数)|ts；输出小写 hex。"""
    canonical = "%s|%s|%.2f|%s" % (click_id, event_name, value, ts)
    return hmac.new(secret.encode("utf-8"), canonical.encode("utf-8"),
                    hashlib.sha256).hexdigest()


def ad_postback_record(params, headers=None):
    """广告主对端回传：只接受已记录过点击的 click_id；同一 click_id 只记一次转化。

    签名机制（252 U-P1-01）：
      - canonical = click_id + "|" + event + "|" + ("%.2f" % value) + "|" + ts
      - sig = HMAC-SHA256(secret, canonical) 小写 hex；ts 为 Unix 秒（字符串/整数均可）
      - ts/sig 可取 query/body，也可取请求头 X-Ad-Ts / X-Ad-Sig（头优先，缺省回退 query/body）
      - secret 为空 → 旧版兼容模式：不校验签名，落库 verified=0，响应 verified=false
      - secret 非空且 requireSig=true（默认）：缺 ts/sig、|now-ts|>600、签名不符一律 403
      - secret 非空且 requireSig=false：不带 sig 仍接受（verified=0）；带了 sig 就必须校验通过
        （否则 403），通过则 verified=1
    """
    p = params if isinstance(params, dict) else {}
    hd = headers if isinstance(headers, dict) else {}
    click_id = _as_text(p.get("click_id") or p.get("clickId"), 80)
    if not _AD_EVENT_ID_RE.fullmatch(click_id or ""):
        return 400, {"ok": False, "error": "invalid click_id"}
    raw_event = _as_text(p.get("event") or p.get("event_name"), 32).lower() or "reward"
    event_name = raw_event if raw_event in _POSTBACK_EVENTS else "reward"
    raw_value = p.get("value", p.get("payout", 0))
    try:
        value = float(raw_value)
        if value != value or value in (float("inf"), float("-inf")):
            value = 0.0
    except Exception:
        value = 0.0
    value = max(0.0, min(1000000000.0, value))

    # 头优先：X-Ad-Ts / X-Ad-Sig 存在则用头，否则回退 query/body
    def _pick(header_key, param_key):
        hv = hd.get(header_key) or hd.get(header_key.lower())
        if hv not in (None, ""):
            return str(hv).strip()
        pv = p.get(param_key)
        return str(pv).strip() if pv not in (None, "") else ""

    ts_raw = _pick("X-Ad-Ts", "ts")
    sig_raw = _pick("X-Ad-Sig", "sig")

    ads = _load_mobile_ads_config()
    pb = ads.get("postback") if isinstance(ads.get("postback"), dict) else {}
    secret = _postback_secret(pb.get("secret"))
    require_sig = _as_bool(pb.get("requireSig"), True)

    now = int(time.time())
    verified = 0
    if secret:
        def _ts_ok():
            if not ts_raw:
                return False
            try:
                ts_int = int(float(ts_raw))
            except Exception:
                return False
            return abs(now - ts_int) <= _POSTBACK_TS_WINDOW

        def _sig_ok():
            if not ts_raw or not sig_raw:
                return False
            try:
                ts_int = str(int(float(ts_raw)))
            except Exception:
                return False
            expected = _postback_sign(secret, click_id, event_name, value, ts_int)
            return hmac.compare_digest(expected, sig_raw.lower())

        if require_sig:
            if not ts_raw or not sig_raw or not _ts_ok() or not _sig_ok():
                return 403, {"ok": False, "error": "invalid signature"}
            verified = 1
        else:
            if sig_raw or ts_raw:
                # 兼容模式但带了签名：必须校验通过，否则拒绝
                if not _ts_ok() or not _sig_ok():
                    return 403, {"ok": False, "error": "invalid signature"}
                verified = 1
            # 不带签名：旧版兼容，verified=0
    # secret 为空：旧版兼容模式，不校验签名，verified=0

    day = _signin_today()
    conn = _ad_db()
    try:
        row = conn.execute(
            "SELECT slot, device_key FROM mobile_ad_events "
            "WHERE click_id=? AND event_type IN ('banner_click','reward_click') "
            "ORDER BY id ASC LIMIT 1",
            (click_id,),
        ).fetchone()
        if row is None:
            return 404, {"ok": False, "error": "unknown click_id"}
        cur = conn.execute(
            "INSERT OR IGNORE INTO mobile_ad_conversions"
            "(click_id,slot,device_key,event_name,value,verified,day,created_at) VALUES (?,?,?,?,?,?,?,?)",
            (click_id, row["slot"], row["device_key"], event_name, value, verified, day, now),
        )
        conn.commit()
        duplicate = cur.rowcount == 0
        saved = conn.execute(
            "SELECT slot, event_name, value, verified FROM mobile_ad_conversions WHERE click_id=?",
            (click_id,),
        ).fetchone()
        slot = saved["slot"] if saved else row["slot"]
        event_name = saved["event_name"] if saved else event_name
        value = float(saved["value"]) if saved and saved["value"] is not None else value
        verified = int(saved["verified"]) if saved and saved["verified"] is not None else verified
    finally:
        conn.close()
    return 200, {
        "ok": True, "duplicate": duplicate, "clickId": click_id,
        "slot": slot, "event": event_name, "value": value, "verified": bool(verified),
    }


def ad_stats(days=7):
    """后台直客广告统计：按 UTC+8 日切，返回区间总计、逐日序列、最近事件与最近回传。"""
    try:
        days = int(days)
    except Exception:
        days = 7
    days = max(1, min(90, days))
    tz = datetime.timezone(datetime.timedelta(hours=8))
    now_dt = datetime.datetime.now(tz)
    today = now_dt.strftime("%Y-%m-%d")
    since = (now_dt - datetime.timedelta(days=days - 1)).strftime("%Y-%m-%d")
    keys = ("bannerShows", "bannerClicks", "bannerReturns", "rewardShows", "rewardClicks",
            "rewardReturns", "rewardCloses", "rewardGrants", "rewardWatchMs", "rewardJumpMs",
            "rewardStayMs", "conversions", "conversionValue")
    buckets = {}
    for i in range(days - 1, -1, -1):
        d = (now_dt - datetime.timedelta(days=i)).strftime("%Y-%m-%d")
        buckets[d] = {k: 0 for k in keys}
        buckets[d]["date"] = d
    type_map = {
        "banner_show": "bannerShows", "banner_click": "bannerClicks", "banner_return": "bannerReturns",
        "reward_show": "rewardShows", "reward_click": "rewardClicks", "reward_return": "rewardReturns",
        "reward_close": "rewardCloses", "reward_grant": "rewardGrants",
    }
    conn = _ad_db()
    try:
        rows = conn.execute(
            "SELECT day, event_type, COUNT(*) AS c, COALESCE(SUM(watch_ms),0) AS w, "
            "COALESCE(SUM(jump_ms),0) AS j, COALESCE(SUM(stay_ms),0) AS s "
            "FROM mobile_ad_events WHERE day>=? GROUP BY day, event_type",
            (since,),
        ).fetchall()
        for r in rows:
            b = buckets.get(r["day"])
            if b is None:
                continue
            key = type_map.get(r["event_type"])
            if key:
                b[key] += int(r["c"] or 0)
            if r["event_type"] == "reward_close":
                b["rewardWatchMs"] += int(r["w"] or 0)
                b["rewardJumpMs"] += int(r["j"] or 0)
            elif r["event_type"] == "reward_return":
                b["rewardStayMs"] += int(r["s"] or 0)
        for r in conn.execute(
            "SELECT day, COUNT(*) AS c, COALESCE(SUM(value),0) AS v FROM mobile_ad_conversions "
            "WHERE day>=? GROUP BY day", (since,)
        ).fetchall():
            b = buckets.get(r["day"])
            if b is not None:
                b["conversions"] += int(r["c"] or 0)
                b["conversionValue"] += float(r["v"] or 0.0)
        recent = []
        for r in conn.execute(
            "SELECT event_type,slot,click_id,device_key,app,watch_ms,jump_ms,stay_ms,granted,created_at "
            "FROM mobile_ad_events ORDER BY id DESC LIMIT 20"
        ).fetchall():
            recent.append({
                "createdAt": datetime.datetime.fromtimestamp(int(r["created_at"] or 0), tz).isoformat(timespec="seconds"),
                "event": r["event_type"], "slot": r["slot"], "clickId": r["click_id"],
                "device": (r["device_key"] or "")[:10], "app": r["app"] or "",
                "watchMs": int(r["watch_ms"] or 0), "jumpMs": int(r["jump_ms"] or 0),
                "stayMs": int(r["stay_ms"] or 0), "granted": bool(r["granted"]),
            })
        # 按软件拆分广告事件（D-P3-2）：本期各 app 事件量与奖励观看时长
        by_app = {}
        for r in conn.execute(
            "SELECT app, COUNT(*) AS c, COALESCE(SUM(watch_ms),0) AS w, COALESCE(SUM(jump_ms),0) AS j "
            "FROM mobile_ad_events WHERE day>=? GROUP BY app", (since,)
        ).fetchall():
            by_app[r["app"] or "mobile"] = {
                "events": int(r["c"] or 0),
                "watchMs": int(r["w"] or 0),
                "jumpMs": int(r["j"] or 0),
            }
        recent_conv = []
        for r in conn.execute(
            "SELECT click_id,slot,device_key,event_name,value,verified,created_at "
            "FROM mobile_ad_conversions ORDER BY created_at DESC LIMIT 10"
        ).fetchall():
            recent_conv.append({
                "createdAt": datetime.datetime.fromtimestamp(int(r["created_at"] or 0), tz).isoformat(timespec="seconds"),
                "clickId": r["click_id"], "slot": r["slot"], "device": (r["device_key"] or "")[:10],
                "event": r["event_name"], "value": float(r["value"] or 0.0),
                "verified": bool(r["verified"]),
            })
    finally:
        conn.close()
    series = [buckets[(now_dt - datetime.timedelta(days=i)).strftime("%Y-%m-%d")] for i in range(days - 1, -1, -1)]
    totals = {k: 0 for k in keys}
    for b in series:
        for k in keys:
            totals[k] += b[k]
    totals["conversionValue"] = round(float(totals["conversionValue"]), 2)
    return {
        "ok": True, "days": days, "since": since, "today": today,
        "totals": totals, "series": series,
        "recent": recent, "recentConversions": recent_conv, "byApp": by_app,
        "checkedAt": unlock_now_iso(),
    }


def validate_config(obj):
    """只接受站点配置的结构，挡住把任意 JSON 灌进 site.json 的写入。"""
    if not isinstance(obj, dict):
        return "top level must be object"
    if not isinstance(obj.get("meta"), dict):
        return "meta must be object"
    checks = {
        "nav": list, "downloads": list, "plugins": list, "posts": list, "discover": list,
        "layout": dict, "handshake": dict, "mobileApp": dict, "mobileAds": dict,
        "loaderAds": dict, "screenrecAds": dict, "linkEndpoints": dict, "mobileApps": dict, "moliApps": dict,
        "site": dict, "theme": dict, "imageAds": dict, "adMaster": dict,
        "syncSplashAd": dict,
    }
    for key, typ in checks.items():
        if key in obj and not isinstance(obj[key], typ):
            return "%s must be %s" % (key, "array" if typ is list else "object")
    for key in ("nav", "downloads", "plugins", "posts", "discover"):
        if isinstance(obj.get(key), list) and len(obj[key]) > 500:
            return "%s has too many items" % key
    if _has_dangerous_keys(obj):
        return "config contains forbidden keys"
    try:
        if len(json_bytes(obj)) > MAX_CONFIG_BYTES:
            return "config too large"
    except Exception:
        return "config not serializable"
    return ""


def _session_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def valid_session(token):
    if not token:
        return False
    h = _session_hash(token)
    now = time.monotonic()
    with SESSION_LOCK:
        entry = SESSIONS.get(h)
        if not isinstance(entry, dict):
            return False
        if entry.get("exp", 0) <= now or entry.get("last", 0) + SESSION_IDLE <= now:
            SESSIONS.pop(h, None)
            return False
        entry["last"] = now
        return True


def sweep_sessions():
    """周期清扫过期/空闲会话，避免只靠惰性剔除残留内存。"""
    while True:
        time.sleep(300)
        now = time.monotonic()
        with SESSION_LOCK:
            for h, entry in list(SESSIONS.items()):
                if not isinstance(entry, dict) or entry.get("exp", 0) <= now \
                        or entry.get("last", 0) + SESSION_IDLE <= now:
                    SESSIONS.pop(h, None)


def unlock_now_iso():
    return datetime.datetime.now(datetime.timezone.utc).astimezone().isoformat(timespec="seconds")


def normalize_unlock_code(value):
    """统一成 DYA-XXXX-XXXX-XXXX；容忍空格、小写、少写横线。"""
    raw = re.sub(r"[^A-Za-z0-9]", "", str(value or "")).upper()
    if raw.startswith("DYA"):
        raw = raw[3:]
    if len(raw) != 12:
        return ""
    return "DYA-" + raw[0:4] + "-" + raw[4:8] + "-" + raw[8:12]


def new_unlock_code(taken):
    alphabet = UNLOCK_ALPHABET
    while True:
        body = "".join(secrets.choice(alphabet) for _ in range(12))
        code = "DYA-" + body[0:4] + "-" + body[4:8] + "-" + body[8:12]
        if code not in taken:
            return code


def unlock_load():
    """调用方必须持有 UNLOCK_LOCK。"""
    ensure_dir()
    if not os.path.exists(UNLOCK_CODES):
        return {"codes": []}
    try:
        with open(UNLOCK_CODES, "r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception as exc:
        print("unlock store read failed: %s" % exc, flush=True)
        return {"codes": []}
    if not isinstance(data, dict) or not isinstance(data.get("codes"), list):
        return {"codes": []}
    return data


def unlock_save(data):
    """调用方必须持有 UNLOCK_LOCK；先写临时文件再原子替换。"""
    ensure_dir()
    _daily_backup(UNLOCK_CODES)
    tmp = UNLOCK_CODES + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, UNLOCK_CODES)
    try:
        os.chmod(UNLOCK_CODES, 0o600)
    except Exception:
        pass


def unlock_cid(code):
    """码的不可逆指纹：码本身用后即销毁，校验只认这个前缀。"""
    norm = normalize_unlock_code(code)
    if not norm:
        return ""
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()[:32]


def activations_load():
    """调用方必须持有 UNLOCK_LOCK。"""
    ensure_dir()
    if not os.path.exists(UNLOCK_ACTIVATIONS):
        return {"activations": []}
    try:
        with open(UNLOCK_ACTIVATIONS, "r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception as exc:
        print("activation store read failed: %s" % exc, flush=True)
        return {"activations": []}
    if not isinstance(data, dict) or not isinstance(data.get("activations"), list):
        return {"activations": []}
    return data


def activations_save(data):
    """调用方必须持有 UNLOCK_LOCK；先写日备份和临时文件，再原子替换。"""
    ensure_dir()
    _daily_backup(UNLOCK_ACTIVATIONS)
    tmp = UNLOCK_ACTIVATIONS + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, UNLOCK_ACTIVATIONS)
    try:
        os.chmod(UNLOCK_ACTIVATIONS, 0o600)
    except Exception:
        pass


def _daily_backup(path):
    """保留最近一份日备份；同一天只复制一次，避免每次 verify 都写盘。"""
    try:
        if not os.path.exists(path):
            return
        bak = path + ".daily"
        if not os.path.exists(bak) or time.time() - os.path.getmtime(bak) >= 86400:
            shutil.copy2(path, bak)
    except Exception as exc:
        print("daily backup failed: %s" % exc, flush=True)


def _iso_to_ms(value):
    try:
        text = str(value or "").replace("Z", "+00:00")
        dt = datetime.datetime.fromisoformat(text)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return int(dt.timestamp() * 1000)
    except Exception:
        return 0


def activation_expire_at(act):
    """返回绝对到期毫秒；0 表示永久或无法判断（老记录没有 usedAt 时不误杀）。"""
    try:
        value = int(act.get("expireAt") or 0)
        if value > 0:
            return value
    except Exception:
        pass
    plan = str(act.get("plan") or "month")
    days = int((UNLOCK_PLANS.get(plan) or {}).get("days") or 0)
    if plan == "forever" or days <= 0:
        return 0
    used_ms = _iso_to_ms(act.get("usedAt") or "")
    if not used_ms:
        return 0
    return used_ms + days * 86400000


def remaining_from_expire(expire):
    """按绝对到期毫秒算剩余天数；0 表示永久/未知。"""
    if not expire:
        return 0, 0, False
    left = int(expire) - int(time.time() * 1000)
    if left <= 0:
        return 0, int(expire), True
    return (left + 86399999) // 86400000, int(expire), False


def activation_remaining(act):
    return remaining_from_expire(activation_expire_at(act))


def activation_device_expire(acts, device, hardware, legacy):
    """同一台设备已有权益的绝对到期时间；-1 表示已永久，0 表示没有。"""
    if not device:
        return 0
    best = 0
    matched = []
    all_legacy = True
    for act in (acts.get("activations") or []):
        if not isinstance(act, dict):
            continue
        if str(act.get("deviceId") or "") != device:
            continue
        if not activation_hardware_match(act, hardware, legacy):
            continue
        matched.append(act)
        if str(act.get("plan") or "") == "forever":
            return -1
        if act.get("expireAt"):
            all_legacy = False
        expire = activation_expire_at(act)
        if expire and expire > best:
            best = expire
    # 1.0.62 的旧激活只记了单码到期，没有累计后的绝对到期。
    # 老记录里“年卡 + 月卡”被客户端叠成了 395 天；这里补一张时间较短的老卡，
    # 避免新服务端把本机权益从 395 天压回 365 天。新记录已带累计 expireAt，不再补。
    if all_legacy and len(matched) >= 2 and best > 0:
        extra = 0
        for act in matched:
            expire = activation_expire_at(act)
            days = int((UNLOCK_PLANS.get(str(act.get("plan") or "")) or {}).get("days") or 0)
            if expire and expire < best and days > extra:
                extra = days
        if extra:
            best += extra * 86400000
    return best


def activation_hardware_match(act, hardware, legacy):
    """新指纹优先，同时兼容 1.0.62 的旧指纹（含 Build.FINGERPRINT）。"""
    bound = str(act.get("hardwareId") or "")
    bound_legacy = str(act.get("legacyHardwareId") or "")
    incoming = [x for x in (str(hardware or ""), str(legacy or "")) if x]
    if not bound and not bound_legacy:
        return True
    if not incoming:
        return False
    if bound and bound in incoming:
        return True
    if bound_legacy and bound_legacy in incoming:
        return True
    return False


def activation_rebind(act, hardware, legacy):
    """老记录用旧指纹校验通过后，把新指纹补绑进去；旧指纹留作兼容。"""
    new_hw = str(hardware or "")
    old_hw = str(act.get("hardwareId") or "")
    old_legacy = str(act.get("legacyHardwareId") or "")
    legacy_hw = str(legacy or "")
    if new_hw and new_hw != old_hw:
        if old_legacy and new_hw == old_legacy:
            # 老客户端只会上报旧指纹；不要把它误当成新指纹覆盖绑定。
            return
        if old_hw and old_hw != old_legacy:
            act["legacyHardwareId"] = old_hw
        act["hardwareId"] = new_hw
    elif legacy_hw and not old_legacy and legacy_hw != old_hw:
        act["legacyHardwareId"] = legacy_hw


def activation_view(act):
    plan = str(act.get("plan") or "month")
    meta = UNLOCK_PLANS.get(plan) or UNLOCK_PLANS["month"]
    days, expire, expired = activation_remaining(act)
    return {
        "activationId": str(act.get("activationId") or ""),
        "cidShort": str(act.get("cid") or "")[:12],
        "plan": plan,
        "label": meta["label"],
        "days": days,
        "expireAt": expire,
        "expired": expired,
        "deviceId": str(act.get("deviceId") or ""),
        "hardwareShort": str(act.get("hardwareId") or "")[:12],
        "usedAt": str(act.get("usedAt") or ""),
        "usedIp": str(act.get("usedIp") or ""),
        "createdAt": str(act.get("createdAt") or ""),
        "note": str(act.get("note") or ""),
        "verifyCount": int(act.get("verifyCount") or 0),
        "replayCount": int(act.get("replayCount") or 0),
    }



def activation_find(store, code):
    cid = unlock_cid(code)
    if not cid:
        return None
    for rec in store.get("activations") or []:
        if isinstance(rec, dict) and str(rec.get("cid") or "") == cid:
            return rec
    return None


def unlock_find(store, code):
    target = normalize_unlock_code(code)
    if not target:
        return -1, None
    for idx, rec in enumerate(store.get("codes") or []):
        if not isinstance(rec, dict):
            continue
        if normalize_unlock_code(rec.get("code")) == target:
            return idx, rec
    return -1, None


def unlock_stats(codes, consumed=0):
    consumed = int(consumed or 0)
    stats = {"total": 0, "unused": 0, "used": consumed, "revoked": 0,
             "consumed": consumed, "month": 0, "year": 0, "forever": 0}
    for rec in codes:
        if not isinstance(rec, dict):
            continue
        stats["total"] += 1
        state = str(rec.get("status") or "unused")
        if state in ("unused", "revoked"):
            stats[state] += 1
        elif state == "used":
            # 历史残留 used 记录也按已销毁计数，兼容旧字段。
            stats["consumed"] += 1
            stats["used"] = stats["consumed"]
        plan = str(rec.get("plan") or "month")
        if plan in ("month", "year", "forever"):
            stats[plan] += 1
    return stats


def unlock_view(rec):
    """给后台看的字段；手机端只拿 plan/label/days。"""
    plan = str(rec.get("plan") or "month")
    meta = UNLOCK_PLANS.get(plan) or UNLOCK_PLANS["month"]
    return {
        "code": normalize_unlock_code(rec.get("code")),
        "plan": plan,
        "label": meta["label"],
        "days": meta["days"],
        "status": str(rec.get("status") or "unused"),
        "note": str(rec.get("note") or ""),
        "createdAt": str(rec.get("createdAt") or ""),
        "usedAt": str(rec.get("usedAt") or ""),
        "usedDevice": str(rec.get("usedDevice") or ""),
        "revokedAt": str(rec.get("revokedAt") or ""),
        "redeemCount": int(rec.get("redeemCount") or 0),
        "usedHardware": str(rec.get("usedHardware") or ""),
        "usedHardwareShort": str(rec.get("usedHardware") or "")[:8],
        "verifyCount": int(rec.get("verifyCount") or 0),
        "verifyMismatchCount": int(rec.get("verifyMismatchCount") or 0),
    }



class Handler(BaseHTTPRequestHandler):
    server_version = "wasabiAPI/1.1"
    sys_version = ""

    def __init__(self, *args, **kwargs):
        self._start_time = time.monotonic()
        super().__init__(*args, **kwargs)

    def log_message(self, fmt, *args):
        # 框架 socket 错误日志不在此输出；访问统计走 log_request。
        return

    def log_request(self, code="-", size="-"):
        # 20261215 修复：访问日志补状态码/耗时ms/客户端IP（IP 经回环校验后采信）；不记录口令与请求体
        try:
            elapsed_ms = int((time.monotonic() - self._start_time) * 1000)
        except Exception:
            elapsed_ms = -1
        shown_path = str(self.path or "")
        if shown_path.startswith("/api/cards/file"):
            shown_path = "/api/cards/file"  # 不把一次性下载票据写进日志
        print("%s %s %s code=%s time=%dms ip=%s"
              % (self.command, shown_path, self.request_version, code, elapsed_ms, client_ip(self)),
              flush=True)

    def _send(self, code, payload, head_only=False, extra_headers=None):
        body = json_bytes(payload)
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        req_path = str(getattr(self, "path", "")).split("?", 1)[0]
        cors_origin = _cors_origin(self.headers.get("Origin", ""))
        if self.command in ("GET", "HEAD") and req_path in ("/api/config", "/api/cards", "/api/cards/related", "/api/mobile-version", "/api/mobile-ads", "/api/loader-ad", "/api/screenrec-ad", "/api/3d-ad", "/api/voice-ad", "/api/link-endpoints", "/api/moli-config"):
            if cors_origin:
                self.send_header("Access-Control-Allow-Origin", cors_origin)
                self.send_header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
                self.send_header("Vary", "Origin")
        if req_path in ("/api/unlock/redeem", "/api/unlock/verify", "/api/signin", "/api/invite", "/api/mobile-ad-event", "/api/mobile-ad-postback"):
            # 手机 App 页面跑在本地 WebView，兑换是跨域 POST，只放行白名单 Origin。
            if cors_origin:
                self.send_header("Access-Control-Allow-Origin", cors_origin)
                self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type")
                self.send_header("Access-Control-Max-Age", "600")
                self.send_header("Vary", "Origin")
        for hk, hv in (extra_headers or {}).items():
            if hv:
                self.send_header(hk, hv)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if not head_only:
            self.wfile.write(body)

    def _send_mount(self, code, payload, filename):
        body = json_bytes(payload)
        safe = re.sub(r"[^A-Za-z0-9._-]+", "-", str(filename or "mount"))[:80]
        if not safe.lower().endswith(".json"):
            safe += ".json"
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Disposition", 'attachment; filename="%s"' % safe)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _mount(self, ident, kind, name):
        ident = str(ident or "").strip()[:64]
        kind = str(kind or "").strip()[:16]
        name = str(name or "").strip()[:80]
        if not ident:
            self._send(422, {"error": "missing id"})
            return
        with LOCK:
            if not os.path.exists(CONFIG):
                self._send(404, {"error": "no config yet"})
                return
            try:
                with open(CONFIG, "r", encoding="utf-8") as f:
                    cfg = json.load(f)
            except Exception as exc:
                _log_internal(exc)
                self._send(500, {"error": "internal error"})
                return
        if not self._session_ok():
            reg = cfg.get("registry") if isinstance(cfg, dict) else []
            item = None
            if isinstance(reg, list):
                for x in reg:
                    if isinstance(x, dict) and str(x.get("id") or "") == ident:
                        item = x
                        break
            if is_card_registry_item(item):
                self._send(403, {"ok": False, "error": "card download requires browser ticket"})
                return
        payload, err = mount_util.build_mount_payload(cfg, ident, kind, name)
        if err:
            # 安装包拉取/解析的底层异常细节不回给匿名调用方，只落服务端日志。
            if err.startswith(("读取安装包失败", "解析安装包失败")):
                print("mount package failed: %s" % err, flush=True)
                self._send(422, {"error": "package unavailable", "id": ident})
                return
            self._send(422, {"error": err, "id": ident})
            return
        self._send_mount(200, payload, (str(ident or "mount") + "-mount.json"))

    def _read_json(self, limit):
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = 0
        if n <= 0:
            return None, "empty body"
        if n > limit:
            return None, "body too large"
        try:
            return json.loads(self.rfile.read(n).decode("utf-8")), None
        except Exception as exc:
            return None, "invalid json: %s" % exc

    def _session_ok(self):
        return valid_session(self.headers.get("X-Admin-Token", ""))

    def _visitor_cookie_ok(self):
        cookies = parse_cookie_header(self.headers.get("Cookie", ""))
        return check_visitor_token(cookies.get(VISITOR_COOKIE, ""), self.headers.get("User-Agent", ""))

    def _same_site_referer(self):
        """Referer 指向本站裸域或 www 子域：视为同源浏览器内浏览，兜底放行公开素材资源。"""
        ref = self.headers.get("Referer", "")
        if not ref:
            return False
        try:
            ref_host = urlparse(ref).netloc.split("@")[-1].split(":")[0].lower()
        except Exception:
            return False
        return ref_host in SITE_HOSTS

    def _visitor_cookie_header(self):
        value = make_visitor_token(self.headers.get("User-Agent", ""))
        proto = (self.headers.get("X-Forwarded-Proto", "") or "").split(",")[0].strip().lower()
        host = (self.headers.get("Host", "") or "").split(":")[0].lower()
        secure = proto == "https" or (not proto and host in SITE_HOSTS)
        # 裸域与 www 子域共享同一访客 Cookie；否则在 www 页浏览时，指向裸域的图片/接口会因 host-only Cookie 不跨子域而丢 Cookie，被守卫 403。
        domain_part = "; Domain=.jiemoai.work" if host in SITE_HOSTS else ""
        return "%s=%s; Path=/; Max-Age=%d; HttpOnly; SameSite=Lax%s%s" % (
            VISITOR_COOKIE, value, VISITOR_TTL, "; Secure" if secure else "", domain_part,
        )

    def _card_gate(self):
        """角色卡接口闸门：封禁 IP 拒绝；管理员直通；访客须 Cookie 且限流。"""
        ip = client_ip(self)
        if guard_banned(ip):
            self._send(403, {"ok": False, "error": "blocked"})
            return False
        if self._session_ok():
            return True
        if not self._visitor_cookie_ok():
            guard_record_violation(ip, "cards-no-cookie")
            self._send(403, {"ok": False, "error": "visitor check required", "needVisitor": True})
            return False
        allowed, retry = rate_limit_allow(CARD_API_HITS, ip, CARD_API_WINDOW, CARD_API_LIMIT)
        if not allowed:
            self._send(429, {"ok": False, "error": "too many requests", "retryAfter": retry},
                       extra_headers={"Retry-After": str(retry)})
            return False
        return True

    def _material_gate(self):
        """4K 图片素材接口闸门：封禁 IP 拒绝；管理员直通；访客须 Cookie 且独立限流。"""
        ip = client_ip(self)
        if guard_banned(ip):
            self._send(403, {"ok": False, "error": "blocked"})
            return False
        if self._session_ok():
            return True
        if not self._visitor_cookie_ok():
            mode = (self.headers.get("Sec-Fetch-Mode", "") or "").strip().lower()
            dest = (self.headers.get("Sec-Fetch-Dest", "") or "").strip().lower()
            # 与图片守卫一致：用户直接点开/顶层导航下载允许，脚本直连仍要求访客 Cookie；同源页内浏览兜底放行。
            if not (mode == "navigate" and dest in ("", "document")) and not self._same_site_referer():
                guard_record_violation(ip, "material-no-cookie")
                self._send(403, {"ok": False, "error": "visitor check required", "needVisitor": True})
                return False
        allowed, retry = rate_limit_allow(MATERIAL_HITS, ip, 600, 240)
        if not allowed:
            self._send(429, {"ok": False, "error": "too many requests", "retryAfter": retry},
                       extra_headers={"Retry-After": str(retry)})
            return False
        return True

    def _api_guard(self):
        """nginx auth_request 子请求：只做放行/拒绝，不返回业务数据。"""
        ip = client_ip(self)
        if guard_banned(ip):
            self._send(403, {"ok": False, "error": "blocked"})
            return
        if self._session_ok() or self._visitor_cookie_ok():
            self._send(200, {"ok": True})
            return
        mode = (self.headers.get("Sec-Fetch-Mode", "") or "").strip().lower()
        dest = (self.headers.get("Sec-Fetch-Dest", "") or "").strip().lower()
        # 顶层导航（直接打开 /card/xxx.json 或点击“角色卡文件”）放行，不要求访客 Cookie。
        if mode == "navigate" and dest in ("", "document"):
            self._send(200, {"ok": True, "nav": True})
            return
        # 同源页内浏览（Referer 为本站）兜底放行公开图片/素材资源，避免 Cookie 未带或跨子域丢失时整页裂图。
        if self._same_site_referer():
            self._send(200, {"ok": True, "referer": True})
            return
        guard_record_violation(ip, "guard-deny")
        self._send(401, {"ok": False, "error": "visitor cookie required"})

    def _card_query_values(self, query, key):
        values = []
        for value in query.get(key, []):
            for part in str(value).split(","):
                part = part.strip()
                if part:
                    values.append(part)
        return values

    def _api_cards(self):
        try:
            index = get_card_index()
            index.ensure_fresh()
            query = parse_qs(urlparse(self.path).query)
            raw_ps = (query.get("pageSize") or query.get("limit") or ["24"])[0]
            try:
                page_size = int(raw_ps)
            except (TypeError, ValueError):
                page_size = 24
            if not self._session_ok():
                page_size = min(page_size, CARD_ANON_MAX_PAGE_SIZE)
            result = index.query_cards(
                query=(query.get("q") or query.get("keyword") or [""])[0],
                category=(query.get("category") or query.get("cat") or [""])[0],
                genre=(query.get("genre") or [""])[0],
                tags=self._card_query_values(query, "tag") + self._card_query_values(query, "tags"),
                sort=(query.get("sort") or ["default"])[0],
                page=(query.get("page") or ["1"])[0],
                page_size=page_size,
            )
            if not self._session_ok():
                items = result.get("items") if isinstance(result, dict) else None
                if isinstance(items, list):
                    result = dict(result)
                    result["items"] = [public_card_view(x) for x in items]
            self._send(200, result)
        except Exception as exc:
            _log_internal(exc, "api-cards")
            self._send(503, {"ok": False, "error": "card index unavailable"})

    def _api_card_related(self):
        try:
            index = get_card_index()
            index.ensure_fresh()
            query = parse_qs(urlparse(self.path).query)
            card_id = (query.get("id") or [""])[0]
            limit = (query.get("limit") or ["12"])[0]
            try:
                limit = int(limit)
            except (TypeError, ValueError):
                limit = 12
            if not self._session_ok():
                limit = min(limit, 24)
            result = index.related_cards(card_id, limit=limit)
            if not result.get("ok"):
                self._send(404, result)
                return
            if not self._session_ok():
                items = result.get("items") if isinstance(result, dict) else None
                if isinstance(items, list):
                    result = dict(result)
                    result["items"] = [public_card_view(x) for x in items]
            self._send(200, result)
        except Exception as exc:
            _log_internal(exc, "api-card-related")
            self._send(503, {"ok": False, "error": "card index unavailable"})

    def _api_upload_image(self):
        """后台上传素材展示图（图片素材封面 / 3D 素材预览图，位图）；落公开 /files/images，返回站内相对路径。"""
        if not self._session_ok():
            self._send(401, {"ok": False, "error": "unauthorized"})
            return
        form, err = _parse_multipart(self, IMAGE_UPLOAD_MAX_BYTES + 65536)
        if err:
            self._send(400, {"ok": False, "error": err})
            return
        data = None
        for _filename, payload in form.get("file", []):
            data = payload
            break
        if not data:
            self._send(400, {"ok": False, "error": "file field required"})
            return
        ext = _sniff_image_ext(data)
        if not ext:
            self._send(415, {"ok": False, "error": "only jpg/png/webp/gif allowed"})
            return
        name = time.strftime("img-%Y%m%d-%H%M%S-") + secrets.token_hex(4) + ext
        path, e = _store_file(IMAGES_DIR, name, data, "/files/images",
                              IMAGE_EXTS, IMAGE_UPLOAD_MAX_BYTES, "cover")
        if e:
            self._send(400, {"ok": False, "error": e})
            return
        self._send(200, {"ok": True, "url": path, "bytes": len(data)})


    def _api_upload_ad_image(self):
        """上传桌面图片广告素材；落公开 /files/images/ads，返回 https 绝对地址（桌面客户端免访客 Cookie）。"""
        if not self._session_ok():
            self._send(401, {"ok": False, "error": "unauthorized"})
            return
        form, err = _parse_multipart(self, IMAGE_UPLOAD_MAX_BYTES + 65536)
        if err:
            self._send(400, {"ok": False, "error": err})
            return
        data = None
        for _filename, payload in form.get("file", []):
            data = payload
            break
        if not data:
            self._send(400, {"ok": False, "error": "file field required"})
            return
        ext = _sniff_image_ext(data)
        if not ext:
            self._send(415, {"ok": False, "error": "only jpg/png/webp/gif allowed"})
            return
        name = time.strftime("ad-%Y%m%d-%H%M%S-") + secrets.token_hex(4) + ext
        path, e = _store_file(AD_IMAGES_DIR, name, data, "/files/images/ads",
                              IMAGE_EXTS, IMAGE_UPLOAD_MAX_BYTES, "cover")
        if e:
            self._send(400, {"ok": False, "error": e})
            return
        self._send(200, {"ok": True, "url": "https://jiemoai.work" + path, "path": path, "bytes": len(data)})

    def _api_cards_upload(self):
        """后台多选直传素材展示图（图片封面 / 3D 预览图）；不写 registry，返回路径由前端合并保存。

        素材原文件（含 3D 模型）走百度网盘，不落服务器；本接口只接收公开位图展示图。
        """
        if not self._session_ok():
            self._send(401, {"ok": False, "error": "unauthorized"})
            return
        form, err = _parse_multipart(self, ZIP_UPLOAD_MAX_BYTES)
        if err:
            self._send(400, {"ok": False, "error": err})
            return
        images, skipped = [], []
        for field in ("image", "cover"):
            for filename, data in form.get(field, []):
                path, e = _store_file(IMAGES_DIR, filename, data, "/files/images",
                                       IMAGE_EXTS, IMAGE_UPLOAD_MAX_BYTES, "cover")
                if e:
                    skipped.append({"name": filename, "reason": e})
                else:
                    stem = os.path.splitext(os.path.basename(path))[0]
                    images.append({"name": stem, "url": path})
        self._send(200, {"ok": True, "images": images, "skipped": skipped})

    def _api_cards_import_zip(self):
        """后台 ZIP 批量导入素材展示图：解包落盘公开位图，读 manifest.json 元数据，返回条目清单供前端合并。

        素材原文件（含 3D 模型）走百度网盘，不落服务器；ZIP 内仅接收位图展示图。
        """
        if not self._session_ok():
            self._send(401, {"ok": False, "error": "unauthorized"})
            return
        try:
            n = int(self.headers.get("Content-Length", "0") or "0")
        except ValueError:
            n = 0
        if n <= 0:
            self._send(400, {"ok": False, "error": "empty body"})
            return
        if n > ZIP_UPLOAD_MAX_BYTES:
            self._send(413, {"ok": False, "error": "zip too large"})
            return
        body = self.rfile.read(n)
        entries, skipped = [], []
        try:
            try:
                zf = zipfile.ZipFile(io.BytesIO(body))
            except Exception as exc:
                self._send(400, {"ok": False, "error": "invalid zip: %s" % exc})
                return
            with zf:
                names = zf.namelist()
                if len(names) > ZIP_MAX_ENTRIES:
                    self._send(413, {"ok": False, "error": "too many entries"})
                    return
                total = 0
                manifest = {}
                for info in zf.infolist():
                    if info.is_dir():
                        continue
                    total += info.file_size
                    if total > ZIP_MAX_TOTAL_BYTES:
                        self._send(413, {"ok": False, "error": "zip decompressed too large"})
                        return
                    raw = info.filename.replace("\\", "/")
                    parts = [p for p in raw.split("/") if p and p != "."]
                    if any(p == ".." for p in parts):
                        skipped.append({"name": info.filename, "reason": "path traversal"})
                        continue
                    base = parts[-1] if parts else ""
                    ext = os.path.splitext(base)[1].lower()
                    if base.lower() == "manifest.json":
                        try:
                            m = json.loads(zf.read(info).decode("utf-8"))
                            items = m.get("cards") if isinstance(m, dict) else m
                            if isinstance(items, list):
                                for it in items:
                                    if isinstance(it, dict) and it.get("id"):
                                        manifest[str(it["id"])] = it
                        except Exception:
                            pass
                        continue
                    # 素材原文件（含 3D 模型）走网盘、不落服务器；ZIP 内仅接收公开位图展示图。
                    if ext not in IMAGE_EXTS:
                        skipped.append({"name": base, "reason": "unsupported extension"})
                        continue
                    data = zf.read(info)
                    path, e = _store_file(IMAGES_DIR, base, data, "/files/images",
                                          IMAGE_EXTS, IMAGE_UPLOAD_MAX_BYTES, "cover")
                    if e:
                        skipped.append({"name": base, "reason": e})
                        continue
                    stem = os.path.splitext(base)[0]
                    sid = _safe_upload_name(stem)
                    entries.append({"id": sid, "name": stem, "cover": path,
                                    "category": "", "genre": "", "desc": "", "tags": []})
                for x in entries:
                    m = manifest.get(x["id"]) or next(
                        (v for k, v in manifest.items() if _safe_upload_name(k) == x["id"]), None)
                    if m:
                        x["name"] = str(m.get("name") or x["name"])
                        x["category"] = str(m.get("category") or "")
                        x["genre"] = str(m.get("genre") or "")
                        x["desc"] = str(m.get("desc") or "")
                        x["tags"] = m.get("tags") if isinstance(m.get("tags"), list) else []
                        if m.get("cover"):
                            x["cover"] = str(m["cover"])
            self._send(200, {"ok": True, "entries": entries, "skipped": skipped})
        finally:
            pass

    def _api_card_ticket(self):
        """点击载入/下载时签发短时一次性 PNG 下载票据；需访客 Cookie 且同源浏览器请求。"""
        if not self._card_gate():
            return
        ip = client_ip(self)
        if not self._session_ok() and not should_issue_visitor_cookie(self):
            guard_record_violation(ip, "card-ticket-origin")
            self._send(403, {"ok": False, "error": "visitor check required", "needVisitor": True})
            return
        obj, err = self._read_json(4096)
        if err:
            self._send(400, {"ok": False, "error": err})
            return
        card_id = str((obj or {}).get("id") or "").strip()[:128]
        if not card_id:
            self._send(422, {"ok": False, "error": "missing id"})
            return
        allowed, retry = rate_limit_allow(CARD_TICKET_HITS, ip, CARD_TICKET_WINDOW, CARD_TICKET_LIMIT)
        if not allowed:
            self._send(429, {"ok": False, "error": "too many requests", "retryAfter": retry},
                       extra_headers={"Retry-After": str(retry)})
            return
        try:
            index = get_card_index()
            index.ensure_fresh()
            card = index.get_card(card_id)
        except Exception as exc:
            _log_internal(exc, "api-card-ticket")
            self._send(503, {"ok": False, "error": "card index unavailable"})
            return
        if not card:
            self._send(404, {"ok": False, "error": "not found"})
            return
        if not resolve_card_file(card):
            self._send(404, {"ok": False, "error": "card file unavailable"})
            return
        ticket = issue_card_ticket(card_id, ip)
        self._send(200, {"ok": True, "url": ticket["url"], "expiresIn": ticket["expiresIn"]})

    def _api_card_file(self):
        """凭短时票据读取私密目录中的真卡 PNG（不要求 Cookie，方便 App/浏览器下载）。"""
        query = parse_qs(urlparse(self.path).query)
        card_id = consume_card_ticket(query, client_ip(self))
        if not card_id:
            self._send(403, {"ok": False, "error": "invalid or expired ticket"})
            return
        try:
            index = get_card_index()
            index.ensure_fresh()
            card = index.get_card(card_id)
        except Exception as exc:
            _log_internal(exc, "api-card-file")
            self._send(503, {"ok": False, "error": "card index unavailable"})
            return
        if not card:
            self._send(404, {"ok": False, "error": "not found"})
            return
        file_path = resolve_card_file(card)
        if not file_path:
            self._send(404, {"ok": False, "error": "card file unavailable"})
            return
        try:
            if os.path.getsize(file_path) > MAX_CARD_FILE_BYTES:
                self._send(413, {"ok": False, "error": "card file too large"})
                return
            with open(file_path, "rb") as f:
                data = f.read()
        except Exception as exc:
            _log_internal(exc, "api-card-file-read")
            self._send(500, {"ok": False, "error": "internal error"})
            return
        filename, content_type = card_file_meta(file_path, card)
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Disposition", 'attachment; filename="%s"' % filename)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            self._send(200, {"ok": True, "config": os.path.exists(CONFIG)})
            return
        if path == "/api/guard":
            # 仅由 nginx 内部 auth_request 调用；公网入口已在 nginx 屏蔽。
            self._api_guard()
            return
        if path == "/api/guard/trap":
            # 蜜罐：隐藏链接被脚本跟随即记违规，累计达阈值封禁 IP。
            guard_record_violation(client_ip(self), "honeypot")
            self._send(403, {"ok": False, "error": "forbidden"})
            return
        if path == "/api/mobile-ad-postback":
            ip = client_ip(self)
            if not prune_bucket(AD_POSTBACK_HITS, ip, 600, 120):
                self._send(429, {"ok": False, "error": "too many requests"})
                return
            add_hit(AD_POSTBACK_HITS, ip)
            qs = parse_qs(urlparse(self.path).query, keep_blank_values=True)
            params = {k: (v[0] if v else "") for k, v in qs.items()}
            try:
                code, result = ad_postback_record(params, dict(self.headers))
            except Exception as exc:
                _log_internal(exc, "mobile-ad-postback")
                self._send(500, {"ok": False, "error": "internal error"})
                return
            self._send(code, result)
            return
        if path == "/api/admin/mobile-ad-stats":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            qs = parse_qs(urlparse(self.path).query)
            days = (qs.get("days") or ["7"])[0]
            try:
                self._send(200, ad_stats(days))
            except Exception as exc:
                _log_internal(exc, "mobile-ad-stats")
                self._send(500, {"ok": False, "error": "internal error"})
            return
        if path == "/api/signin-public":
            # 前台首页只展示聚合签到数；不返回设备标识、日活序列或管理明细。
            try:
                stats = signin_stats()
                self._send(200, {
                    "ok": True,
                    "totalSignins": int(stats.get("total", {}).get("signins") or 0),
                    "todaySignin": int(stats.get("today", {}).get("signin") or 0),
                })
            except Exception as exc:
                _log_internal(exc)
                self._send(500, {"ok": False, "error": "internal error"})
            return
        if path == "/api/admin/session-check":
            if not self._session_ok():
                self._send(401, {"ok": False, "error": "unauthorized"})
                return
            self._send(200, {"ok": True})
            return
        if path == "/api/cards":
            if not self._card_gate():
                return
            self._api_cards()
            return
        if path == "/api/cards/related":
            if not self._card_gate():
                return
            self._api_card_related()
            return
        if path == "/api/cards/file":
            self._api_card_file()
            return
        if path == "/api/material/file":
            if not self._material_gate():
                return
            try:
                from material_service import serve_request as serve_material_request
                serve_material_request(self, parse_qs(urlparse(self.path).query, keep_blank_values=True))
            except Exception as exc:
                _log_internal(exc, "api-material-file")
                try:
                    self._send(500, {"ok": False, "error": "internal error"})
                except Exception:
                    pass
            return
        if path == "/api/config":
            with LOCK:
                if not os.path.exists(CONFIG):
                    self._send(404, {"error": "no config yet"})
                    return
                try:
                    with open(CONFIG, "r", encoding="utf-8") as f:
                        cfg = json.load(f)
                except Exception as exc:
                    _log_internal(exc)
                    self._send(500, {"error": "internal error"})
                    return
            if not self._session_ok():
                cfg = public_config_view(cfg)
            else:
                cfg = seed_diyfuye_splash_from_live(cfg)
            ver = config_version()
            extra = {}
            if ver:
                extra["X-Config-Version"] = ver
            if should_issue_visitor_cookie(self):
                extra["Set-Cookie"] = self._visitor_cookie_header()
            self._send(200, cfg, extra_headers=extra or None)
            return
        if path in ("/api/mobile-version", "/api/mobile-ads"):
            with LOCK:
                if not os.path.exists(CONFIG):
                    self._send(404, {"error": "no config yet"})
                    return
                try:
                    with open(CONFIG, "r", encoding="utf-8") as f:
                        cfg = json.load(f)
                except Exception as exc:
                    _log_internal(exc)
                    self._send(500, {"error": "internal error"})
                    return
            if path == "/api/mobile-version":
                apps = normalize_mobile_apps(cfg.get("mobileApps"))
                _prof = mobile_app_profile_from(cfg)
                apps = {k: align_mobile_app_view(v, _prof) for k, v in apps.items()}
                qs = parse_qs(urlparse(self.path).query, keep_blank_values=True)
                app_key = (qs.get("app") or [""])[0].strip().lower()
                body = cfg.get("mobileApp") if isinstance(cfg, dict) else None
                if not isinstance(body, dict):
                    body = {}
                body = align_mobile_app_view(body, _prof)
                if app_key in MOBILE_APP_KEYS:
                    body = apps.get(app_key, body)
                elif app_key:
                    # 未知 appKey 一律返回 null，不回落到主包条目：
                    # 否则副 App 把 appKey 写错就会拿到主包 DIY-AI 的版本号与安装包，
                    # 弹窗写着本 App、下载的却是主包（客户端另有 packageName/appKey 硬校验兜底）。
                    body = None
                self._send(200, {"mobileApp": body, "mobileApps": apps})
                return
            body = normalize_mobile_ads(cfg.get("mobileAds"), for_public=True)
            if not isinstance(body, dict):
                body = {}
            if not ads_master_enabled(cfg):
                body["enabled"] = False
            self._send(200, {"mobileAds": body})
            return
        if path == "/api/moli-config":
            qs = parse_qs(urlparse(self.path).query, keep_blank_values=True)
            app_key = (qs.get("app") or [""])[0].strip().lower()
            if app_key not in MOLI_APP_KEYS:
                self._send(400, {"ok": False, "error": "unknown app"})
                return
            with LOCK:
                cfg = {}
                if os.path.exists(CONFIG):
                    try:
                        with open(CONFIG, "r", encoding="utf-8") as f:
                            cfg = json.load(f)
                    except Exception as exc:
                        _log_internal(exc)
                        self._send(500, {"ok": False, "error": "internal error"})
                        return
            app_cfg = normalize_moli_apps(cfg.get("moliApps") if isinstance(cfg, dict) else None).get(app_key)
            if not ads_master_enabled(cfg):
                app_cfg = moli_splash_off(app_cfg)
            self._send(200, {"ok": True, "app": app_key, "config": app_cfg})
            return
        if path == "/api/loader-ad":
            with LOCK:
                if not os.path.exists(CONFIG):
                    self._send(404, {"error": "no config yet"})
                    return
                try:
                    with open(CONFIG, "r", encoding="utf-8") as f:
                        cfg = json.load(f)
                except Exception as exc:
                    _log_internal(exc)
                    self._send(500, {"error": "internal error"})
                    return
            res = normalize_loader_ads(cfg.get("loaderAds") if isinstance(cfg, dict) else None)
            res["imageBanner"] = image_ad_public(cfg, "loader")
            if not ads_master_enabled(cfg):
                res["enabled"] = False
            self._send(200, res)
            return
        if path == "/api/sync-splash-ad":
            with LOCK:
                cfg = {}
                if os.path.exists(CONFIG):
                    try:
                        with open(CONFIG, "r", encoding="utf-8") as f:
                            cfg = json.load(f)
                    except Exception as exc:
                        _log_internal(exc)
                        self._send(500, {"error": "internal error"})
                        return
            res = normalize_sync_splash_ad(cfg.get("syncSplashAd") if isinstance(cfg, dict) else None)
            if not ads_master_enabled(cfg):
                res["enabled"] = False
            self._send(200, res)
            return
        if path == "/api/3d-ad":
            with LOCK:
                cfg = {}
                if os.path.exists(CONFIG):
                    try:
                        with open(CONFIG, "r", encoding="utf-8") as f:
                            cfg = json.load(f)
                    except Exception as exc:
                        _log_internal(exc)
                        self._send(500, {"error": "internal error"})
                        return
            self._send(200, image_ad_public(cfg, "ad3d"))
            return
        if path == "/api/voice-ad":
            with LOCK:
                cfg = {}
                if os.path.exists(CONFIG):
                    try:
                        with open(CONFIG, "r", encoding="utf-8") as f:
                            cfg = json.load(f)
                    except Exception as exc:
                        _log_internal(exc)
                        self._send(500, {"error": "internal error"})
                        return
            self._send(200, image_ad_public(cfg, "voice"))
            return
        if path == "/api/screenrec-ad":
            with LOCK:
                if not os.path.exists(CONFIG):
                    self._send(404, {"error": "no config yet"})
                    return
                try:
                    with open(CONFIG, "r", encoding="utf-8") as f:
                        cfg = json.load(f)
                except Exception as exc:
                    _log_internal(exc)
                    self._send(500, {"error": "internal error"})
                    return
            res = normalize_screenrec_ads(cfg.get("screenrecAds") if isinstance(cfg, dict) else None)
            banner = image_ad_public(cfg, "screenrec")
            banner["label"] = res.get("label") or "赞助"
            res["imageBanner"] = banner
            if not ads_master_enabled(cfg):
                res["enabled"] = False
            self._send(200, res)
            return
        if path == "/api/link-endpoints":
            with LOCK:
                if not os.path.exists(CONFIG):
                    cfg = {}
                else:
                    try:
                        with open(CONFIG, "r", encoding="utf-8") as f:
                            cfg = json.load(f)
                    except Exception as exc:
                        _log_internal(exc)
                        self._send(500, {"error": "internal error"})
                        return
            self._send(200, normalize_link_endpoints(cfg.get("linkEndpoints") if isinstance(cfg, dict) else None))
            return
        if path == "/api/link-admin-token":
            # 只有已登录站点后台的会话才能取链路管理令牌；不写进任何前端脚本或静态配置。
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            link_token = os.environ.get("WASABI_LINK_ADMIN_TOKEN", "").strip()
            if not link_token:
                self._send(503, {"error": "link admin token not configured"})
                return
            self._send(200, {"ok": True, "token": link_token})
            return
        if path == "/api/backup-link/status":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            primary = primary_link_status()
            backup = backup_status()
            self._send(200, {
                "ok": True,
                "primary": primary,
                "backup": backup,
                "checkedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
            })
            return
        if path == "/api/link/overview":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            self._send(200, link_overview())
            return
        if path == "/api/link/daily":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            qs = parse_qs(urlparse(self.path).query)
            day = (qs.get("day") or [""])[0] or None
            self._send(200, link_daily_snapshot(day))
            return
        if path == "/api/admin/stats":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            self._send(200, admin_stats())
            return
        if path == "/api/invite/admin":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            qs = parse_qs(urlparse(self.path).query, keep_blank_values=True)
            raw_app = (qs.get("app") or [""])[0].strip().lower()
            snap_app = None
            if raw_app and raw_app != "all":
                snap_app = _invite_app_key(raw_app)
                if not snap_app:
                    self._send(400, {"ok": False, "error": "invalid_app", "message": "不支持的应用筛选"})
                    return
            self._send(200, invite_admin_snapshot(snap_app))
            return
        if path == "/api/admin-signin-stats":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            self._send(200, admin_login_stats())
            return
        if path == "/api/signin-stats":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            self._send(200, signin_stats())
            return
        if path == "/api/link-policy":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            result = link_policy_get()
            self._send(200 if result.get("ok") else 502, result)
            return
        if path == "/api/install/queue":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            rows = []
            if os.path.exists(INSTALLS):
                with LOCK:
                    with open(INSTALLS, "r", encoding="utf-8", errors="replace") as f:
                        lines = f.readlines()[-200:]
                for line in lines:
                    try:
                        rows.append(json.loads(line))
                    except Exception:
                        pass
            self._send(200, {"ok": True, "items": rows})
            return
        if path == "/plugins/index.json":
            with LOCK:
                if not os.path.exists(CONFIG):
                    self._send(404, {"error": "no config yet"})
                    return
                try:
                    with open(CONFIG, "r", encoding="utf-8") as f:
                        cfg = json.load(f)
                except Exception as exc:
                    _log_internal(exc)
                    self._send(500, {"error": "internal error"})
                    return
            self._send(200, build_plugins_index(cfg))
            return
        if path == "/api/mount":
            q = parse_qs(urlparse(self.path).query)
            ident = (q.get("id") or [""])[0]
            kind = (q.get("kind") or [""])[0]
            name = (q.get("name") or [""])[0]
            self._mount(ident, kind, name)
            return

        if path == "/api/unlock/codes":
            if not self._session_ok():
                self._send(401, {"error": "bad token"})
                return
            with UNLOCK_LOCK:
                store = unlock_load()
                acts = activations_load()
                act_cids = {str(a.get("cid") or "") for a in (acts.get("activations") or []) if isinstance(a, dict)}
                codes = [c for c in (store.get("codes") or []) if isinstance(c, dict)]
                # 自愈：激活记录写成功但码没删掉的残留码，从库存里清掉，避免再次发放。
                poison = [c for c in codes if unlock_cid(c.get("code")) in act_cids]
                if poison:
                    codes = [c for c in codes if unlock_cid(c.get("code")) not in act_cids]
                    store["codes"] = codes
                    try:
                        unlock_save(store)
                    except Exception as exc:
                        print("poison code cleanup failed: %s" % exc, flush=True)
                views = [unlock_view(c) for c in codes]
                stats = unlock_stats(codes, len(acts.get("activations") or []))
            views.sort(key=lambda x: x.get("createdAt") or "", reverse=True)
            self._send(200, {"ok": True, "codes": views, "stats": stats,
                             "plans": UNLOCK_PLANS})
            return

        if path == "/api/unlock/activations":
            if not self._session_ok():
                self._send(401, {"error": "bad token"})
                return
            q = parse_qs(urlparse(self.path).query)
            keyword = str((q.get("q") or [""])[0]).strip().lower()[:64]
            try:
                limit = int((q.get("limit") or ["50"])[0])
            except Exception:
                limit = 50
            limit = max(1, min(100, limit))
            try:
                offset = int((q.get("offset") or ["0"])[0])
            except Exception:
                offset = 0
            offset = max(0, offset)
            with UNLOCK_LOCK:
                acts = [a for a in (activations_load().get("activations") or []) if isinstance(a, dict)]
                if keyword:
                    acts = [a for a in acts if keyword in " ".join([
                        str(a.get("cid") or ""), str(a.get("deviceId") or ""),
                        str(a.get("hardwareId") or ""), str(a.get("note") or ""),
                        str(a.get("plan") or ""),
                    ]).lower()]
                acts.sort(key=lambda x: x.get("usedAt") or "", reverse=True)
                total = len(acts)
                page = acts[offset:offset + limit]
                views = [activation_view(a) for a in page]
            self._send(200, {"ok": True, "activations": views,
                             "total": total, "offset": offset, "limit": limit})
            return

        self._send(404, {"error": "not found"})

    def do_HEAD(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            self._send(200, {"ok": True, "config": os.path.exists(CONFIG)}, head_only=True)
            return
        if path == "/api/config":
            with LOCK:
                if not os.path.exists(CONFIG):
                    self._send(404, {"error": "no config yet"}, head_only=True)
                    return
                try:
                    with open(CONFIG, "r", encoding="utf-8") as f:
                        cfg = json.load(f)
                except Exception as exc:
                    _log_internal(exc)
                    self._send(500, {"error": "internal error"}, head_only=True)
                    return
            if not self._session_ok():
                cfg = public_config_view(cfg)
            self._send(200, cfg, head_only=True)
            return
        if path == "/plugins/index.json":
            with LOCK:
                if not os.path.exists(CONFIG):
                    self._send(404, {"error": "no config yet"}, head_only=True)
                    return
                try:
                    with open(CONFIG, "r", encoding="utf-8") as f:
                        cfg = json.load(f)
                except Exception as exc:
                    _log_internal(exc)
                    self._send(500, {"error": "internal error"}, head_only=True)
                    return
            self._send(200, build_plugins_index(cfg), head_only=True)
            return
        self._send(404, {"error": "not found"}, head_only=True)
        return

    def do_POST(self):
        path = urlparse(self.path).path
        ip = client_ip(self)

        if path == "/api/mobile-ad-event":
            if not prune_bucket(AD_EVENT_HITS, ip, 60, 240):
                self._send(429, {"ok": False, "error": "too many requests"})
                return
            obj, err = self._read_json(4096)
            if err:
                self._send(400, {"ok": False, "error": err})
                return
            add_hit(AD_EVENT_HITS, ip)
            try:
                result, verr = ad_event_record(obj)
            except Exception as exc:
                _log_internal(exc, "mobile-ad-event")
                self._send(500, {"ok": False, "error": "internal error"})
                return
            if verr:
                self._send(400, {"ok": False, "error": verr})
                return
            self._send(200, result)
            return

        if path == "/api/mobile-ad-postback":
            if not prune_bucket(AD_POSTBACK_HITS, ip, 600, 120):
                self._send(429, {"ok": False, "error": "too many requests"})
                return
            add_hit(AD_POSTBACK_HITS, ip)
            qs = parse_qs(urlparse(self.path).query, keep_blank_values=True)
            params = {k: (v[0] if v else "") for k, v in qs.items()}
            obj, _err = self._read_json(4096)
            if isinstance(obj, dict):
                params.update(obj)
            try:
                code, result = ad_postback_record(params, dict(self.headers))
            except Exception as exc:
                _log_internal(exc, "mobile-ad-postback")
                self._send(500, {"ok": False, "error": "internal error"})
                return
            self._send(code, result)
            return

        if path == "/api/guard/trap":
            guard_record_violation(ip, "honeypot-post")
            self._send(403, {"ok": False, "error": "forbidden"})
            return

        if path == "/api/upload-image":
            self._api_upload_image()
            return
        if path == "/api/upload-ad-image":
            self._api_upload_ad_image()
            return
        if path == "/api/cards/upload":
            self._api_cards_upload()
            return
        if path == "/api/cards/import-zip":
            self._api_cards_import_zip()
            return

        if path == "/api/cards/ticket":
            self._api_card_ticket()
            return

        if path == "/api/login":
            if not prune_bucket(LOGIN_FAILS, ip, 60, 5):
                self._send(429, {"error": "too many attempts, wait a minute"})
                return
            obj, err = self._read_json(4096)
            if err:
                self._send(400, {"error": err})
                return
            password = str((obj or {}).get("password", ""))
            if not hmac.compare_digest(password, ADMIN_PASSWORD):
                add_hit(LOGIN_FAILS, ip)
                self._send(401, {"error": "bad password"})
                return
            LOGIN_FAILS.pop(ip, None)
            admin_login_record(ip)
            token = secrets.token_urlsafe(32)
            now = time.monotonic()
            with SESSION_LOCK:
                SESSIONS[_session_hash(token)] = {"exp": now + SESSION_TTL, "last": now}
            self._send(200, {"ok": True, "token": token, "expiresIn": SESSION_TTL})
            return

        if path == "/api/logout":
            token = self.headers.get("X-Admin-Token", "")
            if not valid_session(token):
                self._send(401, {"error": "bad token"})
                return
            with SESSION_LOCK:
                SESSIONS.pop(_session_hash(token), None)
            self._send(200, {"ok": True})
            return

        if path == "/api/invite":
            if not prune_bucket(INVITE_HITS, ip, 60, 90):
                self._send(429, {"ok": False, "error": "too many requests"})
                return
            obj, err = self._read_json(2048)
            if err:
                self._send(400, {"ok": False, "error": err})
                return
            add_hit(INVITE_HITS, ip)
            act = str((obj or {}).get("action") or "mine").strip().lower()
            app_param = (obj or {}).get("app")
            try:
                if act == "mine":
                    result = invite_mine((obj or {}).get("device"),
                                 (obj or {}).get("freeUntil"),
                                 (obj or {}).get("appliedMs"),
                                 app_param,
                                 (obj or {}).get("hw"))
                elif act in ("activate", "bind"):
                    result = invite_activate((obj or {}).get("device"), (obj or {}).get("code"), app_param, (obj or {}).get("hw"))
                else:
                    result = {"ok": False, "error": "invalid_action"}
            except Exception as exc:
                _log_internal(exc, "invite")
                self._send(500, {"ok": False, "error": "internal error"})
                return
            self._send(200, result)
            return

        if path == "/api/invite/admin/grant":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            obj, err = self._read_json(4096)
            if err:
                self._send(400, {"ok": False, "error": err})
                return
            try:
                code, out = invite_admin_grant(
                    (obj or {}).get("code"), (obj or {}).get("days"), (obj or {}).get("app"))
            except Exception as exc:
                _log_internal(exc, "invite-grant")
                self._send(500, {"ok": False, "error": "internal error"})
                return
            self._send(code, out)
            return

        if path == "/api/signin":
            if not prune_bucket(SIGNIN_HITS, ip, 60, 60):
                self._send(429, {"error": "too many requests"})
                return
            obj, err = self._read_json(2048)
            if err:
                self._send(400, {"error": err})
                return
            add_hit(SIGNIN_HITS, ip)
            obj = obj or {}
            # diyai 版本码放在 v 字段，归一到 version；platform 默认 android。
            platform = _as_text(obj.get("platform"), 16) or "android"
            version = _as_text(obj.get("version") or obj.get("v"), 32)
            result = signin_record(obj.get("device"), bool(obj.get("signin")), obj.get("app"), platform, version)
            self._send(200 if result.get("ok") else 422, result)
            return

        if path == "/api/config":
            if not self._session_ok():
                self._send(401, {"error": "bad token"})
                return
            obj, err = self._read_json(MAX_CONFIG_BYTES)
            if err:
                self._send(400, {"error": err})
                return
            verr = validate_config(obj)
            if verr:
                self._send(400, {"error": "invalid config", "detail": verr})
                return
            # 版本比较和写入必须在同一把锁里：否则两个后台同时带着同一版本号提交，
            # 都能通过检查，后写的把先写的覆盖掉。
            with LOCK:
                # 读盘上现有 mobileAds 做合并：空 id 沿用线上值，非法 id 回 400 不落盘
                old_ads = {}
                old_moli = {}
                old_mapps = {}
                old_imageads = None
                old_admaster = None
                old_syncsplash = None
                if os.path.exists(CONFIG):
                    try:
                        with open(CONFIG, "r", encoding="utf-8") as f:
                            old_cfg = json.load(f)
                        if isinstance(old_cfg, dict) and isinstance(old_cfg.get("mobileAds"), dict):
                            old_ads = old_cfg["mobileAds"]
                        if isinstance(old_cfg, dict) and isinstance(old_cfg.get("moliApps"), dict):
                            old_moli = old_cfg["moliApps"]
                        if isinstance(old_cfg, dict) and isinstance(old_cfg.get("mobileApps"), dict):
                            old_mapps = old_cfg["mobileApps"]
                        if isinstance(old_cfg, dict):
                            old_imageads = old_cfg.get("imageAds")
                            old_admaster = old_cfg.get("adMaster")
                            old_syncsplash = old_cfg.get("syncSplashAd")
                    except Exception as exc:
                        print("read existing mobileAds failed: %s" % exc, flush=True)
                if isinstance(obj.get("moliApps"), dict):
                    obj["moliApps"] = merge_moli_apps(old_moli, obj["moliApps"])
                elif old_moli:
                    obj["moliApps"] = normalize_moli_apps(old_moli)
                if isinstance(obj.get("mobileApps"), dict):
                    obj["mobileApps"] = normalize_mobile_apps(obj["mobileApps"])
                elif old_mapps:
                    obj["mobileApps"] = normalize_mobile_apps(old_mapps)
                if isinstance(obj.get("imageAds"), dict):
                    obj["imageAds"] = merge_image_ads(old_imageads, obj["imageAds"])
                elif old_imageads is not None:
                    obj["imageAds"] = normalize_image_ads(old_imageads)
                if isinstance(obj.get("adMaster"), dict):
                    obj["adMaster"] = normalize_ad_master(obj["adMaster"])
                elif old_admaster is not None:
                    obj["adMaster"] = normalize_ad_master(old_admaster)
                if isinstance(obj.get("syncSplashAd"), dict):
                    obj["syncSplashAd"] = merge_sync_splash_ad(old_syncsplash, obj["syncSplashAd"])
                elif old_syncsplash is not None:
                    obj["syncSplashAd"] = normalize_sync_splash_ad(old_syncsplash)
                if isinstance(obj.get("mobileAds"), dict):
                    merged, merr = merge_mobile_ads(old_ads, obj["mobileAds"])
                    if merr:
                        self._send(400, {"error": "invalid mobileAds", "detail": merr})
                        return
                    old_version = normalize_mobile_ads(old_ads).get("version") or 1
                    merged["version"] = max(1, old_version) + 1
                    tz8 = datetime.timezone(datetime.timedelta(hours=8))
                    merged["updatedAt"] = datetime.datetime.now(tz8).isoformat(timespec="seconds")
                    # 合规文案字段不随合并重置，沿用线上值
                    merged["disclosure"] = old_ads.get("disclosure") if isinstance(old_ads.get("disclosure"), list) else []
                    merged["consentVersion"] = old_ads.get("consentVersion")
                    merged["disclosureEffective"] = old_ads.get("disclosureEffective") or ""
                    obj["mobileAds"] = normalize_mobile_ads(merged)
                current = config_version()
                base = (self.headers.get("X-Config-Version") or "").strip().strip('"')
                if current and not base:
                    # 旧页面/裸 curl 没有版本号时不允许盲写，否则会覆盖别人刚发布的配置。
                    self._send(428, {"error": "config version required", "version": current})
                    return
                if base and current and base != current:
                    self._send(409, {"error": "config changed", "version": current})
                    return
                ensure_dir()
                if os.path.exists(CONFIG):
                    os.replace(CONFIG, CONFIG + ".bak")
                tmp = CONFIG + ".tmp"
                with open(tmp, "w", encoding="utf-8") as f:
                    json.dump(obj, f, ensure_ascii=False, indent=1)
                os.replace(tmp, CONFIG)
                # DIY副业：作者 / 合规 / 两页 / 开屏 SDK 由站点后台统一维护，写完站点配置就同步给 App
                export_diyfuye_config(obj)
                try:
                    ep = normalize_link_endpoints(obj.get("linkEndpoints") if isinstance(obj, dict) else None)
                    os.makedirs(LINK_DATA, exist_ok=True)
                    ep_path = os.path.join(LINK_DATA, "endpoints.json")
                    ep_tmp = ep_path + ".tmp"
                    with open(ep_tmp, "w", encoding="utf-8") as f:
                        json.dump(ep, f, ensure_ascii=False, indent=1)
                    os.replace(ep_tmp, ep_path)
                except Exception as exc:
                    print("endpoints.json write failed: %s" % exc, flush=True)
                newver = config_version()
                schedule_card_index_sync(obj)
            self._send(200, {"ok": True, "bytes": len(json_bytes(obj))},
                       extra_headers={"X-Config-Version": newver} if newver else None)
            return

        if path == "/api/backup-link/control":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            obj, err = self._read_json(4096)
            if err:
                self._send(400, {"error": err})
                return
            action = str(obj.get("action") or "").strip().lower() if isinstance(obj, dict) else ""
            if action not in ("start", "stop", "restart", "logs"):
                self._send(400, {"error": "action must be start/stop/restart/logs"})
                return
            result = backup_control(action)
            code = 200 if result.get("ok") else 502
            self._send(code, result)
            return

        if path == "/api/link/server-control":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            obj, err = self._read_json(4096)
            if err:
                self._send(400, {"error": err})
                return
            target = str(obj.get("target") or "").strip().lower()
            action = str(obj.get("action") or "").strip().lower()
            if target not in ("primary", "backup") or action not in ("start", "stop", "restart"):
                self._send(400, {"error": "target must be primary/backup; action must be start/stop/restart"})
                return
            result = control_link_server(target, action)
            self._send(200 if result.get("ok") else 502, result)
            return

        if path == "/api/link/room-close":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            obj, err = self._read_json(4096)
            if err:
                self._send(400, {"error": err})
                return
            target = str(obj.get("target") or "").strip().lower()
            room = str(obj.get("room") or "").strip().upper()
            if target not in ("primary", "backup") or not LINK_ROOM_RE.match(room):
                self._send(400, {"error": "target must be primary/backup; room must be 4-16 uppercase letters/digits"})
                return
            try:
                seconds = max(10, min(3600, int(obj.get("seconds") or 120)))
            except Exception:
                seconds = 120
            result = close_link_room(target, room, seconds)
            self._send(200 if result.get("ok") else 502, result)
            return

        if path == "/api/link-policy":
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            obj, err = self._read_json(4096)
            if err:
                self._send(400, {"error": err})
                return
            result = link_policy_set(obj)
            self._send(200 if result.get("ok") else 502, result)
            return

        if path == "/api/install":
            # 在线安装会改本机，必须管理员会话 + 服务端按 id 查表；不再接受匿名 cmd。
            if not self._session_ok():
                self._send(401, {"error": "unauthorized"})
                return
            if not prune_bucket(INSTALL_HITS, ip, 60, 30):
                self._send(429, {"error": "too many install requests"})
                return
            obj, err = self._read_json(MAX_INSTALL_BYTES)
            if err:
                self._send(400, {"error": err})
                return
            if not isinstance(obj, dict) or not obj.get("id"):
                self._send(400, {"error": "invalid install request"})
                return
            item = find_registry_item(obj.get("id"))
            if not item:
                self._send(404, {"error": "unknown component id"})
                return
            kind = str(item.get("installType") or item.get("kind") or "")[:20]
            cmd = str(item.get("cmd") or "").strip()[:2000]
            if kind not in ("cmd", "dsh") or not cmd:
                self._send(400, {"error": "component is not an installable command"})
                return
            rec = {
                "id": str(item.get("id"))[:120],
                "name": str(item.get("name", ""))[:160],
                "kind": kind,
                "cmd": cmd,
                "target": "wasabi-agent",
                "status": "queued",
                "ts": datetime.datetime.now().isoformat(timespec="seconds"),
            }
            with LOCK:
                ensure_dir()
                with open(INSTALLS, "a", encoding="utf-8") as f:
                    f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            add_hit(INSTALL_HITS, ip)
            self._send(200, {"ok": True, "queued": True, "requestId": secrets.token_hex(6)})
            return

        if path == "/api/unlock/codes":
            if not self._session_ok():
                self._send(401, {"error": "bad token"})
                return
            obj, err = self._read_json(8192)
            if err:
                self._send(400, {"error": err})
                return
            plan = str((obj or {}).get("plan") or "month").strip().lower()
            if plan not in UNLOCK_PLANS:
                self._send(400, {"error": "unknown plan"})
                return
            raw_count = (obj or {}).get("count")
            if raw_count in (None, ""):
                count = 1
            else:
                try:
                    count = int(raw_count)
                except Exception:
                    self._send(400, {"error": "count must be an integer"})
                    return
                if count < 1 or count > 50:
                    self._send(400, {"error": "count must be between 1 and 50"})
                    return
            raw_note = str((obj or {}).get("note") or "").strip()
            if len(raw_note) > 120:
                self._send(400, {"error": "note must be at most 120 characters"})
                return
            note = raw_note
            now = unlock_now_iso()
            with UNLOCK_LOCK:
                store = unlock_load()
                acts = activations_load()
                taken = set()
                for rec in store.get("codes") or []:
                    if isinstance(rec, dict):
                        taken.add(normalize_unlock_code(rec.get("code")))
                activated_cids = {str(a.get("cid") or "") for a in (acts.get("activations") or []) if isinstance(a, dict)}
                made = []
                for _ in range(count):
                    code = new_unlock_code(taken)
                    # 不只看当前码库，也要避开激活库哈希：否则新码可能一出生就被判定为已销毁。
                    while unlock_cid(code) in activated_cids:
                        code = new_unlock_code(taken)
                    taken.add(code)
                    rec = {
                        "code": code,
                        "plan": plan,
                        "status": "unused",
                        "note": note,
                        "createdAt": now,
                        "createdBy": "admin",
                        "usedAt": "",
                        "usedDevice": "",
                        "usedIp": "",
                        "revokedAt": "",
                        "redeemCount": 0,
                    }
                    store.setdefault("codes", []).append(rec)
                    made.append(unlock_view(rec))
                unlock_save(store)
            self._send(200, {"ok": True, "created": made,
                             "label": UNLOCK_PLANS[plan]["label"],
                             "days": UNLOCK_PLANS[plan]["days"]})
            return

        if path in ("/api/unlock/codes/revoke", "/api/unlock/codes/delete"):
            if not self._session_ok():
                self._send(401, {"error": "bad token"})
                return
            obj, err = self._read_json(4096)
            if err:
                self._send(400, {"error": err})
                return
            code = normalize_unlock_code((obj or {}).get("code"))
            if not code:
                self._send(400, {"error": "code required"})
                return
            with UNLOCK_LOCK:
                store = unlock_load()
                idx, rec = unlock_find(store, code)
                if rec is None:
                    self._send(404, {"error": "code not found"})
                    return
                if path.endswith("/revoke"):
                    if str(rec.get("status")) == "used":
                        self._send(409, {"error": "code already used", "code": code})
                        return
                    rec["status"] = "revoked"
                    rec["revokedAt"] = unlock_now_iso()
                    store["codes"][idx] = rec
                    unlock_save(store)
                    self._send(200, {"ok": True, "code": code, "status": "revoked"})
                    return
                store["codes"].pop(idx)
                unlock_save(store)
            self._send(200, {"ok": True, "code": code, "deleted": True})
            return

        if path == "/api/unlock/redeem":
            ip = client_ip(self)
            if not prune_bucket(REDEEM_HITS, ip, 600, 12):
                self._send(429, {"ok": False, "error": "too_many",
                                 "message": "尝试次数过多，请 10 分钟后再试"})
                return
            add_hit(REDEEM_HITS, ip)
            obj, err = self._read_json(4096)
            if err:
                self._send(400, {"ok": False, "error": err, "message": "请求格式不对"})
                return
            code = normalize_unlock_code((obj or {}).get("code"))
            device = str((obj or {}).get("deviceId") or "").strip()[:64]
            hardware = str((obj or {}).get("hardwareId") or "").strip()[:96]
            legacy_hardware = str((obj or {}).get("legacyHardwareId") or "").strip()[:96]
            if not re.fullmatch(r"[A-Za-z0-9+/=_-]{0,96}", hardware or ""):
                hardware = ""
            if not re.fullmatch(r"[A-Za-z0-9+/=_-]{0,96}", legacy_hardware or ""):
                legacy_hardware = ""
            restore_requested = bool((obj or {}).get("restore"))
            if not code:
                self._send(400, {"ok": False, "error": "code_required",
                                 "message": "请填写解锁码"})
                return
            payload = None
            with UNLOCK_LOCK:
                acts = activations_load()
                act = activation_find(acts, code)
                store = unlock_load()
                idx, rec = unlock_find(store, code)
                if act is not None:
                    # 自愈：激活记录已落盘但码没删掉的历史残留，先把码清掉。
                    if rec is not None and idx >= 0:
                        try:
                            store["codes"].pop(idx)
                            unlock_save(store)
                        except Exception as exc:
                            print("poison code cleanup failed: %s" % exc, flush=True)
                    aplan = str(act.get("plan") or "month")
                    ameta = UNLOCK_PLANS.get(aplan) or UNLOCK_PLANS["month"]
                    same_device = bool(device) and str(act.get("deviceId") or "") == device
                    hardware_match = activation_hardware_match(act, hardware, legacy_hardware)
                    remain_days, expire_at, expired = activation_remaining(act)
                    dev_expire = activation_device_expire(acts, device, hardware, legacy_hardware)
                    if dev_expire == -1:
                        dev_days, dev_expire_at, dev_expired = 0, 0, False
                    elif dev_expire > 0:
                        dev_days, dev_expire_at, dev_expired = remaining_from_expire(dev_expire)
                    else:
                        dev_days, dev_expire_at, dev_expired = 0, 0, False
                    device_active = (dev_expire == -1) or (dev_expire > 0 and not dev_expired)
                    if expired and not device_active:
                        payload = (410, {"ok": False, "destroyed": True, "applied": False,
                                         "error": "expired", "reason": "expired",
                                         "plan": aplan, "days": 0, "expireAt": expire_at,
                                         "label": ameta["label"], "code": code,
                                         "message": "这个解锁码的免费时长已经到期"})
                    elif restore_requested and same_device and hardware_match:
                        # 新客户端重试/恢复：只回本机剩余权益，不重复叠加。
                        act["replayCount"] = int(act.get("replayCount") or 0) + 1
                        act["lastReplayAt"] = unlock_now_iso()
                        act["restoreCount"] = int(act.get("restoreCount") or 0) + 1
                        activation_rebind(act, hardware, legacy_hardware)
                        try:
                            activations_save(acts)
                        except Exception:
                            pass
                        if dev_expire == -1:
                            restore_plan, restore_days, restore_expire = "forever", 0, 0
                        else:
                            restore_plan = aplan
                            restore_days = dev_days if dev_expire > 0 else remain_days
                            restore_expire = dev_expire_at if dev_expire > 0 else expire_at
                        restore_meta = UNLOCK_PLANS.get(restore_plan) or UNLOCK_PLANS["month"]
                        payload = (200, {"ok": True, "applied": False, "restored": True,
                                         "destroyed": True, "restore": True,
                                         "error": "restored", "plan": restore_plan,
                                         "days": restore_days, "expireAt": restore_expire,
                                         "label": restore_meta["label"], "code": code,
                                         "activationId": str(act.get("activationId") or ""),
                                         "hardwareBound": bool(act.get("hardwareId")),
                                         "message": "这个码已使用并销毁，已恢复本机剩余时长"})
                    elif same_device and hardware_match:
                        # 1.0.62 及以前不传 restore，保持原来的 410 语义。
                        payload = (410, {"ok": False, "destroyed": True, "applied": False,
                                         "error": "destroyed", "plan": aplan, "days": 0,
                                         "expireAt": expire_at, "label": ameta["label"],
                                         "code": code,
                                         "message": "这个解锁码已经使用并销毁，不能再次兑换"})
                    elif same_device and not hardware_match:
                        payload = (409, {"ok": False, "error": "other_device",
                                         "message": "这个解锁码已经绑定了另一台设备",
                                         "destroyed": True})
                    else:
                        payload = (409, {"ok": False, "error": "used",
                                         "message": "这个解锁码已经被其他设备使用并销毁"})
                elif rec is None:
                    payload = (404, {"ok": False, "error": "not_found",
                                     "message": "解锁码不存在，请检查是否输错"})
                else:
                    state = str(rec.get("status") or "unused")
                    plan = str(rec.get("plan") or "month")
                    meta = UNLOCK_PLANS.get(plan) or UNLOCK_PLANS["month"]
                    if state == "revoked":
                        payload = (403, {"ok": False, "error": "revoked",
                                         "message": "这个解锁码已作废"})
                    elif state == "used":
                        # 兜底：历史 used 记录若还没迁移，也一律按已销毁处理，绝不二次发放
                        payload = (410, {"ok": False, "destroyed": True, "applied": False,
                                         "error": "destroyed", "plan": plan, "days": 0,
                                         "label": meta["label"], "code": code,
                                         "message": "这个解锁码已经使用并销毁，不能再次兑换"})
                    else:
                        now_iso = unlock_now_iso()
                        now_ms = int(time.time() * 1000)
                        days = int(meta["days"] or 0)
                        prior = activation_device_expire(acts, device, hardware, legacy_hardware)
                        if plan == "forever" or days <= 0 or prior == -1:
                            expire_at = 0
                        else:
                            expire_at = max(now_ms, prior or now_ms) + days * 86400000
                        new_act = {
                            "cid": unlock_cid(code),
                            "activationId": secrets.token_hex(8),
                            "plan": plan,
                            "label": meta["label"],
                            "days": days,
                            "expireAt": expire_at,
                            "deviceId": device,
                            "hardwareId": hardware,
                            "legacyHardwareId": legacy_hardware,
                            "usedAt": now_iso,
                            "usedIp": ip,
                            "source": "redeem",
                            "note": str(rec.get("note") or ""),
                            "createdAt": str(rec.get("createdAt") or ""),
                            "redeemCount": 1,
                            "verifyCount": 0,
                            "verifyMismatchCount": 0,
                            "replayCount": 0,
                            "restoreCount": 0,
                        }
                        acts.setdefault("activations", []).append(new_act)
                        try:
                            # 先落激活记录，再删码：任何一步失败都不会让码被第二次兑换
                            activations_save(acts)
                        except Exception as exc:
                            print("activation save failed: %s" % exc, flush=True)
                            payload = (503, {"ok": False, "error": "store_busy",
                                             "message": "服务器正忙，请稍后再试"})
                        else:
                            try:
                                if idx >= 0:
                                    store["codes"].pop(idx)
                                unlock_save(store)
                            except Exception as exc:
                                print("code delete failed: %s" % exc, flush=True)
                            payload = (200, {"ok": True, "applied": True, "destroyed": True,
                                             "restored": False, "plan": plan,
                                             "label": meta["label"], "days": days,
                                             "expireAt": expire_at, "code": code,
                                             "activationId": new_act["activationId"],
                                             "hardwareBound": bool(hardware)})
            self._send(payload[0], payload[1])
            return

        if path == "/api/unlock/verify":
            ip = client_ip(self)
            if not prune_bucket(VERIFY_HITS, ip, 600, 240):
                self._send(429, {"ok": False, "error": "too_many",
                                 "message": "校验太频繁，请稍后再试"})
                return
            add_hit(VERIFY_HITS, ip)
            obj, err = self._read_json(4096)
            if err:
                self._send(400, {"ok": False, "error": err, "message": "请求格式不对"})
                return
            code = normalize_unlock_code((obj or {}).get("code"))
            device = str((obj or {}).get("deviceId") or "").strip()[:64]
            hardware = str((obj or {}).get("hardwareId") or "").strip()[:96]
            legacy_hardware = str((obj or {}).get("legacyHardwareId") or "").strip()[:96]
            if not re.fullmatch(r"[A-Za-z0-9+/=_-]{0,96}", hardware or ""):
                hardware = ""
            if not re.fullmatch(r"[A-Za-z0-9+/=_-]{0,96}", legacy_hardware or ""):
                legacy_hardware = ""
            if not code:
                self._send(400, {"ok": False, "error": "code_required",
                                 "message": "请提供解锁码"})
                return
            payload = None
            with UNLOCK_LOCK:
                acts = activations_load()
                act = activation_find(acts, code)
                if act is None:
                    # 给已知但未生效的码明确语义；不存在的码仍 404，客户端据此清本地激活。
                    store = unlock_load()
                    _idx, rec = unlock_find(store, code)
                    if rec is None:
                        payload = (404, {"ok": False, "valid": False, "error": "not_found",
                                         "reason": "not_found", "expireAt": 0,
                                         "message": "解锁码不存在或已销毁"})
                    else:
                        state = str(rec.get("status") or "unused")
                        plan = str(rec.get("plan") or "month")
                        meta = UNLOCK_PLANS.get(plan) or UNLOCK_PLANS["month"]
                        if state == "revoked":
                            reason, message = "revoked", "这个解锁码已作废"
                        elif state == "used":
                            reason, message = "destroyed", "这个解锁码已经使用并销毁"
                        else:
                            reason, message = "unused", "这个解锁码还没有兑换"
                        payload = (200, {"ok": True, "valid": False, "reason": reason,
                                         "error": reason, "plan": plan,
                                         "label": meta["label"], "days": 0,
                                         "expireAt": 0, "message": message})
                else:
                    plan = str(act.get("plan") or "month")
                    meta = UNLOCK_PLANS.get(plan) or UNLOCK_PLANS["month"]
                    remain_days, expire_at, expired = activation_remaining(act)
                    bound_match = activation_hardware_match(act, hardware, legacy_hardware)
                    if not bound_match:
                        act["verifyMismatchCount"] = int(act.get("verifyMismatchCount") or 0) + 1
                        act["lastMismatchAt"] = unlock_now_iso()
                        act["lastMismatchDevice"] = device
                        try:
                            activations_save(acts)
                        except Exception:
                            pass
                        payload = (200, {"ok": True, "valid": False, "reason": "other_device",
                                         "code": code, "plan": plan, "label": meta["label"],
                                         "days": 0, "expireAt": expire_at,
                                         "message": "这个解锁码已经在另一台设备上激活，本机不再生效"})
                    else:
                        # 同机可能叠了多张卡；校验返回本机最长剩余，避免把年卡显示压回月卡。
                        dev_expire = activation_device_expire(acts, device, hardware, legacy_hardware)
                        if dev_expire == -1:
                            plan = "forever"
                            meta = UNLOCK_PLANS["forever"]
                            remain_days, expire_at, expired = 0, 0, False
                        elif dev_expire > 0:
                            remain_days, expire_at, expired = remaining_from_expire(dev_expire)
                        if expired:
                            payload = (200, {"ok": True, "valid": False, "reason": "expired",
                                             "error": "expired", "plan": plan,
                                             "label": meta["label"], "days": 0,
                                             "expireAt": expire_at,
                                             "message": "这个解锁码的免费时长已经到期"})
                        else:
                            act["verifyCount"] = int(act.get("verifyCount") or 0) + 1
                            act["lastVerifyAt"] = unlock_now_iso()
                            activation_rebind(act, hardware, legacy_hardware)
                            try:
                                activations_save(acts)
                            except Exception:
                                pass
                            payload = (200, {"ok": True, "valid": True, "reason": "ok",
                                             "code": code, "plan": plan,
                                             "label": meta["label"],
                                             "days": remain_days, "expireAt": expire_at,
                                             "activationId": str(act.get("activationId") or ""),
                                             "usedAt": str(act.get("usedAt") or "")})
            self._send(payload[0], payload[1])
            return

        self._send(404, {"error": "not found"})

    def do_OPTIONS(self):
        path = urlparse(self.path).path
        self.send_response(204)
        self.send_header("Allow", "GET,POST,OPTIONS")
        cors_origin = _cors_origin(self.headers.get("Origin", ""))
        if path in ("/api/unlock/redeem", "/api/unlock/verify", "/api/signin", "/api/invite", "/api/mobile-ad-event", "/api/mobile-ad-postback"):
            if cors_origin:
                self.send_header("Access-Control-Allow-Origin", cors_origin)
                self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type")
                self.send_header("Access-Control-Max-Age", "600")
                self.send_header("Vary", "Origin")
        self.end_headers()


if __name__ == "__main__":
    if not ADMIN_PASSWORD:
        raise SystemExit("WASABI_ADMIN_PASSWORD must be set; refusing to start with an empty admin password")
    ensure_dir()
    threading.Thread(target=sweep_sessions, daemon=True).start()
    ThreadingHTTPServer(("127.0.0.1", 3001), Handler).serve_forever()
