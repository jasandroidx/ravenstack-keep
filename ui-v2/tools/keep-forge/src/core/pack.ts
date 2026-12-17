import { sheetLayout } from "../vendor/sheet";
import type { SheetFrame, SourceFrame } from "./types";

export type PackedSheet = {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  columns: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  frames: SheetFrame[];
};

function blitCentered(
  dest: Uint8ClampedArray,
  destWidth: number,
  cellX: number,
  cellY: number,
  cellW: number,
  cellH: number,
  src: SourceFrame,
): { frameX: number; frameY: number; frameW: number; frameH: number } {
  const offsetX = Math.floor((cellW - src.width) / 2);
  const offsetY = Math.floor((cellH - src.height) / 2);
  const srcX0 = Math.max(0, -offsetX);
  const srcY0 = Math.max(0, -offsetY);
  const destX0 = cellX + Math.max(0, offsetX);
  const destY0 = cellY + Math.max(0, offsetY);
  const copyW = Math.min(src.width - srcX0, cellX + cellW - destX0);
  const copyH = Math.min(src.height - srcY0, cellY + cellH - destY0);
  for (let y = 0; y < copyH; y += 1) {
    const srcRow = ((srcY0 + y) * src.width + srcX0) * 4;
    const destRow = ((destY0 + y) * destWidth + destX0) * 4;
    dest.set(src.rgba.subarray(srcRow, srcRow + copyW * 4), destRow);
  }
  return {
    frameX: cellX + offsetX,
    frameY: cellY + offsetY,
    frameW: src.width,
    frameH: src.height,
  };
}

/**
 * Pad every frame into one cell and lay the cells out with the vendored
 * `sheetLayout` (raven-workbench `src/lib/sheet.ts`). Equal frames stay
 * pixel-identical: a 64×64 frame in a 64×64 cell is copied with no offset,
 * which is how ember-wisp becomes a 1856×64 strip.
 */
export function packSheet(
  frames: SourceFrame[],
  options: { cellWidth?: number; cellHeight?: number; maxWidth?: number } = {},
): PackedSheet {
  if (frames.length === 0) throw new Error("nothing to pack: the source has no frames");
  const cellWidth = options.cellWidth ?? Math.max(...frames.map((frame) => frame.width));
  const cellHeight = options.cellHeight ?? Math.max(...frames.map((frame) => frame.height));
  if (!Number.isInteger(cellWidth) || !Number.isInteger(cellHeight) || cellWidth < 1 || cellHeight < 1) {
    throw new Error("frame size must be a positive integer");
  }
  if (cellWidth > 2048 || cellHeight > 2048) throw new Error("frame size is above 2048");
  const layout = sheetLayout(
    frames.map(() => ({ width: cellWidth, height: cellHeight })),
    { maxWidth: options.maxWidth ?? 4096, padding: 0 },
  );
  const rgba = new Uint8ClampedArray(layout.width * layout.height * 4);
  const sheetFrames: SheetFrame[] = layout.cells.map((cell, index) => {
    const src = frames[index];
    if (!src) throw new Error(`missing source frame ${index}`);
    const placed = blitCentered(rgba, layout.width, cell.x, cell.y, cell.w, cell.h, src);
    return {
      index,
      x: cell.x,
      y: cell.y,
      w: cell.w,
      h: cell.h,
      frameX: placed.frameX,
      frameY: placed.frameY,
      frameW: placed.frameW,
      frameH: placed.frameH,
      centerX: src.centerX,
      centerY: src.centerY,
    };
  });
  return {
    rgba,
    width: layout.width,
    height: layout.height,
    columns: layout.columns,
    rows: layout.rows,
    cellWidth,
    cellHeight,
    frames: sheetFrames,
  };
}

export function sliceGrid(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  frameWidth: number,
  frameHeight: number,
): SourceFrame[] {
  if (width % frameWidth !== 0 || height % frameHeight !== 0) {
    throw new Error(`${width}×${height} does not tile into ${frameWidth}×${frameHeight} cells`);
  }
  const columns = width / frameWidth;
  const rows = height / frameHeight;
  const frames: SourceFrame[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const frame = new Uint8ClampedArray(frameWidth * frameHeight * 4);
      for (let y = 0; y < frameHeight; y += 1) {
        const src = ((row * frameHeight + y) * width + column * frameWidth) * 4;
        frame.set(rgba.subarray(src, src + frameWidth * 4), y * frameWidth * 4);
      }
      frames.push({
        width: frameWidth,
        height: frameHeight,
        centerX: Math.floor(frameWidth / 2),
        centerY: Math.floor(frameHeight / 2),
        rgba: frame,
      });
    }
  }
  return frames;
}
