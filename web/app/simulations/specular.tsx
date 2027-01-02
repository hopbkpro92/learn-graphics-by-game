"use client";

// Where a highlight appears, how sharp it is, and how the lights are laid out in the uniform buffer.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Checkbox, Facts, Slider, Timeline } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Ánh phản chiếu của một chiếc đèn",
    steps: [
      { name: "Half vector", explanation: "Kéo mắt qua lại. Khi half vector trùng với normal, ánh sáng nảy thẳng vào mắt, và highlight đạt 100%." },
      { name: "Shininess", explanation: "Đây là một quả cầu bóng dưới cùng chiếc đèn. Kéo shininess: số lớn cho đốm nhỏ và sắc." },
      { name: "Byte trong buffer", explanation: "Hàng trên là chỗ C++ ghi hai chiếc đèn, hàng dưới là chỗ shader đọc. Bật alignas(16) để hai hàng khớp nhau." },
    ],
    light: "Góc của đèn", eye: "Góc của mắt", lamp: "Đèn", eyeName: "Mắt", normal: "Normal", half: "Half vector", between: "Giữa normal và half vector", highlight: "Highlight", drawing: "Đèn, mắt và half vector", ball: "Quả cầu bóng",
    wrote: "C++ ghi", read: "Shader đọc", position: "vị trí", color: "màu", size: "Mỗi đèn trong C++", reads: "Shader đọc màu của đèn 0", right: "đúng", wrong: "sai chỗ",
  },
  en: {
    title: "The reflection of a lamp",
    steps: [
      { name: "The half vector", explanation: "Move the eye back and forth. When the half vector points along the normal, the light bounces straight into the eye, and the highlight reaches 100%." },
      { name: "Shininess", explanation: "This is a shiny ball under the same lamp. Drag the shininess: a high one gives a small, sharp spot." },
      { name: "Bytes in the buffer", explanation: "The upper row is where C++ writes two lights, the lower row is where the shader reads them. Turn on alignas(16) to make them match." },
    ],
    light: "Angle of the lamp", eye: "Angle of the eye", lamp: "Lamp", eyeName: "Eye", normal: "Normal", half: "Half vector", between: "Between normal and half vector", highlight: "Highlight", drawing: "The lamp, the eye and the half vector", ball: "A shiny ball",
    wrote: "C++ writes", read: "The shader reads", position: "place", color: "color", size: "Each light in C++", reads: "The shader reads the color of light 0", right: "right", wrong: "from the wrong place",
  },
};

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function SpecularSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [light, setLight] = useState(-40);
  const [eye, setEye] = useState(20);
  const [shininess, setShininess] = useState(30);
  const [aligned, setAligned] = useState(false);
  const half = (light + eye) / 2;
  const ray = (degrees: number, length: number) => [8 + Math.sin(radians(degrees)) * length, 12.5 - Math.cos(radians(degrees)) * length];
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        if (step === 2) {
          const bars = (field: number, light: number) => [0, 1].flatMap((i) => [
            { from: i * light, to: i * light + 12, text: `${t.position} ${i}` },
            { from: i * light + field, to: i * light + field + 12, text: `${t.color} ${i}`, failed: !aligned && light === 24 },
          ]);
          const facts: [string, string][] = [[t.size, `${aligned ? 32 : 24} byte`], [t.reads, aligned ? t.right : t.wrong]];
          return (
            <>
              <Timeline lanes={[{ name: t.wrote, bars: aligned ? bars(16, 32) : bars(12, 24) }, { name: t.read, bars: bars(16, 32) }]} now={64} end={64} ticks={16} label={facts.map((fact) => fact.join(": ")).join(", ")} />
              <div className="data">
                <Facts facts={facts} />
                <Checkbox checked={aligned} onChange={setAligned}>alignas(16)</Checkbox>
              </div>
            </>
          );
        }
        const strength = Math.max(Math.cos(radians(half)), 0) ** shininess;
        const facts: [string, string][] = step === 0 ? [[t.between, `${Math.abs(half)}°`], [t.highlight, `${Math.round(strength * 100)}%`]] : [["Shininess", String(shininess)]];
        const arrow = (degrees: number, color: string, text: string, length: number) => {
          const [x, y] = ray(degrees, length), [tx, ty] = ray(degrees, length + 1);
          return <g><path d={`M8 12.5L${x} ${y}`} stroke={color} strokeWidth="0.16" /><text className="small" x={tx} y={ty}>{text}</text></g>;
        };
        // The ball is seen from the front, so the eye is at (0, 0, 1) and the lamp is up and to the left
        const lamp = [-0.5, 0.6, 0.62], middle = [lamp[0], lamp[1], lamp[2] + 1], size = Math.hypot(...middle), cells = 32;
        return (
          <>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${step === 0 ? t.drawing : t.ball}. ${facts.map((fact) => fact.join(": ")).join(", ")}`}>
              <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
              {step === 0 && <>
                <rect x="2" y="12.5" width="12" height="0.8" fill="#5b6ea8" />
                <ellipse cx="8" cy="12.9" rx="1.6" ry="0.35" fill="#fff" opacity={strength} />
                {arrow(0, "#8fa0cf", t.normal, 5.5)}
                {arrow(light, "#ffb454", t.lamp, 9)}
                {arrow(eye, "#7fd6a8", t.eyeName, 9)}
                {arrow(half, "#ff7a6b", t.half, 7.3)}
              </>}
              {step === 1 && Array.from({ length: cells * cells }, (_, i) => {
                const [column, row] = [i % cells, Math.floor(i / cells)];
                const x = (column + 0.5) / (cells / 2) - 1, y = 1 - (row + 0.5) / (cells / 2), inside = 1 - x * x - y * y;
                if (inside < 0) return null;
                const normal = [x, y, Math.sqrt(inside)], dot = (v: number[]) => v.reduce((sum, part, k) => sum + part * normal[k], 0);
                const diffuse = 0.25 + 0.6 * Math.max(dot(lamp), 0), spot = Math.max(dot(middle) / size, 0) ** shininess;
                const color = [60, 110, 200].map((part) => Math.round(Math.min(part * diffuse + 255 * spot, 255)));
                return <rect key={i} x={2 + column * 0.375} y={2 + row * 0.375} width="0.39" height="0.39" fill={`rgb(${color.join(" ")})`} />;
              })}
            </svg>
            <div className="data">
              <Facts facts={facts} />
              {step === 0 && <Slider label={t.light} value={light} min={-60} max={-10} step={5} unit="°" onChange={setLight} />}
              {step === 0 && <Slider label={t.eye} value={eye} min={-60} max={60} step={5} unit="°" onChange={setEye} />}
              {step === 1 && <Slider label="Shininess" value={shininess} min={2} max={200} step={2} onChange={setShininess} />}
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
