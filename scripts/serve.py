#!/usr/bin/env python3
"""
Pipe-safe, multi-threaded static HTTP server for Driftspire (port 8087 by default).
Prevents BrokenPipeError / ERR_EMPTY_RESPONSE when daemon stdout/stderr closes,
and serves explicit MIME types for ES modules (.js) and OGG Opus samples (.ogg).
"""

import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import socket
import sys

ROOT = Path(__file__).resolve().parent.parent


class DriftspireHTTPHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".ogg": "audio/ogg",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".json": "application/json; charset=utf-8",
        ".mp4": "video/mp4",
    }

    def log_message(self, format, *args):
        try:
            super().log_message(format, *args)
        except Exception:
            pass


class DualStackThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def server_bind(self):
        try:
            self.address_family = socket.AF_INET6
            self.socket = socket.socket(self.address_family, self.socket_type)
            self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
            super().server_bind()
        except Exception:
            self.address_family = socket.AF_INET
            self.socket = socket.socket(self.address_family, self.socket_type)
            super().server_bind()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8087
    handler = functools.partial(DriftspireHTTPHandler, directory=str(ROOT))
    server = DualStackThreadingHTTPServer(("::", port), handler)
    try:
        print(f"Serving Driftspire at http://localhost:{port}/ (root: {ROOT})", flush=True)
    except Exception:
        pass
    server.serve_forever()


if __name__ == "__main__":
    main()
