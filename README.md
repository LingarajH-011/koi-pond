# Koi pond

An interactive top-down koi pond: illustrated koi that bend when they turn, a ripple/refraction water shader,
draggable lily pads and lotus flowers, food drops, glass link pills that follow the fish, and a pixel-art `/ask` inbox page.

**Stack:** React 18 (UI shell) · three.js r128 (WebGL engine, plain JS, custom GLSL shaders) · Vite.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve the build locally
```

> Only the headline "Hi, i’m Lingaraj" is shown. The name is `SITE.name` and the switches are `UI` in `src/config.js` (`showPills` brings the link pills back).

## Controls

| Action | What happens |
| --- | --- |
| Move the mouse | soft ripples; lily pads and lotus drift away |
| Left-click water | splash |
| Click + drag a pad or lotus | move it; it glides and eases to a stop when released |
| Right-click (or double-click on touch) | drop food, 1-3 random fish swim to it |

## Where things are

```
src/config.js            <- all tunables: fish list + sizes, pills, speeds, turning, food, plants, water
src/assets/koi/*.webp    <- the five koi (head on the right, transparent background, 1024 x 508)
src/assets/images.js     <- image imports (add new fish here)
src/engine/Pond.js       <- scene, camera, input, main loop (framework-agnostic)
src/engine/fish.js       <- fish shader (tail wave + body curl), roaming / feeding behaviour
src/engine/plants.js     <- lily pads, lotus, drag + glide + spring physics
src/engine/water.js      <- ripple refraction post-process shader
src/engine/textures.js   <- procedurally drawn floor, pad, lotus, shadow, specks, food
src/components/*         <- React: PondCanvas (mounts the engine, renders pills/title), AskPage
```

## Common changes

* **Add / remove a fish:** edit `FISH` in `config.js` (image key from `images.js` + size). Pills point at a fish by index.
* **Different fish art:** drop a PNG/WebP with transparency, head on the right, same 2:1 aspect, and import it in `images.js`.
  If your aspect differs, change `IMAGE_ASPECT`.
* **Slower / faster fish:** `CFG.fish.speed`, `CFG.food.maxSpeed`. **Stiffer / curvier turns:** `bendGain`, `bendMax`, `maxTurnRate`.
* **Your name / subtitle / links:** `SITE` and `PILLS` in `config.js`; link actions are handled in `src/App.jsx`.
* **Real /ask inbox:** replace `CARDS` in `AskPage.jsx` with data from your backend (Supabase, Firebase...).

three.js is pinned to `0.128.0` (the version this was built and tested on). Newer three versions rename a few things
(e.g. `texture.encoding` -> `colorSpace`), so upgrade deliberately.

