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

To choose a different port:

```sh
python3 serve.py 8001
```

To launch with files already loaded:

```sh
python3 serve.py 8001 --image /path/to/image.jp2 --swc /path/to/neurons.swc
```

For JSON, atlas, or skeleton overlays, use `--overlay`. You can repeat overlay flags:

```sh
python3 serve.py 8001 --image /path/to/image.tiff --overlay /path/to/atlas.json --overlay /path/to/skeleton.json
```

There are no third-party Python dependencies. `requirements.txt` is intentionally empty for deployment tooling that expects the file.
