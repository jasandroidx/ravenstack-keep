# Keep Forge

Keep Forge is a local sprite studio for Ravenstack Keep. It imports a sprite, turns it into one uniform sheet, previews the animation, and writes the sheet plus a manifest entry the hall can load.

It runs on this machine only. The dev server binds `127.0.0.1`. It does not deploy, and it does not talk to a model unless you turn AI assist on.

## Run the app

From this directory:

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:4318`. The page is served by Vite. The same process writes files through a local API that rejects any connection that is not loopback.

What you can do:

1. **Import** — drop a BAM (v1, BAMC, or v2 with its `MOS####.PVRZ` page), a Workbench sheet+JSON zip, or a raw grid PNG. Or open one of the built-in demos.
2. **Converter** — source frames, a Phaser preview with play/pause and a cycle picker, and an inspector for frame size, cycle names, type, anchor, scale, and tags. **Add to Keep** writes the PNG, a JSON sidecar, and a manifest entry.
3. **Library** — search what is already in the manifest. Thumbnails step through frames on hover. Legacy hall sheets can be viewed. They cannot be deleted from here.
4. **Keep layout** — save a position, layer, and default animation for a sprite. A drag editor on the painted hall is a v2 TODO; this version is the form.
5. **Settings** — the resolved sprite directory, and AI assist (off by default).

The built-in demos (`ember-wisp`, `emberlance`, `cinder-gate`, `RVICON01`) are the procedural files from raven-workbench `public/demo`. They are not extracted game data.

## Run the CLI

The CLI uses the same conversion core and writes into the same folder.

```bash
npm run keep-forge -- add path/to/ember-wisp.bam --type creature --id ember-wisp
```

`--type` is `creature`, `spell`, `item`, or `prop`. A BAM v2 also takes `--pvrz path/to/MOS9000.PVRZ`.

After `npm install`, `npx keep-forge add …` works too (`keep-forge` is the package bin).

Override the output directory with `--dir` or `KEEP_FORGE_SPRITES_DIR`. The default is `ui-v2/public/hall/sprites`.

## Architecture

```
src/vendor/     BAM decoder, PVRZ decoder, sheet layout, store-only zip writer
src/core/       detect → decode → uniform sheet + cycles (shared by the app and the CLI)
server/         loopback API that writes PNG, sidecar JSON, and manifest.json
cli/            `keep-forge add`
src/screens/    Import, Converter, Library, Keep layout, Settings
```

The BAM decoder is vendored from `jasandroidx/raven-workbench` branch `phase-1-browse` (commit `e27325dc`), file `src/formats/bam.ts`, dated in the file header 2026-12-17. The brief named `wb/src/formats/bam.ts`. That path is not on the branch. The working decoder, its PVRZ helper, `src/lib/sheet.ts`, and `src/lib/zip.ts` (the writer `SpriteTab.exportSheet` uses) were copied instead of rewritten. The sheet JSON this app writes is the Workbench sheet manifest plus Keep fields (type, cycles, anchor, scale, tags).

Conversion pads every frame into one cell — the largest frame, unless the inspector overrides it — and lays those cells out in a strip up to 4096 pixels wide. Ember Wisp is the check: 29 frames, 64×64 cells, a 1856×64 sheet, cycles Idle, Walk, Attack, Cast, Hit. Emberlance stays 96×64. The hall no longer has to pretend both are 32×40.

`ui-v2/public/hall/sprites/manifest.json` lists each sprite's id, type, frame size, cycles, anchor, scale, and tags, plus placements (`x`, `y`, `layer`, animation). `ui-v2/src/lib/hall/scene.ts` loads that file and slices each sheet with the size recorded for it. Skins and NPCs that are still 128×160 walk sheets stay 32×40 because the manifest says so. The Oracle eye is recorded as 96×96, which is the file's real size. A sheet that is missing from the manifest still falls back to the old 32×40 cell so the hall can boot.

Placed forge sprites are drawn on the hall at the saved point, on the saved layer, playing the saved cycle. They do not walk and they do not collide.

## AI assist

Off by default. Settings stores a base URL, a model name, and an API key in `localStorage` only. Nothing in this repo contains a key. When you ask for cycle names, a type, or a lore line, the browser posts to the local API, which forwards a chat-completions request to `base URL + /chat/completions` and does not log the prompt or the key. The converter shows a warning that a free provider may be able to read the prompt. Import, preview, and Add to Keep all work with the toggle left off.

## Checks

```bash
npm test
npm run typecheck
```

From `ui-v2/`, `npm run typecheck`, `npm test`, and `npm run build:box` still cover the hall, including the manifest test.
