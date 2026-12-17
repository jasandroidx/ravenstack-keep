import * as Phaser from "phaser";
import { useEffect, useRef } from "react";
import type { Cycle } from "@/core/types";

type Props = {
  pngUrl: string | null;
  frameWidth: number;
  frameHeight: number;
  cycle: Cycle | null;
  playing: boolean;
};

/**
 * Phaser 3.90 preview. The sheet is loaded as a spritesheet using the converted
 * cell size — the same call the hall will make — and the selected cycle is an
 * animation over that sheet.
 */
export function SpriteStage({ pngUrl, frameWidth, frameHeight, cycle, playing }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const sprite = useRef<Phaser.GameObjects.Sprite | null>(null);
  const playingRef = useRef(playing);
  playingRef.current = playing;

  useEffect(() => {
    const parent = host.current;
    if (!parent || !pngUrl || !cycle || frameWidth < 1 || frameHeight < 1) return;
    let game: Phaser.Game | null = null;
    let cancelled = false;
    const boot = () => {
      if (cancelled || !parent.isConnected) return;
      game = new Phaser.Game({
        type: Phaser.CANVAS,
        parent,
        width: parent.clientWidth || 480,
        height: parent.clientHeight || 360,
        backgroundColor: "#14110e",
        banner: false,
        audio: { noAudio: true },
        render: { pixelArt: true, antialias: false },
        scene: {
          preload(this: Phaser.Scene) {
            this.load.spritesheet("sheet", pngUrl, { frameWidth, frameHeight });
          },
          create(this: Phaser.Scene) {
            const width = this.scale.width;
            const height = this.scale.height;
            const gfx = this.add.graphics();
            gfx.fillStyle(0x1c1814, 1);
            for (let y = 0; y < height; y += 16) {
              for (let x = 0; x < width; x += 16) {
                if ((x + y) / 16 % 2 === 0) gfx.fillRect(x, y, 16, 16);
              }
            }
            const fit = Math.min(220 / frameWidth, 220 / frameHeight, 6);
            const spr = this.add.sprite(width / 2, height / 2 + 8, "sheet", cycle.frames[0] ?? 0);
            spr.setScale(fit);
            const animFrames = cycle.frames.length
              ? this.anims.generateFrameNumbers("sheet", { frames: cycle.frames })
              : this.anims.generateFrameNumbers("sheet", { start: cycle.start, end: cycle.end });
            this.anims.create({
              key: "cycle",
              frames: animFrames,
              frameRate: Math.max(1, cycle.frameRate),
              repeat: -1,
            });
            spr.play("cycle");
            if (!playingRef.current) spr.anims.pause();
            sprite.current = spr;
            this.add
              .text(16, height - 28, `${frameWidth}×${frameHeight}  ·  ${cycle.name}  ·  ${cycle.frames.length || cycle.end - cycle.start + 1} frames`, {
                fontFamily: "Outfit, sans-serif",
                fontSize: "12px",
                color: "#f3eee6",
                backgroundColor: "#100e0ccc",
                padding: { x: 8, y: 4 },
              })
              .setDepth(2);
          },
        },
      });
    };
    boot();
    return () => {
      cancelled = true;
      sprite.current = null;
      game?.destroy(true);
      parent.replaceChildren();
    };
  }, [pngUrl, frameWidth, frameHeight, cycle]);

  useEffect(() => {
    const spr = sprite.current;
    if (!spr?.anims) return;
    if (playing) {
      if (spr.anims.isPaused) spr.anims.resume();
      else if (!spr.anims.isPlaying) spr.play("cycle");
    } else {
      spr.anims.pause();
    }
  }, [playing]);

  return <div ref={host} className="h-full min-h-[320px] w-full" />;
}
