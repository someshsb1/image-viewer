# Internal Viewer

Static browser viewer for internal image inspection.

## Features

- Upload base images: JP2, TIFF, PNG, JPEG, and WebP.
- Upload overlays: SWC, JSON, atlas JSON, and skeleton JSON.
- Pan, wheel zoom, reset view, and image-coordinate cursor readout.
- Toggle base image and overlay visibility.

JP2 and TIFF decoding depends on browser support. When a browser cannot decode one of those formats natively, the app reports the limitation and still supports overlays.

## Run

Open `index.html` in a browser, or serve the folder locally on Linux/macOS:

```sh
python3 serve.py
```

There are no third-party Python dependencies, so `requirements.txt` is informational. If your deployment tooling expects it, run:

```sh
python3 -m pip install -r requirements.txt
python3 serve.py
```
