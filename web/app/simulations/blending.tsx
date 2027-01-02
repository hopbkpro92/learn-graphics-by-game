"use client";

// Why a billboard turns with the camera, and what blending and depth writes do to glowing squares that overlap.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Checkbox, Facts, Slider } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Billboard và blending",
    steps: [
      { name: "Billboard", explanation: "Nhìn từ trên xuống: camera đi vòng quanh một hạt. Đường vàng là hình vuông nhìn từ cạnh trên. Khi tắt billboard, hình vuông đứng yên và hẹp dần trong mắt camera." },
      { name: "Cộng màu", explanation: "Ba tia lửa, tia gần nhất được vẽ trước. Hãy thử cả bốn cách kết hợp, và xem các góc của hình vuông." },
    ],
    angle: "Góc của camera", billboard: "Billboard", width: "Bề rộng nhìn thấy", around: "Camera và hình vuông nhìn từ trên xuống",
    blending: "Blending", depth: "Ghi depth", sum: "Số tia góp màu tại dấu cộng", drawing: "Ba tia lửa chồng lên nhau",
  },
  en: {
    title: "Billboards and blending",
    steps: [
      { name: "Billboard", explanation: "Seen from above: the camera walks around a particle. The yellow line is the upper edge of its square. Without a billboard, the square stands still, and gets narrower for the camera." },
      { name: "Adding colors", explanation: "Three sparks, and the closest one is drawn first. Try all four combinations, and watch the corners of the squares." },
    ],
    angle: "Angle of the camera", billboard: "Billboard", width: "Visible width", around: "The camera and the square, seen from above",
    blending: "Blending", depth: "Write depth", sum: "Sparks that add color at the plus sign", drawing: "Three sparks that overlap",
  },
};

// In the order in which they are drawn: the closest one first
const SPARKS = [{ x: 6, y: 9.5 }, { x: 10, y: 9 }, { x: 8, y: 5.5 }];
const RADIUS = 4.5, CELL = 0.5, PROBE = { x: 8.25, y: 8.25 }, BEHIND = [30, 36, 56], SPARK = [255, 130, 40];

/** The color of one place in the picture, and how many sparks are part of it. */
function pixel(x: number, y: number, blending: boolean, depth: boolean) {
  let color = BEHIND, sparks = 0;
  for (const spark of SPARKS) {
    const [dx, dy] = [(x - spark.x) / RADIUS, (y - spark.y) / RADIUS];
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) continue;
    const glow = Math.max(0, 1 - Math.hypot(dx, dy)) ** 2 * 1.6;
    const added = SPARK.map((value) => value * glow);
    color = blending ? color.map((value, i) => value + added[i]) : added;
    sparks = blending ? sparks + (glow > 0 ? 1 : 0) : 1;
    if (depth) break; // The ones after this are further away, so the depth test removes them
  }
  return { color: `rgb(${color.map((value) => Math.min(255, Math.round(value))).join(" ")})`, sparks };
}

export function BlendingSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [angle, setAngle] = useState(30);
  const [billboard, setBillboard] = useState(true);
  const [blending, setBlending] = useState(false);
  const [depth, setDepth] = useState(true);
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        if (step === 1) {
          const cells = SIZE / CELL;
          const facts: [string, string][] = [[t.sum, String(pixel(PROBE.x, PROBE.y, blending, depth).sparks)]];
          return (
            <>
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.drawing}. ${facts[0].join(": ")}`}>
                {Array.from({ length: cells * cells }, (_, i) => {
                  const [x, y] = [(i % cells) * CELL, Math.floor(i / cells) * CELL];
                  return <rect key={i} x={x} y={y} width={CELL} height={CELL} shapeRendering="crispEdges" fill={pixel(x + CELL / 2, y + CELL / 2, blending, depth).color} />;
                })}
                <path d={`M${PROBE.x - 0.5} ${PROBE.y}h1M${PROBE.x} ${PROBE.y - 0.5}v1`} stroke="#fff" strokeWidth="0.14" />
              </svg>
              <div className="data">
                <Facts facts={facts} />
                <Checkbox checked={blending} onChange={setBlending}>{t.blending}</Checkbox>
                <Checkbox checked={depth} onChange={setDepth}>{t.depth}</Checkbox>
              </div>
            </>
          );
        }
        const radians = (angle / 180) * Math.PI, middle = SIZE / 2, [sin, cos] = [Math.sin(radians), Math.cos(radians)];
        const eye = { x: middle + 6 * sin, y: middle + 6 * cos };
        const [dx, dy] = billboard ? [2.2 * cos, -2.2 * sin] : [2.2, 0];
        const width = billboard ? 100 : Math.round(Math.abs(cos) * 100);
        const facts: [string, string][] = [[t.width, `${width}%`]];
        return (
          <>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.around}. ${facts[0].join(": ")}`}>
              <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
              <circle cx={middle} cy={middle} r="6" fill="none" stroke="#39415c" strokeWidth="0.1" />
              <path d={`M${eye.x} ${eye.y}L${middle - dx} ${middle - dy}M${eye.x} ${eye.y}L${middle + dx} ${middle + dy}`} stroke="#c9d4f5" strokeWidth="0.08" />
              <path d={`M${middle - dx} ${middle - dy}L${middle + dx} ${middle + dy}`} stroke="#ffd75e" strokeWidth="0.4" />
              <circle cx={middle} cy={middle} r="0.35" fill="#f26a1b" />
              <circle cx={eye.x} cy={eye.y} r="0.6" fill="#c9d4f5" />
            </svg>
            <div className="data">
              <Facts facts={facts} />
              <Slider label={t.angle} value={angle} min={0} max={90} step={10} unit="°" onChange={setAngle} />
              <Checkbox checked={billboard} onChange={setBillboard}>{t.billboard}</Checkbox>
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
