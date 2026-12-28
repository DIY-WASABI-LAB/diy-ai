#!/usr/bin/env python3
"""把站点目录里的 MOD / 插件包转换成 DIY-AI APK 可直接导入的 JSON。"""
import io
import json
import urllib.request
import zipfile
from urllib.parse import urlparse, quote, urlunparse

MAX_MOUNT_BYTES = 8 * 1024 * 1024
SITE_HOSTS = ("jiemoai.work", "www.jiemoai.work")


def _registry_item(cfg, ident):
    registry = cfg.get("registry") if isinstance(cfg, dict) else []
    if not isinstance(registry, list):
        return None
    for r in registry:
        if isinstance(r, dict) and str(r.get("id") or "") == str(ident or ""):
            return r
    return None


def _ascii_url(raw):
    """把路径里的非 ASCII（中文文件名）做百分号编码，避免 urllib 以 ascii 构造请求失败。"""
    p = urlparse(raw)
    return urlunparse((
        p.scheme, p.netloc, quote(p.path, safe="/._~-"), p.params,
        quote(p.query, safe="=&%"), p.fragment,
    ))


def _safe_mount_url(pkg):
    """只允许本站自己的安装包，避免把接口变成任意 URL 代理。"""
    raw = str(pkg or "").strip()
    if not raw:
        return ""
    if raw.startswith("/") and not raw.startswith("//"):
        return _ascii_url("https://jiemoai.work" + raw)
    try:
        u = urlparse(raw)
        if u.scheme not in ("http", "https"):
            return ""
        if (u.hostname or "").lower() not in SITE_HOSTS:
            return ""
        return _ascii_url(raw)
    except Exception:
        return ""


def _fetch_mount_bytes(url):
    req = urllib.request.Request(url, headers={
        "User-Agent": "WasabiMount/1.0 (+https://jiemoai.work)",
        "Accept": "*/*",
    })
    with urllib.request.urlopen(req, timeout=12) as resp:
        data = resp.read(MAX_MOUNT_BYTES + 1)
    if len(data) > MAX_MOUNT_BYTES:
        raise ValueError("package too large")
    return data


def _mount_plugin(name, desc, css="", prompt=""):
    p = {"name": str(name or "网页插件")[:80], "desc": str(desc or "")[:400]}
    if css:
        p["css"] = str(css)
    if prompt:
        p["prompt"] = str(prompt)
    return {"app": "DIY-AI", "type": "plugins", "plugins": [p]}


def _mount_mod(name, content, layer="prompt", image="", desc=""):
    m = {
        "name": str(name or "网页 MOD")[:80],
        "content": str(content or ""),
        "layer": "tool" if layer == "tool" else "prompt",
    }
    if image:
        m["image"] = str(image)
    if desc:
        m["desc"] = str(desc)[:400]
    return {"app": "DIY-AI", "type": "mods", "mods": [m]}


def _normalize_mount(obj, name, desc="", kind="mod"):
    if isinstance(obj, dict):
        if isinstance(obj.get("plugins"), list) or isinstance(obj.get("mods"), list):
            out = dict(obj)
            out["app"] = "DIY-AI"
            if isinstance(out.get("mods"), list) and "type" not in out:
                out["type"] = "mods"
            elif isinstance(out.get("plugins"), list) and "type" not in out:
                out["type"] = "plugins"
            return out
        if obj.get("css") or obj.get("prompt"):
            return _mount_plugin(obj.get("name") or name, obj.get("desc") or desc,
                                 obj.get("css") or "", obj.get("prompt") or "")
        if obj.get("content") or obj.get("dynamic") or obj.get("dyn"):
            return _mount_mod(obj.get("name") or name, obj.get("content") or "",
                              obj.get("layer") or "prompt", obj.get("image") or "",
                              obj.get("desc") or desc)
    if isinstance(obj, list):
        plugs = [x for x in obj if isinstance(x, dict) and (x.get("css") or x.get("prompt"))]
        mods = [x for x in obj if isinstance(x, dict) and (x.get("content") or x.get("dynamic") or x.get("dyn"))]
        if mods:
            out = {"app": "DIY-AI", "type": "mods", "mods": mods}
            if plugs:
                out["type"] = "mods+plugins"
                out["plugins"] = plugs
            return out
        if plugs:
            return {"app": "DIY-AI", "type": "plugins", "plugins": plugs}
    if kind == "plugin":
        return _mount_plugin(name, desc, prompt=str(obj or ""))
    return _mount_mod(name, obj if isinstance(obj, str) else json.dumps(obj, ensure_ascii=False), desc=desc)


def build_mount_payload(cfg, ident, kind_hint="", name_hint=""):
    r = _registry_item(cfg, ident)
    if not r:
        return None, "条目不存在"
    name = str(r.get("name") or name_hint or ident)[:80]
    desc = str(r.get("desc") or "")[:400]
    kind = "plugin" if (kind_hint == "plugin" or r.get("kind") == "plugin") else "mod"

    for key in ("mount", "payload"):
        v = r.get(key)
        if isinstance(v, (dict, list)):
            return _normalize_mount(v, name, desc, kind), ""

    # 后台直接内嵌了可挂载内容时，不依赖安装包。
    if r.get("css") or r.get("prompt"):
        return _mount_plugin(name, desc, r.get("css") or "", r.get("prompt") or ""), ""
    if r.get("content") or r.get("dynamic") or r.get("dyn"):
        return _mount_mod(name, r.get("content") or "", r.get("layer") or "prompt",
                          r.get("image") or "", desc), ""

    pkg = str(r.get("pkg") or "").strip()
    if not pkg:
        return None, "这个条目没有可挂载的安装包"
    url = _safe_mount_url(pkg)
    if not url:
        return None, "安装包地址不在本站域名内"

    try:
        data = _fetch_mount_bytes(url)
    except Exception as exc:
        return None, "读取安装包失败：%s" % exc

    if zipfile.is_zipfile(io.BytesIO(data)):
        try:
            z = zipfile.ZipFile(io.BytesIO(data))
            names = [n for n in z.namelist() if not n.endswith("/")]
            manifest = {}
            for n in names:
                if n.lower().endswith("manifest.json"):
                    try:
                        manifest = json.loads(z.read(n).decode("utf-8", "replace"))
                    except Exception:
                        manifest = {}
                    break
            mname = str(manifest.get("name") or name)
            mdesc = str(manifest.get("description") or desc)

            entry = str(manifest.get("entry") or "").lstrip("./")
            if entry and entry in names:
                low = entry.lower()
                if low.endswith(".css"):
                    return _mount_plugin(mname, mdesc, z.read(entry).decode("utf-8", "replace")), ""
                if low.endswith(".json"):
                    try:
                        return _normalize_mount(json.loads(z.read(entry).decode("utf-8", "replace")), mname, mdesc, kind), ""
                    except Exception:
                        pass

            css_names = [n for n in names if n.lower().endswith(".css")]
            if css_names:
                css = "\n".join(z.read(n).decode("utf-8", "replace") for n in css_names[:3])
                return _mount_plugin(mname, mdesc, css), ""

            json_names = [n for n in names if n.lower().endswith(".json") and not n.lower().endswith("manifest.json")]
            for n in json_names[:20]:
                try:
                    return _normalize_mount(json.loads(z.read(n).decode("utf-8", "replace")), mname, mdesc, kind), ""
                except Exception:
                    continue

            text_names = [n for n in names if n.lower().endswith((".txt", ".md"))]
            for n in text_names[:10]:
                txt = z.read(n).decode("utf-8", "replace").strip()
                if txt:
                    if kind == "plugin":
                        return _mount_plugin(mname, mdesc, prompt=txt), ""
                    return _mount_mod(mname, txt, desc=mdesc), ""
            return None, "安装包里没有可挂载的 CSS / JSON / 文本"
        except Exception as exc:
            return None, "解析安装包失败：%s" % exc

    text = data.decode("utf-8", "replace").lstrip("\ufeff")
    if pkg.lower().endswith(".json") or text.lstrip().startswith(("{", "[")):
        try:
            return _normalize_mount(json.loads(text), name, desc, kind), ""
        except Exception:
            pass
    if text.strip():
        if kind == "plugin":
            return _mount_plugin(name, desc, prompt=text), ""
        return _mount_mod(name, text, r.get("layer") or "prompt", r.get("image") or "", desc), ""
    return None, "安装包是空的"
