# Environment & Reproduction Guide

This guide describes how to reproduce the starter scaffold (`02_starter`), reference solution (`03_reference_solution`), and automated verification suite (`04_verification`) for **Skyward Oasis: Cloudstead (`浮空绿洲：云屿工坊`)** on a clean Linux machine without external network asset dependencies.

## 1. Prerequisites & Pinned Toolchain

- **Operating System**: Linux (x86_64 or arm64; tested on Ubuntu/Debian-based Linux)
- **Node.js**: `22.x` (pinned via `<repo-root>/.nvmrc` containing `22`)
- **npm**: `10.x` or `12.x` (bundled with Node 22)
- **Headless Browser (for E2E WebGL2 verification)**: Chromium or Google Chrome with ANGLE SwiftShader software WebGL2 support (`chromium`, `chromium-browser`, or `google-chrome`)

### Pinned Package Dependencies

| Package | Version | License |
| :--- | :--- | :--- |
| `three` | `^0.170.0` | MIT |
| `@types/three` | `^0.170.0` | MIT |
| `vite` | `^6.0.0` | MIT |
| `typescript` | `^5.7.0` | Apache-2.0 |

## 2. Node Version Activation

From `<repo-root>`:

```bash
nvm use || true
node -v   # Expect v22.x
npm -v
```

## 3. Clean Offline-Ready Installation & Builds

Both `02_starter` and `03_reference_solution` ship committed `package-lock.json` lockfiles and zero runtime external URLs. Once packages are cached (or installed via registry), offline reproducible builds use `npm ci` (or `npm ci --offline` with a populated npm cache):

### Build & Typecheck Starter Scaffold (`02_starter`)

```bash
cd <repo-root>/02_starter
npm ci
npm run typecheck
npm run build
```

### Build & Typecheck Reference Solution (`03_reference_solution`)

```bash
cd <repo-root>/03_reference_solution
npm ci
npm run typecheck
npm run build:core
npm run build
```

### Local Interactive Preview

```bash
# Starter scaffold
cd <repo-root>/02_starter && npm run dev -- --host 127.0.0.1 --port 4173

# Reference solution
cd <repo-root>/03_reference_solution && npm run dev -- --host 127.0.0.1 --port 4174
```

## 4. Headless Chromium SwiftShader WebGL2 Verification

When running in headless Linux environments without a physical GPU, launch Chromium/Chrome with ANGLE SwiftShader flags so Three.js WebGL2 renders deterministically at `1280×720`:

```bash
chromium \
  --headless=new \
  --use-gl=angle \
  --use-angle=swiftshader \
  --enable-webgl \
  --ignore-gpu-blocklist \
  --window-size=1280,720
```

### Running Automated Verification (`04_verification`)

1. **Headless Core Simulation Tests** (verifies REQ-03 through REQ-11 deterministically at 60 Hz):

```bash
cd <repo-root>
node 04_verification/test_core.mjs
```

2. **Full End-to-End WebGL2 + CDP Verification** (starts local static preview server, connects to headless Chromium with `--headless=new --use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`, verifies REQ-01 through REQ-12, checks 0 console/page/network errors, and captures visual artifacts into `04_verification/artifacts/*.png`):

```bash
cd <repo-root>
node 04_verification/test_e2e.mjs
```

## 5. Offline & Zero-Network Guarantees

- **Inline SVG Data-URI Favicon**: Both `02_starter/index.html` and `03_reference_solution/index.html` embed an inline SVG `data:image/svg+xml` favicon, eliminating `/favicon.ico` 404 requests.
- **Zero External CDNs**: No external fonts, images, 3D textures, models, or audio files are requested. All meshes, particles, styles, and Web Audio waveforms are generated procedurally at runtime.
- **Zero Cloud/Auth Dependencies**: No login, backend API, or telemetry endpoints are contacted.
