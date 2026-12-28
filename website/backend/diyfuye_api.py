#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""DIY副业 下发服务（替代 api.php；jiemoai.work 线上机没有 PHP）

接口
  POST /push    Header: X-Diy-Token: <token>
                Body:   {"files": {"config.json": "...", "market.html": "...", "sidejob.html": "..."}}
                返回:   {"ok": true, "written": ["config.json", ...], "sha256": {...}}
  GET  /health  -> {"ok": true, "service": "diyfuye-api", "dir": ..., "token_set": true}
  GET  /state   -> 三个现有文件的 size / mtime / sha256

约束
  - 只监听 127.0.0.1，对外由 nginx 反代 /diyfuye/api/*
  - 只允许写白名单三个文件名，单文件 <= 1MB
  - 写前把旧文件备份成 *.bak，写用临时文件 + os.replace 原子替换
  - 以 www-data 运行，落盘文件 0644 www-data:www-data
"""
import hashlib
import hmac
import json
import os
import shutil
import tempfile
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TARGET_DIR = os.environ.get("DIYFUYE_DIR", "/var/www/wasabi/diyfuye")
TOKEN = (os.environ.get("DIYFUYE_TOKEN") or "").strip()
PORT = int(os.environ.get("DIYFUYE_PORT", "3005"))
BIND = os.environ.get("DIYFUYE_BIND", "127.0.0.1")
OWNER = os.environ.get("DIYFUYE_OWNER", "www-data")

MAX_FILE = 1024 * 1024          # 单文件 1MB
ALLOWED = ("config.json", "market.html", "sidejob.html")
ALLOWED_ORIGINS = ("https://jiemoai.work", "https://www.jiemoai.work",
                   "https://47.93.176.199", "http://127.0.0.1", "http://localhost")


def sha256_hex(data):
    return hashlib.sha256(data).hexdigest()


def ensure_dir():
    if not os.path.isdir(TARGET_DIR):
        os.makedirs(TARGET_DIR, 0o755)


def chown_if_root(path):
    """以 root 运行时把落盘文件交给 www-data，避免 nginx 读不到。"""
    if os.geteuid() != 0:
        return
    try:
        import pwd
        ent = pwd.getpwnam(OWNER)
        os.chown(path, ent.pw_uid, ent.pw_gid)
    except Exception:
        pass


def atomic_write(name, data):
    ensure_dir()
    final = os.path.join(TARGET_DIR, name)
    if os.path.exists(final):
        try:
            shutil.copy2(final, final + ".bak")
            chown_if_root(final + ".bak")
        except OSError:
            pass
    fh, tmp = tempfile.mkstemp(prefix=".tmp-", dir=TARGET_DIR)
    try:
        with os.fdopen(fh, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.chmod(tmp, 0o644)
        chown_if_root(tmp)
        os.replace(tmp, final)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise
    return final


def validate(name, text):
    """返回 (ok, err)"""
    if not isinstance(text, str):
        return False, "%s 不是字符串" % name
    raw = text.encode("utf-8")
    if len(raw) == 0:
        return False, "%s 内容为空" % name
    if len(raw) > MAX_FILE:
        return False, "%s 超过 1MB" % name
    if name == "config.json":
        try:
            obj = json.loads(text)
        except Exception as exc:
            return False, "config.json 不是合法 JSON：%s" % exc
        if not isinstance(obj, dict):
            return False, "config.json 顶层必须是对象"
        tabs = obj.get("tabs")
        if not isinstance(tabs, list) or len(tabs) < 1:
            return False, "config.json 缺少 tabs"
    else:
        low = text.lower()
        if "<html" not in low or "</html>" not in low:
            return False, "%s 不是完整 HTML" % name
    return True, ""


def file_state():
    out = {}
    for name in ALLOWED:
        p = os.path.join(TARGET_DIR, name)
        if os.path.isfile(p):
            try:
                with open(p, "rb") as f:
                    data = f.read()
                st = os.stat(p)
                out[name] = {"size": st.st_size, "mtime": int(st.st_mtime),
                             "sha256": sha256_hex(data)[:16]}
            except OSError as exc:
                out[name] = {"error": str(exc)}
        else:
            out[name] = None
    return out


class Handler(BaseHTTPRequestHandler):
    server_version = "diyfuye-api/1.0"
    sys_version = ""

    def log_message(self, fmt, *args):
        # 只记方法 + 路径 + 状态，不记请求体
        try:
            print("%s - %s" % (self.address_string(), fmt % args), flush=True)
        except Exception:
            pass

    def _origin(self):
        origin = self.headers.get("Origin") or ""
        return origin if origin in ALLOWED_ORIGINS else ""

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        origin = self._origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        origin = self._origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Diy-Token")
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0].rstrip("/") or "/"
        if path in ("/", "/health"):
            self._json(200, {"ok": True, "service": "diyfuye-api", "dir": TARGET_DIR,
                             "token_set": bool(TOKEN)})
            return
        if path == "/state":
            if not self._check_token(""):
                self._json(401, {"ok": False, "msg": "unauthorized"})
                return
            self._json(200, {"ok": True, "files": file_state()})
            return
        self._json(404, {"ok": False, "msg": "not found"})

    def _check_token(self, body_token):
        if not TOKEN:
            return False
        got = (self.headers.get("X-Diy-Token") or body_token or "").strip()
        return hmac.compare_digest(got, TOKEN)

    def do_POST(self):
        path = self.path.split("?", 1)[0].rstrip("/") or "/"
        if path != "/push":
            self._json(404, {"ok": False, "msg": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > 8 * MAX_FILE:
            self._json(400, {"ok": False, "msg": "请求体长度不合法"})
            return
        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            self._json(400, {"ok": False, "msg": "JSON 解析失败：%s" % exc})
            return
        if not isinstance(payload, dict):
            self._json(400, {"ok": False, "msg": "请求体必须是对象"})
            return
        if not self._check_token(str(payload.get("token") or "")):
            self._json(401, {"ok": False, "msg": "令牌不正确"})
            return
        files = payload.get("files")
        if not isinstance(files, dict) or not files:
            self._json(400, {"ok": False, "msg": "缺少 files"})
            return
        unknown = [k for k in files if k not in ALLOWED]
        if unknown:
            self._json(400, {"ok": False, "msg": "不允许写入：%s" % ", ".join(unknown)})
            return
        # 先全部校验，再统一落盘，避免写一半
        for name in files:
            ok, err = validate(name, files[name])
            if not ok:
                self._json(400, {"ok": False, "msg": err})
                return
        written, digests = [], {}
        try:
            for name in ALLOWED:
                if name not in files:
                    continue
                data = files[name].encode("utf-8")
                atomic_write(name, data)
                written.append(name)
                digests[name] = sha256_hex(data)[:16]
        except Exception as exc:
            self._json(500, {"ok": False, "msg": "写入失败：%s" % exc})
            return
        print("push ok %s at %s" % (written, time.strftime("%Y-%m-%d %H:%M:%S")), flush=True)
        self._json(200, {"ok": True, "msg": "diyfuye push ok", "written": written, "sha256": digests})


def main():
    ensure_dir()
    srv = ThreadingHTTPServer((BIND, PORT), Handler)
    print("diyfuye-api listening on %s:%d -> %s (token_set=%s)"
          % (BIND, PORT, TARGET_DIR, bool(TOKEN)), flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
