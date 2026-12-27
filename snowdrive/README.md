# Snowdrive — Winter roads

A standalone Three.js winter driving experience inside the AuraFlow repository.

## Run locally
```bash
cd snowdrive
npm install
npm run dev
```

## Controls
- **W / S** — gently accelerate / slow down
- **A / D** — steer
- **Space** — brake
- **Esc** — pause / resume

## Rendering
- HDR environment lighting with an equirectangular HDRI
- Procedural snow normal and roughness maps
- Soft shadow maps, ambient occlusion, and tree shade
- Planar lake reflection
- Snow particles and fog
- Headlight spotlights with translucent volumetric-style beams
- Physical-material attenuation for a subtle subsurface-scattering look
- Restrained afterimage motion blur and cinematic color grading

The game is configured as a separate Vite app so the desktop AuraFlow app remains intact.
