import { readFile } from "node:fs/promises";
import path from "node:path";
import { convertFiles } from "../src/core/convert";
import { encodePng } from "../src/core/png";
import { SPRITE_TYPES, type SpriteType } from "../src/core/types";
import { saveSprite, spritesRoot } from "../server/library";

function help(): string {
  return `keep-forge — write a sprite into the Ravenstack hall manifest

Usage
  keep-forge add <file> --type creature|spell|item|prop --id <name>

The file may be a BAM (v1, BAMC, or v2 with a MOS####.PVRZ beside it),
a Workbench sheet+JSON zip, or a raw grid PNG. The command writes
<id>.png, <id>.json, and a manifest entry under the hall sprites directory.

Options
  --type   creature, spell, item, or prop
  --id     manifest id (lowercase, digits, hyphens)
  --dir    sprites directory (default: ui-v2/public/hall/sprites, or KEEP_FORGE_SPRITES_DIR)

AI assist is a browser setting. This command never calls a model.
`;
}

function arg(name: string, argv: string[]): string | undefined {
  const index = argv.indexOf(name);
  if (index < 0) return undefined;
  return argv[index + 1];
}

function isType(value: string | undefined): value is SpriteType {
  return !!value && (SPRITE_TYPES as readonly string[]).includes(value);
}

async function add(argv: string[]): Promise<void> {
  const file = argv.find((token) => !token.startsWith("--") && token !== "add");
  const type = arg("--type", argv);
  const id = arg("--id", argv);
  const dir = arg("--dir", argv);
  if (!file || !isType(type) || !id) {
    process.stderr.write(help());
    process.exitCode = 1;
    return;
  }
  if (dir) process.env.KEEP_FORGE_SPRITES_DIR = path.resolve(dir);
  const bytes = new Uint8Array(await readFile(file));
  const companions = [];
  const pvrz = arg("--pvrz", argv);
  if (pvrz) companions.push({ name: path.basename(pvrz), bytes: new Uint8Array(await readFile(pvrz)) });
  const sprite = await convertFiles([{ name: path.basename(file), bytes }, ...companions], { id, type });
  const png = await encodePng(sprite.sheetRgba, sprite.sheetWidth, sprite.sheetHeight);
  await saveSprite({
    id: sprite.id,
    type: sprite.type,
    label: sprite.label,
    sourceName: sprite.sourceName,
    sourceKind: sprite.sourceKind,
    frameWidth: sprite.frameWidth,
    frameHeight: sprite.frameHeight,
    frameCount: sprite.sourceFrames.length,
    columns: sprite.columns,
    rows: sprite.rows,
    sheetWidth: sprite.sheetWidth,
    sheetHeight: sprite.sheetHeight,
    anchor: sprite.anchor,
    scale: sprite.scale,
    tags: sprite.tags,
    lore: sprite.lore,
    cycles: sprite.cycles,
    frames: sprite.frames,
    warnings: sprite.warnings,
    png,
    layout: "strip",
  });
  const root = spritesRoot();
  process.stdout.write(
    `${sprite.id}  ${sprite.sourceKind}  ${sprite.sourceFrames.length} frames  ${sprite.sheetWidth}×${sprite.sheetHeight}  cell ${sprite.frameWidth}×${sprite.frameHeight}\n` +
      `wrote ${path.join(root, `${sprite.id}.png`)}\n` +
      `manifest ${path.join(root, "manifest.json")}\n`,
  );
}

const argv = process.argv.slice(2);
const command = argv[0];
if (!command || command === "--help" || command === "-h" || command === "help") {
  process.stdout.write(help());
} else if (command === "add") {
  add(argv).catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : "keep-forge failed"}\n`);
    process.exitCode = 1;
  });
} else {
  process.stderr.write(`unknown command ${command}\n\n${help()}`);
  process.exitCode = 1;
}
