"use client";

// Why the order matters with alpha, and how smoke fades out before it touches something solid.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Choice, Facts, Slider } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Khói và những gì ở quanh nó",
    steps: [
      { name: "Thứ tự", explanation: "Lửa màu cam, khói màu xám. Lửa cộng màu, khói dùng alpha. Hãy đổi thứ tự vẽ, và nhìn chỗ chúng chồng lên nhau." },
      { name: "Mép mềm", explanation: "Nhìn từ bên cạnh, camera ở bên trái. Hình vuông của khói đâm vào một mặt dốc. Cột bên phải là thứ camera nhìn thấy. Kéo khoảng mờ dần để xóa đường cắt." },
    ],
    order: "Thứ tự vẽ", orders: ["Khói, rồi lửa", "Lửa, rồi khói"], alpha: "Alpha của khói", left: "Ánh lửa còn lại", both: "Lửa và khói chồng lên nhau",
    soft: "Khoảng mờ dần", edge: "Khói tại đường cắt", side: "Khói và mặt dốc nhìn từ bên cạnh", sees: "Camera thấy",
  },
  en: {
    title: "Smoke and what is around it",
    steps: [
      { name: "Order", explanation: "The fire is orange, the smoke is gray. Fire adds its color, smoke uses alpha. Change the order, and watch the place where they overlap." },
      { name: "Soft edges", explanation: "Seen from the side, with the camera on the left. The square of the smoke goes into a slope. The column on the right is what the camera sees. Drag the fading distance to remove the cut." },
    ],
    order: "Order", orders: ["Smoke, then fire", "Fire, then smoke"], alpha: "Alpha of the smoke", left: "Light of the fire that is left", both: "Fire and smoke that overlap",
    soft: "Fading distance", edge: "Smoke at the cut", side: "The smoke and a slope, seen from the side", sees: "Camera sees",
  },
};

const BEHIND = [90, 84, 80], FIRE = [150, 70, 15], SMOKE = [40, 40, 42];
const rgb = (color: number[]) => `rgb(${color.map((value) => Math.min(255, Math.round(value))).join(" ")})`;

export function SmokeSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [order, setOrder] = useState(0);
  const [alpha, setAlpha] = useState(0.7);
  const [soft, setSoft] = useState(0);
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        if (step === 1) {
          // The smoke is 8 units away. The slope comes closer further down, and they meet at the height 9.
          const solidAt = (y: number) => 8 + (9 - y), rows = 40, height = 10 / rows;
          const smokeAt = (y: number) => {
            const gap = solidAt(y) - 8;
            return gap <= 0 ? 0 : soft === 0 ? 1 : Math.min(1, gap / (soft * 4)); // 4 units are 1 meter
          };
          const atCut = Math.round(smokeAt(9 - 0.01) * 100);
          const facts: [string, string][] = [[t.edge, `${atCut}%`]];
          return (
            <>
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.side}. ${facts[0].join(": ")}`}>
                <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
                <path d="M12 5L3 14H12Z" fill="#8a5a2c" />
                {Array.from({ length: rows }, (_, i) => {
                  const y = 4 + i * height, opacity = smokeAt(y + height / 2);
                  return (
                    <g key={i}>
                      <rect x="7.75" y={y} width="0.5" height={height} shapeRendering="crispEdges" fill="#c9d4f5" opacity={0.15 + 0.85 * opacity} />
                      <rect x="13" y={y} width="2.6" height={height} shapeRendering="crispEdges" fill={rgb([138, 90, 44].map((value, c) => value * (1 - 0.8 * opacity) + [201, 212, 245][c] * 0.8 * opacity))} />
                    </g>
                  );
                })}
                <path d="M0.8 9L7.6 4M0.8 9L7.6 9" stroke="#39415c" strokeWidth="0.1" />
                <circle cx="0.9" cy="9" r="0.5" fill="#ffb454" />
                <text className="small" style={{ textAnchor: "end" }} x="15.6" y="2.8">{t.sees}</text>
              </svg>
              <div className="data">
                <Facts facts={facts} />
                <Slider label={t.soft} value={soft} min={0} max={1} step={0.2} unit=" m" onChange={setSoft} />
              </div>
            </>
          );
        }
        const addFire = (color: number[]) => color.map((value, i) => value + FIRE[i]);
        const addSmoke = (color: number[]) => color.map((value, i) => value * (1 - alpha) + SMOKE[i] * alpha);
        const overlap = order === 0 ? addFire(addSmoke(BEHIND)) : addSmoke(addFire(BEHIND));
        const facts: [string, string][] = [[t.left, `${Math.round((order === 0 ? 1 : 1 - alpha) * 100)}%`]];
        return (
          <>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.both}. ${facts[0].join(": ")}`}>
              <rect width={SIZE} height={SIZE} fill={rgb(BEHIND)} />
              <circle cx="5.8" cy="8" r="4.4" fill={rgb(addFire(BEHIND))} />
              <circle cx="10.2" cy="8" r="4.4" fill={rgb(addSmoke(BEHIND))} />
              <path d="M8 4.19A4.4 4.4 0 0 1 8 11.81A4.4 4.4 0 0 1 8 4.19Z" fill={rgb(overlap)} />
            </svg>
            <div className="data">
              <Facts facts={facts} />
              <Choice label={t.order} value={order} options={t.orders} onChange={setOrder} />
              <Slider label={t.alpha} value={alpha} min={0} max={1} step={0.1} onChange={setAlpha} />
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
