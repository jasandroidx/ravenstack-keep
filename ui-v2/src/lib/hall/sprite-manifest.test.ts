import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { HALL_NPCS, RAVENLORD_SKINS } from "./world.ts";
import {
  frameSizeFor,
  historicalCardinalCycles,
  npcAnimKey,
  parseManifest,
  spriteBySrc,
  type SpriteManifest,
} from "./sprite-manifest.ts";

const raw = JSON.parse(
  readFileSync(new URL("../../../public/hall/sprites/manifest.json", import.meta.url), "utf8"),
) as unknown;
const manifest: SpriteManifest = parseManifest(raw);

test("every hall skin and actor sheet has a manifest frame size", () => {
  for (const skin of RAVENLORD_SKINS) {
    const entry = spriteBySrc(manifest, skin.src);
    assert.ok(entry, `missing manifest entry for ${skin.src}`);
    assert.deepEqual(frameSizeFor(manifest, skin.src), { frameWidth: 32, frameHeight: 40 });
    assert.ok(entry.cycles.some((cycle) => cycle.name === "walk-right" && cycle.start === 8 && cycle.end === 11));
  }
  for (const npc of HALL_NPCS) {
    if (!npc.actor) continue;
    const entry = spriteBySrc(manifest, npc.actor);
    assert.ok(entry, `missing manifest entry for ${npc.id} ${npc.actor}`);
  }
  assert.deepEqual(frameSizeFor(manifest, "/hall/sprites/oracle-eye.png"), { frameWidth: 96, frameHeight: 96 });
  assert.equal(spriteBySrc(manifest, "/hall/sprites/raziel.png")?.frameWidth, 32);
});

test("a forge sheet is not forced back to 32x40", () => {
  const withForge = parseManifest({
    version: 1,
    sprites: [
      {
        id: "ember-wisp",
        src: "/hall/sprites/ember-wisp.png",
        frameWidth: 64,
        frameHeight: 64,
        cycles: [{ name: "Idle", start: 0, end: 5, frameRate: 8 }],
      },
    ],
    placements: [{ id: "ember-wisp-hall", spriteId: "ember-wisp", x: 900, y: 460, layer: 6, animation: "Idle" }],
  });
  assert.deepEqual(frameSizeFor(withForge, "/hall/sprites/ember-wisp.png"), { frameWidth: 64, frameHeight: 64 });
  assert.equal(withForge.placements[0]?.spriteId, "ember-wisp");
  assert.deepEqual(frameSizeFor(withForge, "/hall/sprites/not-listed.png"), { frameWidth: 32, frameHeight: 40 });
});

test("facing anim keys stay the ones the walkers already play", () => {
  assert.equal(npcAnimKey("raziel", "walk-right"), "npc-walk-raziel-right");
  assert.equal(npcAnimKey("raziel", "idle"), "npc-idle-raziel");
  assert.equal(npcAnimKey("raziel", "idle-up"), "npc-idle-raziel-up");
  const cardinal = historicalCardinalCycles(8);
  assert.ok(cardinal.some((cycle) => cycle.name === "walk-down" && cycle.frames?.[0] === 0 && cycle.frames?.[3] === 3));
});
