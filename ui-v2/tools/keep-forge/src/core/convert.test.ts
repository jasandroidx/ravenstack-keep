import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { zipStore } from "../vendor/zip";
import { convertFiles, sheetDocument } from "./convert";
import { encodePng } from "./png";
import { packSheet } from "./pack";
import type { SourceFrame } from "./types";

const demos = path.resolve(import.meta.dirname, "../../public/demos");

function demo(name: string): Uint8Array {
  return new Uint8Array(readFileSync(path.join(demos, name)));
}

describe("BAM conversion", () => {
  it("turns ember-wisp into a 29-frame 64×64 strip, 1856×64, with five named cycles", async () => {
    const sprite = await convertFiles([{ name: "ember-wisp.bam", bytes: demo("ember-wisp.bam") }]);
    expect(sprite.frameWidth).toBe(64);
    expect(sprite.frameHeight).toBe(64);
    expect(sprite.sourceFrames).toHaveLength(29);
    expect(sprite.sheetWidth).toBe(1856);
    expect(sprite.sheetHeight).toBe(64);
    expect(sprite.columns).toBe(29);
    expect(sprite.rows).toBe(1);
    expect(sprite.cycles.map((cycle) => cycle.name)).toEqual(["Idle", "Walk", "Attack", "Cast", "Hit"]);
    expect(sprite.cycles.map((cycle) => [cycle.start, cycle.end])).toEqual([
      [0, 5],
      [6, 13],
      [14, 18],
      [19, 25],
      [26, 28],
    ]);
    expect(sprite.type).toBe("creature");
    const opaque = sprite.sourceFrames[0]!.rgba.some((value, index) => index % 4 === 3 && value > 0);
    expect(opaque).toBe(true);
    const png = await encodePng(sprite.sheetRgba, sprite.sheetWidth, sprite.sheetHeight);
    expect(png[0]).toBe(0x89);
    expect(png[1]).toBe(0x50);
    const doc = JSON.parse(sheetDocument(sprite)) as { sheet: { width: number; height: number; cellWidth: number } };
    expect(doc.sheet).toMatchObject({ width: 1856, height: 64, cellWidth: 64 });
  });

  it("keeps emberlance at its own 96×64 cell", async () => {
    const sprite = await convertFiles([{ name: "emberlance.bam", bytes: demo("emberlance.bam") }]);
    expect(sprite.sourceFrames).toHaveLength(15);
    expect(sprite.frameWidth).toBe(96);
    expect(sprite.frameHeight).toBe(64);
    expect(sprite.sheetWidth).toBe(1440);
    expect(sprite.sheetHeight).toBe(64);
    expect(sprite.type).toBe("spell");
    expect(sprite.cycles.map((cycle) => cycle.name)).toEqual(["Charge", "Bolt", "Impact"]);
  });

  it("decodes the RVICON01 item as one 32×32 frame", async () => {
    const sprite = await convertFiles([{ name: "RVICON01.bam", bytes: demo("RVICON01.bam") }]);
    expect(sprite.sourceFrames).toHaveLength(1);
    expect(sprite.frameWidth).toBe(32);
    expect(sprite.frameHeight).toBe(32);
    expect(sprite.sheetWidth).toBe(32);
    expect(sprite.type).toBe("item");
  });

  it("decodes cinder-gate BAM v2 with its PVRZ page", async () => {
    const sprite = await convertFiles([
      { name: "cinder-gate.bam", bytes: demo("cinder-gate.bam") },
      { name: "MOS9000.PVRZ", bytes: demo("MOS9000.PVRZ") },
    ]);
    expect(sprite.sourceFrames).toHaveLength(3);
    expect(sprite.frameWidth).toBe(48);
    expect(sprite.frameHeight).toBe(48);
    expect(sprite.type).toBe("prop");
    expect(sprite.cycles).toHaveLength(1);
    expect(sprite.cycles[0]!.name).toBe("Open");
    expect(sprite.warnings.some((warning) => warning.includes("3 cycle"))).toBe(true);
  });
});

describe("sheet zip and raw png", () => {
  it("reads a Workbench-shaped sheet zip back into the same cell", async () => {
    const frames: SourceFrame[] = [0, 1].map((index) => {
      const rgba = new Uint8ClampedArray(8 * 8 * 4);
      rgba.fill(index === 0 ? 255 : 0);
      for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
      return { width: 8, height: 8, centerX: 4, centerY: 4, rgba };
    });
    const packed = packSheet(frames, { maxWidth: 64 });
    const png = await encodePng(packed.rgba, packed.width, packed.height);
    const json = JSON.stringify({
      schema: 1,
      label: "Dot",
      sequence: "Idle",
      animation: { fps: 8, loop: true },
      sheet: { width: packed.width, height: packed.height, columns: 2, rows: 1, cellWidth: 8, cellHeight: 8 },
      frames: packed.frames,
    });
    const zip = zipStore([
      { name: "dot-sheet.png", bytes: png },
      { name: "dot-sheet.json", bytes: new TextEncoder().encode(json) },
    ]);
    const sprite = await convertFiles([{ name: "dot-sheet.zip", bytes: zip }], { id: "dot", type: "prop" });
    expect(sprite.frameWidth).toBe(8);
    expect(sprite.frameHeight).toBe(8);
    expect(sprite.sourceFrames).toHaveLength(2);
    expect(sprite.cycles[0]!.name).toBe("Idle");
    expect(sprite.sheetWidth).toBe(16);
  });

  it("slices a 128×64 strip into two 64×64 frames", async () => {
    const rgba = new Uint8ClampedArray(128 * 64 * 4);
    rgba[3] = 255;
    const png = await encodePng(rgba, 128, 64);
    const sprite = await convertFiles([{ name: "strip.png", bytes: png }]);
    expect(sprite.frameWidth).toBe(64);
    expect(sprite.frameHeight).toBe(64);
    expect(sprite.sourceFrames).toHaveLength(2);
    expect(sprite.warnings[0]).toMatch(/horizontal strip/);
  });
});
