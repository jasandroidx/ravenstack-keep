import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { encodePng } from "../src/core/png";
import { readManifest, removeSprite, savePlacement, saveSprite } from "./library";

const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempRoot(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "keep-forge-"));
  dirs.push(dir);
  return dir;
}

describe("hall library writer", () => {
  it("writes a sheet, a sidecar, and a manifest entry, and refuses path ids", async () => {
    const root = await tempRoot();
    const png = await encodePng(new Uint8ClampedArray(4 * 4 * 4).fill(255), 4, 4);
    const manifest = await saveSprite(
      {
        id: "ember-wisp",
        type: "creature",
        frameWidth: 4,
        frameHeight: 4,
        frameCount: 1,
        columns: 1,
        anchor: { x: 0.5, y: 1 },
        scale: 1,
        tags: ["demo"],
        cycles: [{ name: "Idle", start: 0, end: 0, frameRate: 8, repeat: 0, frames: [0] }],
        png,
      },
      root,
    );
    expect(manifest.sprites.map((sprite) => sprite.id)).toEqual(["ember-wisp"]);
    expect(manifest.sprites[0]!.frameWidth).toBe(4);
    expect(manifest.sprites[0]!.src).toBe("/hall/sprites/ember-wisp.png");
    const onDisk = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8")) as { sprites: { id: string }[] };
    expect(onDisk.sprites[0]!.id).toBe("ember-wisp");
    await expect(saveSprite({ ...manifestSave(png), id: "../nope" }, root)).rejects.toThrow(/id must be/);
  });

  it("does not overwrite a legacy sheet and can place a forge sprite", async () => {
    const root = await tempRoot();
    const png = await encodePng(new Uint8ClampedArray(4 * 4 * 4), 4, 4);
    await writeFile(
      path.join(root, "manifest.json"),
      JSON.stringify({
        version: 1,
        sprites: [
          {
            id: "raziel",
            type: "creature",
            src: "/hall/sprites/raziel.png",
            frameWidth: 32,
            frameHeight: 40,
            frameCount: 16,
            columns: 4,
            anchor: { x: 0.5, y: 0.5 },
            scale: 1,
            tags: ["legacy"],
            cycles: [{ name: "Idle", start: 0, end: 0, frameRate: 8, repeat: 0, frames: [0] }],
          },
        ],
        placements: [],
      }),
    );
    await expect(saveSprite({ ...manifestSave(png), id: "raziel" }, root)).rejects.toThrow(/legacy/);
    await expect(removeSprite("raziel", root)).rejects.toThrow(/legacy/);
    await saveSprite({ ...manifestSave(png), id: "ember-wisp" }, root);
    const placed = await savePlacement(
      { id: "ember-wisp-hall", spriteId: "ember-wisp", x: 900, y: 460, layer: 6, animation: "Idle" },
      root,
    );
    expect(placed.placements).toHaveLength(1);
    expect(placed.sprites.map((sprite) => sprite.id)).toEqual(["raziel", "ember-wisp"]);
  });
});

function manifestSave(png: Uint8Array) {
  return {
    id: "sprite",
    type: "creature" as const,
    frameWidth: 4,
    frameHeight: 4,
    columns: 1,
    anchor: { x: 0.5, y: 0.5 },
    scale: 1,
    tags: [] as string[],
    cycles: [{ name: "Idle", start: 0, end: 0, frameRate: 8, repeat: 0, frames: [0] }],
    png,
  };
}
