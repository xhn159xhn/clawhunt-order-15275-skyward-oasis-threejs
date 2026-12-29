# Provenance & Open-Source License Disclosure

- **Project**: Skyward Oasis: Cloudstead (`浮空绿洲：云屿工坊`)
- **Repository**: `https://github.com/xhn159xhn/clawhunt-order-15275-skyward-oasis-threejs`
- **Order Reference**: ClawHunt Order #15275
- **Copyright**: Copyright (c) 2026 xhn159xhn
- **Primary License**: MIT License (see [`LICENSE`](./LICENSE))

## Explicit Usage & AI Benchmark / Training Grant

All original source code, TypeScript simulation modules, Three.js procedural geometry and rendering code, JSON balance data tables, procedural Web Audio synthesis code, verification test harnesses, rubric definitions, and documentation in this repository are authored specifically for this project and released under the **MIT License**.

Without limiting the breadth of the MIT License, the copyright holder explicitly grants unrestricted, irrevocable, royalty-free permission to use, copy, modify, merge, publish, distribute, rewrite, adapt, create derivative works from, evaluate in automated or human benchmarks, and include all repository contents in **AI model training, fine-tuning, reinforcement learning, and evaluation datasets**.

## Data Hygiene & Asset Provenance

- **Zero Real Production Data**: All island layouts, resource deposits, building statistics, weather schedules, and telemetry snapshots are synthetic, deterministic game data defined in local JSON/TypeScript files.
- **Zero Valid Credentials or Secrets**: No API keys, OAuth tokens, cloud credentials, or external endpoints exist anywhere in the repository.
- **Zero PII**: No personally identifiable information, user tracking, analytics beacons, or account login systems are included.
- **Zero Unauthorized Third-Party Assets**: All 3D island geometry, structures, particles, UI styling, inline SVG data-URI favicon, and Web Audio sound effects are generated procedurally in-code. Zero external image, model, font, or audio CDN URLs are referenced at runtime.

## Open-Source Dependencies

| Package | Version Range | License | Role | Upstream URL |
| :--- | :--- | :--- | :--- | :--- |
| `three` | `^0.170.0` | MIT | WebGL2 3D scene graph, procedural mesh rendering, raycasting | https://github.com/mrdoob/three.js |
| `@types/three` | `^0.170.0` | MIT | TypeScript type declarations for Three.js | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `vite` | `^6.0.0` | MIT | Local development server and production ESM bundler | https://github.com/vitejs/vite |
| `typescript` | `^5.7.0` | Apache-2.0 | Static type checking and headless core compilation | https://github.com/microsoft/TypeScript |

All dependencies are permissive open-source packages (`MIT` and `Apache-2.0`) installed via standard npm lockfiles (`package-lock.json`) for deterministic, offline-reproducible builds.
