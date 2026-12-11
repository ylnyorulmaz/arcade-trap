"""Unit tests for the CLAY BREAKER 16 static HTTP server."""

from __future__ import annotations

import gzip
import threading
import unittest
from http import HTTPStatus
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer

import server


class ArcadeTrapServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.ArcadeTrapHTTPHandler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.thread.join(timeout=2)

    def _request(
        self,
        method: str,
        path: str,
        headers: dict[str, str] | None = None,
    ) -> tuple[int, dict[str, str], bytes]:
        conn = HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            conn.request(method, path, headers=headers or {})
            resp = conn.getresponse()
            body = resp.read()
            resp_headers = {k.lower(): v for k, v in resp.getheaders()}
            return resp.status, resp_headers, body
        finally:
            conn.close()

    def test_healthz(self) -> None:
        status, headers, body = self._request("GET", "/healthz")
        self.assertEqual(status, HTTPStatus.OK)
        self.assertIn("application/json", headers["content-type"])
        self.assertIn(b'"status":"ok"', body)

    def test_index_html_and_head(self) -> None:
        status, headers, body = self._request("GET", "/")
        self.assertEqual(status, HTTPStatus.OK)
        self.assertIn("text/html", headers["content-type"])
        self.assertIn(b"src/styles.css", body)
        self.assertIn(b"src/main.js", body)
        self.assertEqual(headers["x-content-type-options"], "nosniff")
        self.assertEqual(headers["x-frame-options"], "DENY")

        head_status, _, head_body = self._request("HEAD", "/index.html")
        self.assertEqual(head_status, HTTPStatus.OK)
        self.assertEqual(head_body, b"")

    def test_src_modules_and_css(self) -> None:
        expected_assets = [
            ("/src/styles.css", "text/css"),
            ("/src/config.js", "application/javascript"),
            ("/src/utils.js", "application/javascript"),
            ("/src/audio.js", "application/javascript"),
            ("/src/environment.js", "application/javascript"),
            ("/src/shotgun.js", "application/javascript"),
            ("/src/pools.js", "application/javascript"),
            ("/src/main.js", "application/javascript"),
        ]
        for path, mime_prefix in expected_assets:
            with self.subTest(path=path):
                status, headers, body = self._request("GET", path)
                self.assertEqual(status, HTTPStatus.OK)
                self.assertTrue(headers["content-type"].startswith(mime_prefix))
                self.assertGreater(len(body), 100)
                self.assertIn("etag", headers)

                # Conditional GET returns 304 Not Modified
                not_mod_status, _, not_mod_body = self._request(
                    "GET", path, headers={"If-None-Match": headers["etag"]}
                )
                self.assertEqual(not_mod_status, HTTPStatus.NOT_MODIFIED)
                self.assertEqual(not_mod_body, b"")

    def test_gzip_compression_for_src_js(self) -> None:
        status, headers, body = self._request(
            "GET", "/src/main.js", headers={"Accept-Encoding": "gzip"}
        )
        self.assertEqual(status, HTTPStatus.OK)
        self.assertEqual(headers.get("content-encoding"), "gzip")
        decompressed = gzip.decompress(body)
        self.assertIn(b"class ArcadeTrapGame", decompressed)

    def test_rejects_traversal_and_non_src_paths(self) -> None:
        forbidden_paths = [
            "/server.py",
            "/src/../server.py",
            "/src/%2e%2e/server.py",
            "/src/..%2fserver.py",
            "/src/nonexistent.js",
            "/src/",
            "/README.md",
        ]
        for path in forbidden_paths:
            with self.subTest(path=path):
                status, _, _ = self._request("GET", path)
                self.assertEqual(status, HTTPStatus.NOT_FOUND)


if __name__ == "__main__":
    unittest.main()
