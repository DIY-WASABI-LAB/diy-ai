#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""4K 图片素材服务：只保存 4K 主图，其他分辨率与手机竖屏按需实时生成。

GET /api/material/file?id=<id>&res=4k|2k|1080p|phone|preview[&ratio=9x16]
- 4k: 直接下发已保存的 3840x2160 主图（附件下载）
- 2k: 由 4K 主图实时缩放为 2560x1440（附件下载）
- 1080p: 由 4K 主图实时缩放为 1920x1080（附件下载）
- phone: 由 4K 主图居中裁剪并缩放为对应手机竖屏尺寸（附件下载）
- preview: 由 4K 主图实时缩放为 1920x1080 预览图（内联展示，不落盘）
"""

import io
import json
import os
import re
import threading

from PIL import Image, ImageOps

DATA_DIR = os.environ.get("WASABI_DATA", "/var/www/wasabi/data").rstrip("/")
CATALOG_PATH = os.environ.get("WASABI_MATERIALS_JSONL", os.path.join(DATA_DIR, "materials.jsonl"))
MASTER_DIR = os.environ.get("WASABI_MATERIAL_MASTER", "/var/www/wasabi/private/materials/4k").rstrip("/")

ID_RE = re.compile(r"^[A-Za-z0-9_-]{3,80}$")
FILE_RE = re.compile(r"^[A-Za-z0-9._-]{3,120}$")


PHONE_RATIOS = {
    "9x16": (1080, 1920),
    "9:16": (1080, 1920),
    "18x9": (1080, 2160),
    "18:9": (1080, 2160),
    "19.5x9": (1080, 2340),
    "19.5:9": (1080, 2340),
    "20x9": (1080, 2400),
    "20:9": (1080, 2400),
    "3x4": (1080, 1440),
    "3:4": (1080, 1440),
}

RES_INFO = {
    "4k": ("4K", (3840, 2160), None),
    "2k": ("2K", (2560, 1440), None),
    "1080p": ("1080P", (1920, 1080), None),
}

_GEN_SEM = threading.BoundedSemaphore(int(os.environ.get("WASABI_MATERIAL_GEN_CONCURRENCY", "2") or "2"))
_LOCK = threading.Lock()
_CACHE_MTIME = 0.0
_CATALOG = {}


def _load_catalog():
    global _CACHE_MTIME, _CATALOG
    try:
        mtime = os.path.getmtime(CATALOG_PATH)
    except OSError:
        return {}
    if mtime == _CACHE_MTIME and _CATALOG:
        return _CATALOG
    with _LOCK:
        try:
            mtime = os.path.getmtime(CATALOG_PATH)
        except OSError:
            return {}
        if mtime == _CACHE_MTIME and _CATALOG:
            return _CATALOG
        catalog = {}
        try:
            with open(CATALOG_PATH, "r", encoding="utf-8") as handle:
                for line in handle:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        item = json.loads(line)
                    except Exception:
                        continue
                    ident = str(item.get("id") or "").strip()
                    if ident and ID_RE.match(ident):
                        catalog[ident] = item
        except OSError:
            catalog = {}
        _CATALOG = catalog
        _CACHE_MTIME = mtime
        return catalog


def get_material(ident):
    ident = str(ident or "").strip()
    if not ID_RE.match(ident):
        return None
    return _load_catalog().get(ident)


def _safe_ascii_filename(name):
    base = re.sub(r"[^A-Za-z0-9._-]+", "-", str(name or "jiemoai-material")).strip("-")
    return base[:90] or "jiemoai-material"


def _send_json(handler, code, payload):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(code)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("X-Content-Type-Options", "nosniff")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    try:
        handler.wfile.write(body)
    except Exception:
        pass


def _send_bytes(handler, data, content_type, filename=None, cache_control="private, no-store", inline=False):
    handler.send_response(200)
    handler.send_header("Content-Type", content_type)
    handler.send_header("X-Content-Type-Options", "nosniff")
    handler.send_header("Cache-Control", cache_control)
    if filename:
        header = 'inline; filename="%s"' % filename if inline else 'attachment; filename="%s"' % filename
        handler.send_header("Content-Disposition", header)
    handler.send_header("Content-Length", str(len(data)))
    handler.end_headers()
    try:
        handler.wfile.write(data)
    except Exception:
        pass


def _send_jpeg(handler, data, filename=None, cache_control="private, no-store", inline=False):
    _send_bytes(handler, data, "image/jpeg", filename=filename, cache_control=cache_control, inline=inline)


def _open_resized(master_path, size, quality):
    with Image.open(master_path) as im:
        im = ImageOps.exif_transpose(im)
        if im.mode != "RGB":
            im = im.convert("RGB")
        if im.size != size:
            im = im.resize(size, Image.Resampling.LANCZOS)
        out = io.BytesIO()
        im.save(out, "JPEG", quality=int(quality), optimize=True, progressive=True)
        return out.getvalue()


def _open_phone(master_path, target_w, target_h, quality, xfrac=None):
    with Image.open(master_path) as im:
        im = ImageOps.exif_transpose(im)
        if im.mode != "RGB":
            im = im.convert("RGB")
        w, h = im.size
        target_ar = target_w / float(target_h)
        cur_ar = w / float(h)
        if cur_ar > target_ar:
            crop_w = max(1, int(round(h * target_ar)))
            if xfrac is None:
                x0 = max(0, (w - crop_w) // 2)
            else:
                x0 = int(round((w - crop_w) * max(0.0, min(1.0, float(xfrac)))))
                x0 = max(0, min(w - crop_w, x0))
            im = im.crop((x0, 0, x0 + crop_w, h))
        elif cur_ar < target_ar:
            crop_h = max(1, int(round(w / target_ar)))
            y0 = max(0, (h - crop_h) // 2)
            im = im.crop((0, y0, w, y0 + crop_h))
        if im.size != (target_w, target_h):
            im = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        im.save(out, "JPEG", quality=int(quality), optimize=True, progressive=True)
        return out.getvalue()


def serve_request(handler, query):
    def first(key, default=""):
        vals = query.get(key)
        if not vals:
            return default
        return str(vals[0] or "").strip()

    ident = first("id")
    res = first("res", "4k").lower()
    ratio = first("ratio", "9x16").lower()
    item = get_material(ident)
    if not item:
        _send_json(handler, 404, {"ok": False, "error": "material not found"})
        return

    filename = item.get("file") or ""
    if not filename:
        for candidate in (ident + ".webp", ident + ".jpg"):
            if os.path.isfile(os.path.join(MASTER_DIR, candidate)):
                filename = candidate
                break
        filename = filename or (ident + ".webp")
    if not FILE_RE.match(str(filename)) or "/" in filename or "\\" in filename:
        _send_json(handler, 500, {"ok": False, "error": "bad material file"})
        return
    master_path = os.path.join(MASTER_DIR, filename)
    if not os.path.isfile(master_path):
        _send_json(handler, 404, {"ok": False, "error": "master file missing"})
        return

    if res not in ("4k", "2k", "1080p", "phone", "preview"):
        _send_json(handler, 400, {"ok": False, "error": "unsupported res"})
        return

    if res == "4k":
        try:
            with open(master_path, "rb") as handle:
                data = handle.read()
        except OSError:
            _send_json(handler, 500, {"ok": False, "error": "read failed"})
            return
        ext = os.path.splitext(master_path)[1].lower()
        if ext == ".webp":
            _send_bytes(handler, data, "image/webp", _safe_ascii_filename("jiemoai-%s-4k.webp" % ident))
        else:
            _send_jpeg(handler, data, _safe_ascii_filename("jiemoai-%s-4k.jpg" % ident))
        return

    if res == "preview":
        if not _GEN_SEM.acquire(timeout=20):
            _send_json(handler, 503, {"ok": False, "error": "busy, retry later"})
            return
        try:
            data = _open_resized(master_path, (1920, 1080), 84)
        except Exception as exc:
            print("material preview failed: %s %s" % (ident, exc), flush=True)
            _send_json(handler, 500, {"ok": False, "error": "preview failed"})
            return
        finally:
            _GEN_SEM.release()
        _send_jpeg(handler, data, cache_control="private, max-age=3600")
        return

    if res in RES_INFO:
        label, size, _ = RES_INFO[res]
        sem_ok = _GEN_SEM.acquire(timeout=25)
        if not sem_ok:
            _send_json(handler, 503, {"ok": False, "error": "busy, retry later"})
            return
        try:
            data = _open_resized(master_path, size, 88)
        except Exception as exc:
            print("material resize failed: %s %s %s" % (ident, res, exc), flush=True)
            _send_json(handler, 500, {"ok": False, "error": "generate failed"})
            return
        finally:
            _GEN_SEM.release()
        _send_jpeg(handler, data, _safe_ascii_filename("jiemoai-%s-%s.jpg" % (ident, res)))
        return

    # phone：按手机型号尺寸与用户自选位置裁剪
    target = PHONE_RATIOS.get(ratio) or PHONE_RATIOS["9x16"]
    wparam = first("w")
    hparam = first("h")
    xparam = first("x")
    if wparam and hparam:
        try:
            tw, th = int(wparam), int(hparam)
        except (TypeError, ValueError):
            _send_json(handler, 400, {"ok": False, "error": "bad phone size"})
            return
        if not (360 <= tw <= 2160) or not (640 <= th <= 3840) or not (1.35 <= th / float(tw) <= 2.45):
            _send_json(handler, 400, {"ok": False, "error": "unsupported phone size"})
            return
        target = (tw, th)
    xfrac = None
    if xparam != "":
        try:
            xfrac = float(xparam)
        except (TypeError, ValueError):
            _send_json(handler, 400, {"ok": False, "error": "bad crop position"})
            return
        xfrac = max(0.0, min(1.0, xfrac))
    ratio_label = ratio.replace(":", "x").replace(".", "_")
    sem_ok = _GEN_SEM.acquire(timeout=25)
    if not sem_ok:
        _send_json(handler, 503, {"ok": False, "error": "busy, retry later"})
        return
    try:
        data = _open_phone(master_path, target[0], target[1], 88, xfrac)
    except Exception as exc:
        print("material phone failed: %s %s %s" % (ident, ratio, exc), flush=True)
        _send_json(handler, 500, {"ok": False, "error": "generate failed"})
        return
    finally:
        _GEN_SEM.release()
    _send_jpeg(handler, data, _safe_ascii_filename("jiemoai-%s-phone-%dx%d.jpg" % (ident, target[0], target[1])))