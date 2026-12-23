"""Local-only static server for 逛吃计划. Requires Python 3.9+."""
import argparse
import ctypes
import json
import threading
import uuid
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, build_opener, urlopen
import webbrowser

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "plans.json"
DATA_LOCK = threading.Lock()


class Blob(ctypes.Structure):
    _fields_ = [("size", ctypes.c_uint32), ("ptr", ctypes.c_void_p)]


def dpapi(raw, decrypt=False):
    # Current Windows user scope, no UI prompts.
    buf = ctypes.create_string_buffer(raw)
    src = Blob(len(raw), ctypes.addressof(buf))
    out = Blob()
    lib = ctypes.windll.crypt32
    fn = lib.CryptUnprotectData if decrypt else lib.CryptProtectData
    if not fn(ctypes.byref(src), None, None, None, None, 1, ctypes.byref(out)):
        raise OSError("Windows credential storage failed")
    try:
        return ctypes.string_at(out.ptr, out.size)
    finally:
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(out.ptr))


def credentials(change):
    path = DATA.with_name("amap.dat")
    with DATA_LOCK:
        values = json.loads(dpapi(path.read_bytes(), True)) if path.exists() else {}
        if not change:
            return values
        for field, value in change.items():
            if field not in ("service", "sdk", "picker"):
                raise ValueError()
            if value is None:
                values.pop(field, None)
                continue
            if field == "service":
                parts = [value]
            else:
                if set(value) != {"key", "code" if field == "sdk" else "jscode"}:
                    raise ValueError()
                parts = value.values()
            if not all(re.fullmatch(r"[A-Za-z0-9_-]{6,128}", part) for part in parts):
                raise ValueError()
            values[field] = value
        if values:
            path.parent.mkdir(exist_ok=True)
            tmp = path.with_suffix(".tmp")
            tmp.write_bytes(dpapi(json.dumps(values).encode()))
            tmp.replace(path)
        else:
            path.unlink(missing_ok=True)
        return {"saved": True}


def plan_file(request):
    with DATA_LOCK:
        previous = DATA.read_bytes() if DATA.exists() else None
        current = json.loads(previous) if previous else {"revision": None}
        if previous is not None and not current.get("books"):
            raise ValueError()
        if request == {}:
            return current
        if request["revision"] != current["revision"]:
            return {"conflict": True}
        books = request["books"]
        if (not isinstance(books["items"], list) or type(books["active"]) is not int
                or not 0 <= books["active"] < len(books["items"])
                or not all(isinstance(b.get("days"), dict) and isinstance(b.get("custom"), dict)
                           and isinstance(b.get("fav"), list) and isinstance(b.get("budgets"), dict)
                           for b in books["items"])):
            raise ValueError()
        prefs = {k: v for k, v in request["prefs"].items()
                 if k in ("roads", "private", "places", "light") and isinstance(v, bool)}
        revision = uuid.uuid4().hex
        payload = json.dumps(dict(revision=revision, books=books, prefs=prefs),
                             ensure_ascii=False, allow_nan=False).encode()
        DATA.parent.mkdir(exist_ok=True)
        tmp = DATA.with_suffix(".tmp")
        if previous:
            tmp.write_bytes(previous)
            tmp.replace(DATA.with_suffix(".bak.json"))
        tmp.write_bytes(payload)
        tmp.replace(DATA)
        return {"revision": revision}
FILES = {"/", "/index.html", "/src/sdk.html"} | {
    "/" + p.relative_to(ROOT).as_posix()
    for p in (ROOT / "src").iterdir()
    if p.suffix in {".js", ".css"} and p.is_file() and not p.is_symlink()
}

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def amap_url(data):
    """Only allow the map operations used by this page. Never accept a target URL."""
    key = data["key"]
    if not re.fullmatch(r"[A-Za-z0-9_-]{6,128}", key):
        raise ValueError()

    def position(field):
        lng, lat = map(float, data[field].split(","))
        if not (-180 <= lng <= 180 and -85 <= lat <= 85):
            raise ValueError()
        return f"{lng:.6f},{lat:.6f}"

    operation = data["operation"]
    if operation == "basemap":
        width, height, zoom, scale = (data[k] for k in ("width", "height", "zoom", "scale"))
        if (any(type(n) is not int for n in (width, height, zoom, scale))
                or not (1 <= width <= 1024 and 1 <= height <= 1024
                        and 1 <= zoom <= 17 and scale in (1, 2))):
            raise ValueError()
        return "https://restapi.amap.com/v3/staticmap?" + urlencode(dict(
            key=key, location=position("location"), size=f"{width}*{height}", zoom=zoom, scale=scale))
    if operation == "search":
        path = "place/text"
        keywords = data["keywords"].strip()
        if not 0 < len(keywords) <= 40:
            raise ValueError()
        params = dict(location=position("location"), keywords=keywords, page_size=12, show_fields="business")
    elif operation == "nearby":
        path = "place/around"
        types = {"grid": "050000|060100|080000|110000", "eats": "050000",
                 "fun": "080000|060100", "sight": "110000", "cafe": "050500|050600"}
        params = dict(location=position("location"), types=types[data["category"]],
                      radius=max(100, min(1800, int(data.get("radius", 1800)))),
                      page_size=25, sortrule="distance", show_fields="business")
    elif operation in ("driving", "walking", "bicycling"):
        path = "direction/" + operation
        params = dict(origin=position("origin"), destination=position("destination"),
                      show_fields="cost,polyline")
        if operation == "driving":
            params["strategy"] = 32
            if "waypoint" in data:
                params["waypoints"] = position("waypoint")
    else:
        raise ValueError()
    return "https://restapi.amap.com/v5/" + path + "?" + urlencode(dict(params, key=key))


class App(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript; charset=utf-8"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_head(self):
        port = self.server.server_port
        if self.headers.get("Host") not in {f"127.0.0.1:{port}", f"localhost:{port}"}:
            self.send_error(403)
            return
        if urlsplit(self.path).path not in FILES:
            self.send_error(404)
            return
        return super().send_head()

    def do_POST(self):
        host = self.headers.get("Host")
        port = self.server.server_port
        if (self.path not in ("/amap", "/plans", "/credentials") or host not in {f"127.0.0.1:{port}", f"localhost:{port}"}
                or self.path == "/credentials" and self.headers.get("Sec-Fetch-Site") != "same-origin"
                or self.headers.get("Origin") != "http://" + host
                or self.headers.get_content_type() != "application/json"):
            self.send_error(403)
            return
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= (32_000_000 if self.path == "/plans" else 1024):
                raise ValueError()
            data = json.loads(self.rfile.read(size))
            if self.path in ("/plans", "/credentials"):
                result = plan_file(data) if self.path == "/plans" else credentials(data)
                body = json.dumps(result, ensure_ascii=False).encode()
                self.send_response(409 if result.get("conflict") else 200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            url = amap_url(data)
        except OSError:
            self.send_error(500)
            return
        except (ValueError, TypeError, KeyError, AttributeError):
            self.send_error(400)
            return
        try:
            image = data["operation"] == "basemap"
            with build_opener(NoRedirect).open(url, timeout=5 if image else 9) as upstream:
                mime = "application/json; charset=utf-8"
                if image:
                    mime = upstream.headers.get_content_type()
                    body = upstream.read(8_000_001)
                    if mime not in ("image/png", "image/jpeg", "image/webp") or len(body) > 8_000_000:
                        raise ValueError()
                else:
                    body = upstream.read(2_000_000)
                    json.loads(body)
        except (OSError, ValueError):
            self.send_error(502)
            return
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            self.wfile.write(body)
        except ConnectionError:
            pass  # A newer camera position superseded this request.

    def end_headers(self):
        self.send_header("X-App-Name", "guangchi-local")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Permissions-Policy", "geolocation=(self)")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Cache-Control", "no-cache")
        if urlsplit(self.path).path in {"/src/sdk.html", "/src/sdk.js"}:
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'self' https://*.amap.com https://*.autonavi.com https://*.alicdn.com blob: 'unsafe-eval'; worker-src blob:; img-src https://*.amap.com https://*.autonavi.com https://*.alicdn.com data: blob:; connect-src https://*.amap.com https://*.autonavi.com https://*.alicdn.com; style-src 'unsafe-inline'; font-src data: https://*.amap.com; frame-ancestors 'self'; base-uri 'none'")
            super().end_headers()
            return
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-src 'self' https://www.amap.com https://m.amap.com; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass

def main():
    # On Windows SO_REUSEADDR can leave multiple versions listening at once.
    ThreadingHTTPServer.allow_reuse_address = False
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    address = f"http://127.0.0.1:{args.port}/"
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), App)
    except OSError:
        with urlopen(address, timeout=3) as r:
            if r.headers.get("X-App-Name") != "guangchi-local":
                raise
        if args.open:
            webbrowser.open(address)
        return
    print("Guangchi  " + address, flush=True)
    if args.open:
        webbrowser.open(address)
    with server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__ == "__main__":
    main()
