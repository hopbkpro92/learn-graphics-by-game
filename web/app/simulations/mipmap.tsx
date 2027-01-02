"use client";

// A floor with a repeating texture. Each pixel really samples the texture, and is compared with the average it should show.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Checkbox, Choice } from "./parts";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Từ texture đến mặt sàn ở xa",
    steps: [
      { name: "Copy vào level 0", explanation: "Ảnh gốc 16x16 nằm trong level 0. Các level khác đã có chỗ trong bộ nhớ nhưng còn trống." },
      { name: "Blit các level", explanation: "Mỗi level được thu nhỏ từ level ngay trước nó: mỗi pixel là trung bình của 2x2 pixel. Level cuối chỉ còn một màu." },
      { name: "Vẽ mặt sàn", explanation: "Hàng trên cùng ở xa nhất. Tắt mipmap để thấy phía xa bị nhiễu. Độ lệch là khoảng cách đến màu mà pixel đáng ra phải có." },
    ],
    level: (level: number, size: number) => `Level ${level}: ${size}x${size}`, floor: "Mặt sàn", notYet: "chưa vẽ", useMips: "Dùng mipmap (maxLod)", filter: "Filter", filters: ["NEAREST: texel gần nhất", "LINEAR: trộn các texel"],
    farthest: "Hàng xa nhất: một pixel phủ", texels: (count: string) => `${count} texel mỗi chiều`, used: "Level dùng ở hàng đó", error: "Độ lệch trung bình của phần xa",
  },
  en: {
    title: "From a texture to a floor in the distance",
    steps: [
      { name: "Copy into level 0", explanation: "The original 16x16 picture is in level 0. The other levels have their place in memory, but are still empty." },
      { name: "Blit the levels", explanation: "Each level is shrunk from the one right before it: each pixel is the average of 2x2 pixels. The last level is a single color." },
      { name: "Draw the floor", explanation: "The top row is the farthest. Turn off mipmaps to see noise in the distance. The error is how far a pixel is from the color it should have." },
    ],
    level: (level: number, size: number) => `Level ${level}: ${size}x${size}`, floor: "The floor", notYet: "not drawn yet", useMips: "Use mipmaps (maxLod)", filter: "Filter", filters: ["NEAREST: the nearest texel", "LINEAR: blend the texels"],
    farthest: "Farthest row: one pixel covers", texels: (count: string) => `${count} texels each way`, used: "Level used in that row", error: "Average error in the far half",
  },
};

const TEXELS = 16;
// Brightness from 0 to 1: a light frame around dark and light planks.
const PICTURE: number[] = Array.from({ length: TEXELS * TEXELS }, (_, i) => {
  const x = i % TEXELS;
  const y = Math.floor(i / TEXELS);
  if (Math.min(x, y, TEXELS - 1 - x, TEXELS - 1 - y) === 0) return 1;
  return x % 3 === 0 ? 0.1 : 0.55;
});
const LEVELS = [PICTURE];
for (let size = TEXELS / 2; size >= 1; size /= 2) {
  const before = LEVELS[LEVELS.length - 1];
  LEVELS.push(Array.from({ length: size * size }, (_, i) => {
    const corner = Math.floor(i / size) * 2 * size * 2 + (i % size) * 2;
    return (before[corner] + before[corner + 1] + before[corner + size * 2] + before[corner + size * 2 + 1]) / 4;
  }));
}

/** Reads one level at a place given in textures (1 is one whole repeat). */
function read(level: number, u: number, v: number, linear: boolean) {
  const size = TEXELS >> level;
  const texel = (x: number, y: number) => LEVELS[level][(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  const [x, y] = [u * size, v * size];
  if (!linear) return texel(Math.floor(x), Math.floor(y));
  const [left, top] = [Math.floor(x - 0.5), Math.floor(y - 0.5)];
  const [a, b] = [x - 0.5 - left, y - 0.5 - top];
  return (texel(left, top) * (1 - a) + texel(left + 1, top) * a) * (1 - b) + (texel(left, top + 1) * (1 - a) + texel(left + 1, top + 1) * a) * b;
}

const PIXELS = 24;
// Where the edges of a row are on the floor, counted in textures. Row 0 is the farthest.
const distanceAt = (row: number) => 30 / (row + 8);
const ROWS = Array.from({ length: PIXELS }, (_, row) => {
  const width = (distanceAt(row + 0.5) * 2.2) / PIXELS;
  const depth = distanceAt(row) - distanceAt(row + 1);
  const covered = Math.max(width, depth) * TEXELS;
  return { row, width, covered, level: Math.min(Math.max(Math.log2(covered), 0), LEVELS.length - 1) };
});

/** What a pixel should show: the average of everything it covers. */
const AVERAGES = ROWS.flatMap(({ row, width }) => Array.from({ length: PIXELS }, (_, x) => {
  let sum = 0;
  for (let i = 0; i < 64; i++) {
    sum += read(0, (x - PIXELS / 2 + ((i % 8) + 0.5) / 8) * width, distanceAt(row + (Math.floor(i / 8) + 0.5) / 8), false);
  }
  return sum / 64;
}));

function drawFloor(useMips: boolean, linear: boolean) {
  return ROWS.flatMap(({ row, width, level }) => Array.from({ length: PIXELS }, (_, x) => {
    const sample = (from: number) => read(from, (x - PIXELS / 2 + 0.5) * width, distanceAt(row + 0.5), linear);
    if (!useMips) return sample(0);
    if (!linear) return sample(Math.round(level));
    const [lower, upper] = [Math.floor(level), Math.ceil(level)];
    return sample(lower) + (sample(upper) - sample(lower)) * (level - lower);
  }));
}

const shade = (value: number) => `rgb(${[255, 190, 120].map((channel) => Math.round(channel * (0.15 + 0.85 * value))).join(" ")})`;

export function MipmapSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [useMips, setUseMips] = useState(true);
  const [filter, setFilter] = useState(1);
  const floor = drawFloor(useMips, filter === 1);
  const far = floor.slice(0, floor.length / 2);
  const error = far.reduce((sum, value, i) => sum + Math.abs(value - AVERAGES[i]), 0) / far.length;
  const farthest = ROWS[0];
  const picture = (values: number[], size: number, label: string, isEmpty: boolean) => (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      {!isEmpty && values.map((value, i) => <rect key={i} x={i % size} y={Math.floor(i / size)} width="1.02" height="1.02" fill={shade(value)} />)}
    </svg>
  );
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => (
        <>
          <div className="levels">
            {LEVELS.map((values, level) => {
              const size = TEXELS >> level;
              return <div key={level} style={{ width: `${30 / (level + 1) ** 0.7}%` }}>{picture(values, size, t.level(level, size), level > 0 && step === 0)}<p className="caption">{t.level(level, size)}</p></div>;
            })}
          </div>
          <div className="data">
            {picture(floor, PIXELS, step === 2 ? t.floor : `${t.floor}: ${t.notYet}`, step < 2)}
            <p className="caption">{step === 2 ? t.floor : `${t.floor}: ${t.notYet}`}</p>
            <table>
              <tbody>
                <tr><th scope="row">{t.farthest}</th><td>{t.texels(farthest.covered.toFixed(0))}</td></tr>
                <tr><th scope="row">{t.used}</th><td>{step < 2 ? "-" : useMips ? (filter === 1 ? farthest.level.toFixed(1) : Math.round(farthest.level)) : 0}</td></tr>
                <tr><th scope="row">{t.error}</th><td>{step < 2 ? "-" : `${(error * 100).toFixed(0)}%`}</td></tr>
              </tbody>
            </table>
            <Choice label={t.filter} value={filter} options={t.filters} onChange={setFilter} />
            <Checkbox checked={useMips} onChange={setUseMips}>{t.useMips}</Checkbox>
          </div>
        </>
      )}
    </SteppedSimulation>
  );
}
