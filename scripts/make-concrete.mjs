// Draws content/lessons/_assets/concrete.png, the floor and the walls of Milestone C. Made here, so the project owns it.
// Run from the repository root after `npm ci`: node scripts/make-concrete.mjs
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { noise, random } from "./noise.mjs";

const { PNG } = createRequire(new URL("../run-service/package.json", import.meta.url))("pngjs");
const SIZE = 256;

/** Noise whose right edge fits its left edge, and its bottom its top, so the picture can be repeated. */
function repeating(x, y, cells) {
  const [u, v] = [(x / SIZE) * cells, (y / SIZE) * cells], [right, down] = [x / SIZE, y / SIZE];
  return (noise(u, v) * (1 - right) + noise(u - cells, v) * right) * (1 - down) + (noise(u, v - cells) * (1 - right) + noise(u - cells, v - cells) * right) * down;
}

const png = new PNG({ width: SIZE, height: SIZE });
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const joint = Math.min(x, y, SIZE - 1 - x, SIZE - 1 - y); // Each picture is one slab
    const pit = random(x >> 1, y >> 1) > 0.992 ? 0.82 : 1;
    const light = (0.78 + 0.22 * repeating(x, y, 5) + 0.16 * repeating(x, y, 22) + 0.06 * (random(x, y) - 0.5)) * pit * (joint < 2 ? 0.6 : joint < 4 ? 1.06 : 1);
    png.data.set([...[172, 168, 160].map((c) => Math.max(0, Math.min(255, Math.round(c * light)))), 255], (y * SIZE + x) * 4);
  }
}
writeFileSync("content/lessons/_assets/concrete.png", PNG.sync.write(png, { colorType: 2 }));
