// Makes the steel drum of Milestone C, barrel.glb, the same drum without its lid for the fire of Milestone D, open-barrel.glb,
// and the texture of both, barrel.png, in content/lessons/_assets. Made here, so the project owns them.
// Run from the repository root after `npm ci`: node scripts/make-barrel.mjs
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { mix, noise, random } from "./noise.mjs";

const { PNG } = createRequire(new URL("../run-service/package.json", import.meta.url))("pngjs");
const ASSETS = "content/lessons/_assets";
const SEGMENTS = 48, RADIUS = 0.4, HEIGHT = 1.2; // It stands on y = 0. A crate is 1 wide.
const SIZE = 256, LID = 64; // The side takes the texture down to SIZE - LID. Below it, at the left, is the lid.

/** Lines of [radius, y], from the bottom up. Normals are smooth along a line, and there is a sharp edge between two lines. */
function outline(open) {
  const rim = 0.02, side = [];
  for (let step = 0; step <= 30; step++) {
    const y = mix(rim * 2, HEIGHT - rim * 2, step / 30);
    const hoops = [1 / 3, 2 / 3].map((at) => Math.max(0, 1 - Math.abs(y / HEIGHT - at) / 0.05));
    side.push([RADIUS - 0.012 + 0.022 * Math.max(...hoops.map((t) => t * t * (3 - 2 * t))), y]);
  }
  const ring = (y) => Array.from({ length: 9 }, (_, i) => {
    const angle = mix(-Math.PI / 2, Math.PI / 2, i / 8);
    return [RADIUS - rim + rim * Math.cos(angle) + 0.004, y + rim * Math.sin(angle)];
  });
  const inside = RADIUS - rim, bottom = open ? 0.05 : HEIGHT - 0.03;
  return [
    [[0, 0.03], [inside, 0.03]],
    [[inside, 0.03], [inside, 0]],
    ring(rim),
    side,
    ring(HEIGHT - rim),
    [[inside, HEIGHT], [inside, bottom]],
    [[inside, bottom], [0, bottom]],
  ];
}

function makeModel(name, open) {
  const positions = [], normals = [], uvs = [], indices = [];
  for (const line of outline(open)) {
    const first = positions.length / 3, flat = line.every(([, y]) => y === line[0][1]);
    const inwards = !flat && line[1][1] < line[0][1];
    const slopes = line.slice(1).map(([r, y], i) => [y - line[i][1], line[i][0] - r]); // At a right angle to each piece, outwards
    line.forEach(([radius, y], row) => {
      const near = slopes.slice(Math.max(0, row - 1), row + 1);
      const [nr, ny] = [0, 1].map((axis) => near.reduce((sum, slope) => sum + slope[axis], 0));
      const length = Math.hypot(nr, ny);
      for (let segment = 0; segment <= SEGMENTS; segment++) {
        const turn = (segment % SEGMENTS) / SEGMENTS * 2 * Math.PI, [c, s] = [Math.cos(turn), Math.sin(turn)];
        positions.push(radius * c, y, radius * s);
        normals.push(nr / length * c, ny / length, nr / length * s);
        const middle = LID / 2 / SIZE, out = middle * 0.94 * radius / RADIUS;
        if (flat) uvs.push(middle + out * c, 1 - middle + out * s);
        // The inside of the open drum takes the part below the yellow band
        else uvs.push(1 - segment / SEGMENTS, (open && inwards ? mix(0.6, 1, 1 - y / HEIGHT) : 1 - y / HEIGHT) * (1 - LID / SIZE - 0.02) + 0.01);
      }
    });
    for (let row = 0; row + 1 < line.length; row++) {
      for (let segment = 0; segment < SEGMENTS; segment++) {
        const a = first + row * (SEGMENTS + 1) + segment, above = a + SEGMENTS + 1;
        if (line[row][0] > 0) indices.push(a, above, a + 1); // Counterclockwise from outside, as glTF wants it
        if (line[row + 1][0] > 0) indices.push(a + 1, above, above + 1);
      }
    }
  }

  const parts = [new Uint16Array(indices), new Float32Array(positions), new Float32Array(normals), new Float32Array(uvs)].map((array) => Buffer.from(array.buffer));
  let offset = 0;
  const bufferViews = parts.map((part, index) => {
    const view = { buffer: 0, byteOffset: offset, byteLength: part.length, target: index ? 34962 : 34963 };
    offset += part.length;
    return view;
  });
  const axis = (i, pick) => pick(...Array.from({ length: positions.length / 3 }, (_, v) => Math.fround(positions[v * 3 + i])));
  const count = positions.length / 3;
  const gltf = {
    asset: { version: "2.0", generator: "scripts/make-barrel.mjs" },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 1, NORMAL: 2, TEXCOORD_0: 3 }, indices: 0, material: 0 }] }],
    materials: [{ name: "steel", pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.5 } }],
    textures: [{ source: 0 }], images: [{ uri: "barrel.png" }],
    accessors: [
      { bufferView: 0, componentType: 5123, count: indices.length, type: "SCALAR" },
      { bufferView: 1, componentType: 5126, count, type: "VEC3", min: [0, 1, 2].map((i) => axis(i, Math.min)), max: [0, 1, 2].map((i) => axis(i, Math.max)) },
      { bufferView: 2, componentType: 5126, count, type: "VEC3" },
      { bufferView: 3, componentType: 5126, count, type: "VEC2" },
    ],
    bufferViews, buffers: [{ byteLength: offset }],
  };
  const chunk = (type, data, fill) => {
    const padded = Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4, fill)]), head = Buffer.alloc(8);
    head.writeUInt32LE(padded.length, 0);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, padded]);
  };
  const chunks = Buffer.concat([chunk("JSON", Buffer.from(JSON.stringify(gltf)), " "), chunk("BIN\0", Buffer.concat(parts), 0)]);
  const header = Buffer.alloc(12);
  header.write("glTF", 0, "latin1");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + chunks.length, 8);
  writeFileSync(`${ASSETS}/${name}.glb`, Buffer.concat([header, chunks]));
  console.log(`${name}: ${count} vertices, ${indices.length / 3} triangles`);
}

makeModel("barrel", false);
makeModel("open-barrel", true);

const BLUE = [38, 92, 140], YELLOW = [214, 168, 52], RUST = [112, 62, 36];
function colorAt(x, y) {
  const side = y < SIZE - LID, wrap = (scale) => noise(x / scale, y / scale) * (1 - x / SIZE) + noise((x - SIZE) / scale, y / scale) * (x / SIZE);
  const grain = side ? 0.6 * wrap(16) + 0.4 * wrap(5) : 0.6 * noise(x / 16, y / 16 + 50) + 0.4 * noise(x / 5, y / 5 + 50);
  const at = y / (SIZE - LID);
  const paint = side && at > 0.42 && at < 0.58 ? YELLOW : BLUE;
  // Rust gathers at both ends, and at the edge of the lid.
  const edge = side ? Math.max(0, 1 - Math.min(at, 1 - at) / 0.16) : Math.max(0, Math.hypot(x - LID / 2, y - SIZE + LID / 2) / (LID / 2) - 0.6);
  const rust = Math.max(0, Math.min(1, (grain + edge * 0.3 - 0.68) * 9));
  const light = 0.9 + 0.2 * grain + 0.05 * (random(x, y) - 0.5);
  return paint.map((value, i) => Math.round(Math.max(0, Math.min(255, mix(value, RUST[i], rust) * light))));
}
const png = new PNG({ width: SIZE, height: SIZE });
for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) png.data.set([...colorAt(x, y), 255], (y * SIZE + x) * 4);
writeFileSync(`${ASSETS}/barrel.png`, PNG.sync.write(png, { colorType: 2 }));
