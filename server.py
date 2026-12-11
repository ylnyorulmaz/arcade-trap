"""Lightweight static HTTP server for CLAY BREAKER 16 (Arcade Trap)."""

from __future__ import annotations

import argparse
import gzip
import threading
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit


ROOT_DIR = Path(__file__).resolve().parent
GAME_FILE = ROOT_DIR / "index.html"
SRC_DIR = (ROOT_DIR / "src").resolve()
VENDOR_DIR = (ROOT_DIR / "vendor").resolve()
CACHE_NO_CACHE = "no-cache"
MIN_GZIP_BYTES = 256

STATIC_CONTENT_TYPES: dict[str, str] = {
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
}

_FILE_CACHE_LOCK = threading.Lock()
# Maps resolved Path -> (mtime_ns, size, raw_bytes, gz_bytes_or_none, etag)
_FILE_CACHE: dict[Path, tuple[int, int, bytes, bytes | None, str]] = {}


def _resolve_src_asset(raw_url_path: str) -> tuple[Path, str] | None:
    """Resolve a /src/<asset> or /vendor/<asset> URL path strictly against
    allowed files inside SRC_DIR / VENDOR_DIR (no path traversal)."""
    base_dir = None
    if raw_url_path.startswith("/src/") and SRC_DIR.is_dir():
        base_dir, prefix = SRC_DIR, "/src/"
    elif raw_url_path.startswith("/vendor/") and VENDOR_DIR.is_dir():
        base_dir, prefix = VENDOR_DIR, "/vendor/"
    if base_dir is None:
        return None
    rel_key = unquote(raw_url_path[len(prefix):])
    if not rel_key or "\x00" in rel_key or "\\" in rel_key:
        return None

    allowed_files: dict[str, tuple[Path, str]] = {}
    for entry in base_dir.rglob("*"):
        if not entry.is_file():
            continue
        content_type = STATIC_CONTENT_TYPES.get(entry.suffix.lower())
        if content_type is None:
            continue
        resolved = entry.resolve()
        if not resolved.is_relative_to(base_dir):
            continue
        key = entry.relative_to(base_dir).as_posix()
        allowed_files[key] = (resolved, content_type)

    return allowed_files.get(rel_key)


def _load_file_cached(file_path: Path, *, compressible: bool) -> tuple[bytes, bytes | None, str]:
    """Read file with mtime+size keyed in-memory cache and pre-compressed gzip payload."""
    resolved = file_path.resolve()
    stat = resolved.stat()
    mtime_ns = stat.st_mtime_ns
    size = stat.st_size

    with _FILE_CACHE_LOCK:
        cached = _FILE_CACHE.get(resolved)
        if cached is not None and cached[0] == mtime_ns and cached[1] == size:
            _, _, raw_bytes, gz_bytes, etag = cached
            if not compressible or gz_bytes is not None or size < MIN_GZIP_BYTES:
                return raw_bytes, gz_bytes, etag

    raw_bytes = resolved.read_bytes()
    gz_bytes = (
        gzip.compress(raw_bytes, compresslevel=6)
        if compressible and len(raw_bytes) >= MIN_GZIP_BYTES
        else None
    )
    etag = f'W/"{mtime_ns:x}-{size:x}"'

    with _FILE_CACHE_LOCK:
        _FILE_CACHE[resolved] = (mtime_ns, size, raw_bytes, gz_bytes, etag)

    return raw_bytes, gz_bytes, etag


def _accepts_gzip(header_value: str | None) -> bool:
    """Return True if Accept-Encoding permits gzip (q > 0)."""
    if not header_value:
        return False
    for part in header_value.split(","):
        tokens = [t.strip().lower() for t in part.split(";") if t.strip()]
        if not tokens or tokens[0] != "gzip":
            continue
        q_val = 1.0
        for param in tokens[1:]:
            if param.startswith("q="):
                try:
                    q_val = float(param[2:])
                except ValueError:
                    q_val = 0.0
        if q_val > 0.0:
            return True
    return False


def _etag_matches(if_none_match: str | None, etag: str) -> bool:
    """Check whether an If-None-Match header matches the current ETag."""
    if not if_none_match:
        return False
    stripped = if_none_match.strip()
    if stripped == "*":
        return True
    norm_etag = etag[2:] if etag.startswith("W/") else etag
    for candidate in stripped.split(","):
        tag = candidate.strip()
        norm_tag = tag[2:] if tag.startswith("W/") else tag
        if tag == etag or norm_tag == norm_etag:
            return True
    return False


class ArcadeTrapHTTPHandler(BaseHTTPRequestHandler):
    """Serves the CLAY BREAKER 16 game and a healthcheck endpoint."""

    def do_HEAD(self) -> None:
        self._serve(send_body=False)

    def do_GET(self) -> None:
        self._serve(send_body=True)

    def _serve(self, *, send_body: bool) -> None:
        path = urlsplit(self.path).path

        if path == "/healthz":
            body = b'{"status":"ok","service":"arcade-trap"}\n'
            self._write_response(
                HTTPStatus.OK,
                "application/json; charset=utf-8",
                body,
                send_body,
                cache_control=CACHE_NO_CACHE,
            )
            return

        if path in ("/", "/index.html"):
            if not GAME_FILE.is_file():
                body = b"index.html not found\n"
                self._write_response(HTTPStatus.NOT_FOUND, "text/plain; charset=utf-8", body, send_body)
                return
            body, gz_body, etag = _load_file_cached(GAME_FILE, compressible=True)
            self._write_response(
                HTTPStatus.OK,
                "text/html; charset=utf-8",
                body,
                send_body,
                cache_control=CACHE_NO_CACHE,
                gz_body=gz_body,
                etag=etag,
                compressible=True,
            )
            return

        if path.startswith("/src/") or path.startswith("/vendor/"):
            asset = _resolve_src_asset(path)
            if asset is None:
                body = b"Not Found\n"
                self._write_response(HTTPStatus.NOT_FOUND, "text/plain; charset=utf-8", body, send_body)
                return
            asset_path, content_type = asset
            body, gz_body, etag = _load_file_cached(asset_path, compressible=True)
            self._write_response(
                HTTPStatus.OK,
                content_type,
                body,
                send_body,
                cache_control=CACHE_NO_CACHE,
                gz_body=gz_body,
                etag=etag,
                compressible=True,
            )
            return

        body = b"Not Found\n"
        self._write_response(HTTPStatus.NOT_FOUND, "text/plain; charset=utf-8", body, send_body)

    def _write_response(
        self,
        status: HTTPStatus,
        content_type: str,
        body: bytes,
        send_body: bool,
        *,
        cache_control: str = CACHE_NO_CACHE,
        gz_body: bytes | None = None,
        etag: str | None = None,
        compressible: bool = False,
    ) -> None:
        if status == HTTPStatus.OK and etag and _etag_matches(self.headers.get("If-None-Match"), etag):
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self.send_header("ETag", etag)
            if compressible:
                self.send_header("Vary", "Accept-Encoding")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Cache-Control", cache_control)
            self.end_headers()
            return

        use_gzip = compressible and gz_body is not None and _accepts_gzip(self.headers.get("Accept-Encoding"))
        payload = gz_body if use_gzip else body

        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        if compressible:
            self.send_header("Vary", "Accept-Encoding")
        if use_gzip:
            self.send_header("Content-Encoding", "gzip")
        if etag:
            self.send_header("ETag", etag)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", cache_control)
        self.end_headers()
        if send_body:
            self.wfile.write(payload)

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        return


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve CLAY BREAKER 16 (Arcade Trap).")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8607)
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), ArcadeTrapHTTPHandler)
    print(f"Serving CLAY BREAKER 16 on http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
