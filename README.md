# Pala Studio

[Open the viewer](https://sachasayan.github.io/pala-studio/) · [Download the project](https://github.com/sachasayan/pala-studio/archive/refs/heads/main.zip)

Explore a weathered, 10,000-triangle wheel loader in Studio or Courtyard lighting. Drag to orbit, scroll to zoom, and right-drag to pan. **W** switches between Full fidelity and Wireframe. **H** hides or restores the controls.

## Run offline

Download the project and open `docs/index.html` in a recent Chrome browser. The file contains the geometry, shaders, environments, and baked lighting. It works by itself with no local server. The rest of the repository contains the editable source and lighting pipeline.

## Build the page

Use Node.js 22.12+ and npm. From the repository root, run

```sh
npm ci
npm run build
```

The build packs the mesh and existing lightmaps into a generated module, then uses Vite to produce `docs/index.html`. A normal rebuild needs no Blender installation, game project, Python, or native compiler. Dependencies come from npm on first install.

With Google Chrome installed, run the offline browser tests.

```sh
npm test
```

The tests block network requests, exercise all four view and environment combinations, check the wireframe shortcut, and write screenshots to `test-results/`. Set `BROWSER_CHANNEL` to a Playwright-supported browser channel if needed.

## Edit

| File | Purpose |
| --- | --- |
| `src/page.html` | Layout, styles and controls. Preserve the inline bundle placeholder. |
| `src/viewer.js` | Camera, environment selection, floor, direct lights, shadows and wireframe. |
| `src/shader.js` | Three.js node material for dust, rust, abrasion and baked lighting. |
| `assets/model.json` | Standalone editable mesh buffers and noise data. The opaque body, lamps and glazing total 9,816 + 136 + 48 triangles. |
| `assets/*.exr` | HDR sources for the two environments. |
| `assets/coverage.bin` | Supplemental dark-texel coverage for the original UV layout. The baker skips it after UV changes. |
| `assets/baked/` | Per-corner lightmap UVs, indirect illumination, floor lighting, shadows and compressed environment data. |
| `scripts/` | Asset packing and single-file page build. |
| `bake/` | Optional Python, JavaScript and C++ lighting tools. |

The mesh snapshot is the starting point for this project. It includes indexed triangles, position, normal, UV, linear color and material attributes. The material uses the original placement coordinates to keep the weathering pattern stable. Keep the origin in `scripts/pack.mjs` and `bake/geometry.py` synchronized. The game and its asset generation tools are independent of this viewer.

## Recompute lighting

For changes to geometry, occlusion or environment lighting, use a little-endian macOS or Linux host with Python 3.12, a C++17 compiler and the Node dependencies installed above. From the project root, run

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r bake/requirements.txt
npm run bake
npm run build
npm test
```

The bake uses seven CPU workers and can take several minutes. Set `CXX` to select a compiler. Intermediate files go in `.bake/`. The bake replaces the files under `assets/baked/`, so review their changes before committing. Small numerical differences across compilers and CPUs are possible.

The pipeline decodes both EXRs, packs a 1024-pixel UV atlas, and traces up to three diffuse bounces against the opaque body and ground. A second pass calculates soft shadows on the floor. Lamps and glazing use runtime materials. The shader combines the baked maps with real-time lighting and reflections. Keep key directions in `bake/rays.hpp` aligned with the rigs in `src/viewer.js`.

## Publish

GitHub Pages serves the **main** branch's **/docs** folder. After editing, rebuild and commit the changed source, any updated assets, and `docs/index.html` together. Pushing to main updates the site. Only the standalone page and the empty `.nojekyll` marker belong in that folder.

## Credits

The Studio and Courtyard HDRs are CC0 works by Greg Zaal of [Poly Haven](https://polyhaven.com/), sourced from Blender's studio lights. Three.js is MIT licensed. The generated HTML includes its license.
