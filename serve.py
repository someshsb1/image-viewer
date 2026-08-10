#!/usr/bin/env python3
import argparse
import os
import inspect
from functools import partial
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse


HOST = "0.0.0.0"
DEFAULT_PORT = 5173
INPUT_FILES = {}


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

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/__input__/image":
            self.serve_input_file("image")
            return
        if parsed.path == "/__input__/overlay":
            index = parse_qs(parsed.query).get("index", [""])[0]
            self.serve_input_file(f"overlay:{index}")
            return
        super().do_GET()

    def serve_input_file(self, key):
        file_path = INPUT_FILES.get(key)
        if not file_path or not file_path.is_file():
            self.send_error(404, "Input file not found")
            return

        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(str(file_path)))
        self.send_header("Content-Length", str(file_path.stat().st_size))
        self.send_header("X-File-Name", file_path.name)
        self.end_headers()
        with file_path.open("rb") as file_handle:
            self.copyfile(file_handle, self.wfile)


def main():
    args = parse_args()
    register_input_files(args)
    root = Path(__file__).resolve().parent
    if "directory" in inspect.signature(SimpleHTTPRequestHandler).parameters:
        handler = partial(ViewerHandler, directory=str(root))
    else:
        os.chdir(str(root))
        handler = ViewerHandler
    try:
        server = HTTPServer((HOST, args.port), handler)
    except OSError as error:
        if error.errno == 98:
            print(f"Port {args.port} is already in use. Try: python3 serve.py {args.port + 1}")
            return 1
        raise
    print(f"Internal Viewer running at http://{HOST}:{args.port}")
    if INPUT_FILES:
        print(f"Preload URL: http://localhost:{args.port}/{build_query_string()}")
    print("Press Ctrl+C to stop.")
    server.serve_forever()
    return 0


def parse_args():
    parser = argparse.ArgumentParser(description="Serve the Internal Viewer.")
    parser.add_argument("port", nargs="?", type=int, default=DEFAULT_PORT)
    parser.add_argument("--image", help="Path to a JP2, TIFF, PNG, JPEG, or WebP image to preload.")
    parser.add_argument(
        "--overlay",
        action="append",
        default=[],
        help="Path to an overlay file to preload. Can be repeated.",
    )
    parser.add_argument(
        "--swc",
        action="append",
        default=[],
        help="Path to an SWC overlay to preload. Can be repeated.",
    )
    return parser.parse_args()


def register_input_files(args):
    if args.image:
        INPUT_FILES["image"] = resolve_existing_path(args.image)
    overlays = args.overlay + args.swc
    for index, overlay_path in enumerate(overlays):
        INPUT_FILES[f"overlay:{index}"] = resolve_existing_path(overlay_path)


def resolve_existing_path(value):
    file_path = Path(value).expanduser().resolve()
    if not file_path.is_file():
        raise SystemExit(f"Input file does not exist: {file_path}")
    return file_path


def build_query_string():
    params = []
    if "image" in INPUT_FILES:
        params.append(("imageUrl", "/__input__/image"))
        params.append(("imageName", INPUT_FILES["image"].name))
    overlay_keys = sorted(key for key in INPUT_FILES if key.startswith("overlay:"))
    for key in overlay_keys:
        index = key.split(":", 1)[1]
        params.append(("overlayUrl", f"/__input__/overlay?index={index}"))
        params.append(("overlayName", INPUT_FILES[key].name))
    return f"?{urlencode(params)}"


if __name__ == "__main__":
    raise SystemExit(main())
