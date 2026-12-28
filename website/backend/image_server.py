#!/usr/bin/env python3
"""Wasabi site image upload service.

POST /api/upload-image  multipart/form-data, field "file", header X-Admin-Token
GET  /api/upload-image  health check
"""
import json
import os
import secrets
import time
import urllib.request
from email.parser import BytesParser
from email.policy import default
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 3004
# 20261215 修复：上传根目录可由 env 覆盖，默认保持原路径（零行为变化）
BASE_DIR = os.environ.get("WASABI_IMAGE_ROOT", "/var/www/wasabi/files/images").strip() or "/var/www/wasabi/files/images"
IMAGE_MAX_BYTES = 8 * 1024 * 1024
ASSET_MAX_BYTES = 16 * 1024 * 1024
MAIN_API = "http://127.0.0.1:3001/api/admin/session-check"
# 资产白名单：脚本类（js/py/sh）一律不接收；压缩包/安装包/配置按扩展名 + 魔数双重校验。
ASSET_EXTS = {"apk", "zip", "mod", "7z", "rar", "tar", "gz", "tgz", "json", "wasabi", "bin"}


def _env_int(name, default):
    try:
        return int(os.environ.get(name, "") or default)
    except (TypeError, ValueError):
        return default


# 20261215 修复：保守配额（默认 0 = 不启用）；超阈值只记 WARNING 日志，不删除任何文件
IMAGE_MAX_MB = _env_int("WASABI_IMAGE_MAX_MB", 0)
IMAGE_MAX_FILES = _env_int("WASABI_IMAGE_MAX_FILES", 0)


def _file_mode():
    # 20261215 修复：落地权限可由 env 覆盖，默认 0o644；解析失败回退默认
    raw = os.environ.get("WASABI_IMAGE_FILE_MODE", "").strip()
    if not raw:
        return 0o644
    try:
        return int(raw, 8)
    except ValueError:
        return 0o644


def _quota_warning():
    """新写入成功后扫描目录总大小/文件数；超阈值仅记 WARNING，不删文件。未启用直接返回。"""
    if IMAGE_MAX_MB <= 0 and IMAGE_MAX_FILES <= 0:
        return
    total = 0
    count = 0
    try:
        for entry in os.scandir(BASE_DIR):
            if entry.is_file(follow_symlinks=False):
                count += 1
                try:
                    total += entry.stat(follow_symlinks=False).st_size
                except OSError:
                    pass
    except OSError as exc:
        print("WARNING: image quota scan failed: %s" % exc, flush=True)
        return
    over_mb = IMAGE_MAX_MB > 0 and total > IMAGE_MAX_MB * 1024 * 1024
    over_files = IMAGE_MAX_FILES > 0 and count > IMAGE_MAX_FILES
    if over_mb or over_files:
        print("WARNING: image storage quota exceeded: files=%d bytes=%d limitMB=%d limitFiles=%d"
              % (count, total, IMAGE_MAX_MB, IMAGE_MAX_FILES), flush=True)

# 20261215 修复：CORS 白名单（env WASABI_CORS_ORIGINS 可覆盖）；无 Origin（原生直连）不返回 ACAO 头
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


def admin_token_ok(token):
    if not token:
        return False
    req = urllib.request.Request(MAIN_API, headers={"X-Admin-Token": token})
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return 200 <= resp.status < 300
    except Exception:
        return False


def sniff_ext(data):
    if data[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if data[:8].startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return ".gif"
    return None


def archive_magic_ok(ext, data):
    """压缩包按魔数复核；无法用魔数判定的类型（tar/mod/apk/bin/wasabi）不在此硬拦。"""
    if ext == "zip":
        return data[:2] == b"PK"
    if ext == "7z":
        return data[:6] == b"\x37\x7a\xbc\xaf\x27\x1c"
    if ext in ("gz", "tgz"):
        return data[:2] == b"\x1f\x8b"
    if ext == "rar":
        return data[:4] == b"Rar!"
    return True


def json_payload_ok(data):
    try:
        json.loads(data.decode("utf-8"))
        return True
    except Exception:
        return False


class Handler(BaseHTTPRequestHandler):
    server_version = "WasabiImage/1.0"

    def log_message(self, fmt, *args):
        return

    def _json(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        origin = _cors_origin(self.headers.get("Origin", ""))
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Headers", "X-Admin-Token, Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._json(204, {})

    def do_GET(self):
        if self.path.split("?")[0] == "/api/upload-image":
            self._json(200, {"ok": True, "service": "wasabi-image", "limitMB": 8, "assetLimitMB": 16})
        else:
            self._json(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        if self.path.split("?")[0] not in ("/api/upload-image", "/api/upload-asset"):
            self._json(404, {"ok": False, "error": "not found"})
            return

        token = self.headers.get("X-Admin-Token", "")
        if not admin_token_ok(token):
            self._json(401, {"ok": False, "error": "admin token invalid"})
            return

        ctype = self.headers.get("Content-Type", "")
        if "multipart/form-data" not in ctype.lower():
            self._json(400, {"ok": False, "error": "multipart/form-data required"})
            return

        try:
            asset = self.path.split("?")[0] == "/api/upload-asset"
            cap = ASSET_MAX_BYTES if asset else IMAGE_MAX_BYTES
            content_length = int(self.headers.get("Content-Length", "0") or "0")
            if content_length <= 0 or content_length > cap + 1024 * 1024:
                self._json(413, {"ok": False, "error": "multipart body too large"})
                return
            body = self.rfile.read(content_length)
            message = BytesParser(policy=default).parsebytes(
                b"Content-Type: " + ctype.encode("utf-8") + b"\r\nMIME-Version: 1.0\r\n\r\n" + body
            )
            field = None
            filename = ""
            for part in message.iter_parts():
                if part.get_param("name", header="content-disposition") == "file":
                    field = part
                    filename = part.get_filename() or ""
                    break
            if field is None:
                self._json(400, {"ok": False, "error": "file field required"})
                return

            data = field.get_payload(decode=True) or b""
            if len(data) > cap:
                self._json(413, {"ok": False, "error": "file larger than %dMB" % (cap // (1024 * 1024))})
                return
            if not data:
                self._json(400, {"ok": False, "error": "empty file"})
                return

            raw_ext = os.path.splitext(filename)[1].lower().lstrip(".")
            if asset:
                if raw_ext not in ASSET_EXTS:
                    self._json(415, {"ok": False, "error": "asset type not allowed"})
                    return
                ext = raw_ext
                if ext == "json" and not json_payload_ok(data):
                    self._json(415, {"ok": False, "error": "invalid json asset"})
                    return
                if not archive_magic_ok(ext, data):
                    self._json(415, {"ok": False, "error": "bad archive magic"})
                    return
            else:
                ext = sniff_ext(data)
                if not ext:
                    self._json(415, {"ok": False, "error": "only jpg/png/webp/gif allowed"})
                    return

            os.makedirs(BASE_DIR, exist_ok=True)
            suffix = ext if ext.startswith(".") else "." + ext
            name = time.strftime(("asset-" if asset else "img-") + "%Y%m%d-%H%M%S") + "-" + secrets.token_hex(4) + suffix
            path = os.path.join(BASE_DIR, name)
            with open(path, "wb") as f:
                f.write(data)
            os.chmod(path, _file_mode())
            _quota_warning()

            self._json(200, {
                "ok": True,
                "url": "/files/images/" + name,
                "bytes": len(data),
            })
        except Exception as exc:
            print("internal error: %s" % exc, flush=True)
            self._json(500, {"ok": False, "error": "internal error"})


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
