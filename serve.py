#!/usr/bin/env python3
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


HOST = "0.0.0.0"
PORT = 5173


class ViewerHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".jp2": "image/jp2",
        ".j2k": "image/jp2",
        ".jpf": "image/jp2",
        ".jpx": "image/jp2",
        ".tif": "image/tiff",
        ".tiff": "image/tiff",
        ".swc": "text/plain",
        ".atlas": "application/json",
        ".skeleton": "application/json",
    }


def main():
    root = Path(__file__).resolve().parent
    handler = lambda *args, **kwargs: ViewerHandler(*args, directory=root, **kwargs)
    server = ThreadingHTTPServer((HOST, PORT), handler)
    print(f"Internal Viewer running at http://{HOST}:{PORT}")
    print("Press Ctrl+C to stop.")
    server.serve_forever()


if __name__ == "__main__":
    main()
