// Draws content/lessons/_assets/crate.png, the texture of Milestone B. Made here, so the project owns it.
// Run from the repository root after `npm ci`: node scripts/make-crate.mjs
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const { PNG } = createRequire(new URL("../run-service/package.json", import.meta.url))("pngjs");
const SIZE = 256, FRAME = 34, PLANKS = 5;

/** The same numbers on every machine, between 0 and 1. */
const random = (x, y) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
};
const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
function noise(x, y) {
  const [i, j] = [Math.floor(x), Math.floor(y)], [u, v] = [smooth(x - i), smooth(y - j)];
  return mix(mix(random(i, j), random(i + 1, j), u), mix(random(i, j + 1), random(i + 1, j + 1), u), v);
}
/** Brightness of a board at `along` its length and `across` it. `board` makes each one different. */
const grain = (along, across, board) =>
  0.9 + 0.13 * random(board, 7) +
  0.16 * (noise(along / 45 + board * 9, across / 2.6) - 0.5) +
  0.10 * Math.sin(across / 2.2 + 5 * noise(along / 60, across / 14 + board * 5));
/** Dark at both edges of a board, and a little light just inside. */
const edge = (distance) => (distance < 1.5 ? 0.45 : distance < 3.5 ? 1.12 : 1);

function brightnessAt(x, y) {
  const border = Math.min(x, y, SIZE - 1 - x, SIZE - 1 - y);
  if (border < FRAME) {
    const horizontal = Math.min(y, SIZE - 1 - y) === border;
    const [along, board] = horizontal ? [x, y < FRAME ? 20 : 21] : [y, x < FRAME ? 22 : 23];
    const mitre = Math.abs(Math.min(x, SIZE - 1 - x) - Math.min(y, SIZE - 1 - y)) / Math.SQRT2;
    const nail = Math.hypot(Math.min(x, SIZE - 1 - x) - 17, Math.min(y, SIZE - 1 - y) - 42);
    if (nail < 3.5) return nail < 2 ? 0.4 : 0.55;
    return 1.08 * grain(along, border, board) * Math.min(edge(border), edge(FRAME - border), mitre < 1 ? 0.55 : 2);
  }
  const fromBrace = Math.abs(x - y) / Math.SQRT2;
  if (fromBrace < 17) return 1.04 * grain((x + y) / Math.SQRT2, (x - y) / Math.SQRT2, 30) * edge(17 - fromBrace);
  const width = (SIZE - 2 * FRAME) / PLANKS, plank = Math.floor((x - FRAME) / width), inside = (x - FRAME) % width;
  const shade = Math.min(1, 0.62 + Math.min(border - FRAME, fromBrace - 17) / 22);
  return 0.84 * shade * grain(y, inside, plank) * edge(Math.min(inside, width - inside));
}

const png = new PNG({ width: SIZE, height: SIZE });
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const light = brightnessAt(x, y);
    png.data.set([...[196, 139, 82].map((c) => Math.max(0, Math.min(255, Math.round(c * light)))), 255], (y * SIZE + x) * 4);
  }
}
writeFileSync("content/lessons/_assets/crate.png", PNG.sync.write(png, { colorType: 2 }));
