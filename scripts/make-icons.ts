/**
 * Generates original PWA PNG icons (no external assets) by rasterizing the GullyArc mark
 * with 3x3 supersampling and encoding PNG with node:zlib.
 * Usage: bun scripts/make-icons.ts
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w: number, h: number, rgba: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

type RGB = [number, number, number];
const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];

/** Color at normalized point (0..1) for the 64-unit favicon design; null = transparent. */
function sample(u: number, v: number, maskable: boolean): RGB | null {
  const x = u * 64;
  const y = v * 64;
  const inRound = (() => {
    if (maskable) return true;
    const r = 16;
    const cx = Math.min(Math.max(x, r), 64 - r);
    const cy = Math.min(Math.max(y, r), 64 - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  })();
  if (!inRound) return null;
  const sc = maskable ? 0.8 : 1;
  const X = (x - 32) / sc + 32;
  const Y = (y - 32) / sc + 32;
  const d = (cx: number, cy: number) => Math.hypot(X - cx, Y - cy);
  if (d(23.5, 26.5) < 2) return [255, 255, 255];
  if (d(26, 29) < 7.5) return hex("#fbf6ee");
  if (d(38.5, 27) < 6) return hex("#2775ca");
  if (d(34, 40) < 6.5) return hex("#18794e");
  const ring = d(32, 32);
  if (ring > 19.5 && ring < 22.5 && Math.floor(((Math.atan2(Y - 32, X - 32) + Math.PI) / (2 * Math.PI)) * 24) % 2 === 0) return hex("#f59e0b");
  return hex("#b4532f");
}

function render(size: number, maskable: boolean): Buffer {
  const px = new Uint8Array(size * size * 4);
  const S = 3;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const c = sample((x + (sx + 0.5) / S) / size, (y + (sy + 0.5) / S) / size, maskable);
          if (c) { r += c[0]; g += c[1]; b += c[2]; a += 1; }
        }
      }
      const i = (y * size + x) * 4;
      if (a) { px[i] = r / a; px[i + 1] = g / a; px[i + 2] = b / a; px[i + 3] = (a / (S * S)) * 255; }
    }
  }
  return png(size, size, px);
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", render(192, false));
writeFileSync("public/icons/icon-512.png", render(512, false));
writeFileSync("public/icons/maskable-512.png", render(512, true));
console.log("icons written");
