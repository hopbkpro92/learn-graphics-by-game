"use client";

// How much light a surface gets from a lamp, and what happens to the normals of an object that is stretched.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Checkbox, Facts, Slider } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Một bề mặt dưới ánh đèn",
    steps: [
      { name: "Góc", explanation: "Kéo đèn sang bên. Dot product của normal và hướng đến đèn giảm dần, và bề mặt tối đi. Quá 90 độ, đèn ở phía sau bề mặt." },
      { name: "Khoảng cách", explanation: "Kéo đèn ra xa. Ở khoảng cách gấp đôi, cùng lượng ánh sáng trải ra diện tích gấp bốn." },
      { name: "Kéo giãn vật", explanation: "Kéo vật cho rộng ra. Nếu normal cũng bị kéo theo, nó không còn vuông góc với bề mặt, và ánh sáng bị tính sai." },
    ],
    angle: "Góc của đèn", distance: "Khoảng cách", stretch: "Độ giãn ngang", fix: "Co normal lại", dot: "Dot product", arrives: "Ánh sáng tới", surface: "Góc với bề mặt", lamp: "Đèn", normal: "Normal", drawing: "Bề mặt và đèn", object: "Vật bị kéo giãn và normal của nó",
  },
  en: {
    title: "A surface under a lamp",
    steps: [
      { name: "The angle", explanation: "Drag the lamp to the side. The dot product of the normal and the direction to the lamp drops, and the surface gets darker. Beyond 90 degrees, the lamp is behind the surface." },
      { name: "The distance", explanation: "Move the lamp away. At twice the distance, the same light spreads over four times the area." },
      { name: "Stretch the object", explanation: "Make the object wider. If its normals are stretched too, they are no longer at a right angle to the surface, and the light comes out wrong." },
    ],
    angle: "Angle of the lamp", distance: "Distance", stretch: "Stretched sideways", fix: "Shrink the normal", dot: "Dot product", arrives: "Light that arrives", surface: "Angle to the surface", lamp: "Lamp", normal: "Normal", drawing: "The surface and the lamp", object: "A stretched object and its normals",
  },
};

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export function DiffuseSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [angle, setAngle] = useState(30);
  const [distance, setDistance] = useState(1);
  const [stretch, setStretch] = useState(2);
  const [fixed, setFixed] = useState(false);
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        if (step === 2) {
          // A circle of radius 3, stretched sideways. Its normal at 45 degrees is (0.71, 0.71) before that.
          const at = (degrees: number) => {
            const [c, s] = [Math.cos(radians(degrees)), Math.sin(radians(degrees))];
            const normal = [fixed ? c / stretch : c * stretch, s], length = Math.hypot(...normal);
            const along = [-s * stretch, c];
            const between = (Math.acos((normal[0] * along[0] + normal[1] * along[1]) / (length * Math.hypot(...along))) * 180) / Math.PI;
            return { x: 8 + 3 * stretch * c, y: 8 - 3 * s, dx: (normal[0] / length) * 2, dy: (-normal[1] / length) * 2, between };
          };
          const right = Math.round(at(45).between);
          const facts: [string, string][] = [[t.surface, `${right > 90 ? 180 - right : right}°`]];
          return (
            <>
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.object}. ${facts[0].join(": ")}`}>
                <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
                <ellipse cx="8" cy="8" rx={3 * stretch} ry="3" fill="#5b6ea8" />
                {[15, 45, 75, 105, 135, 165, 195, 225, 255, 285, 315, 345].map((degrees) => {
                  const { x, y, dx, dy } = at(degrees);
                  return <path key={degrees} d={`M${x} ${y}l${dx} ${dy}`} stroke={right === 90 ? "#ffb454" : "#ff7a6b"} strokeWidth="0.18" />;
                })}
              </svg>
              <div className="data">
                <Facts facts={facts} />
                <Slider label={t.stretch} value={stretch} min={1} max={2} step={0.1} unit="x" onChange={setStretch} />
                <Checkbox checked={fixed} onChange={setFixed}>{t.fix}</Checkbox>
              </div>
            </>
          );
        }
        const far = step === 1 ? distance : 1;
        const turned = step === 1 ? Math.min(angle, 40) : angle;
        const dot = Math.cos(radians(turned));
        const light = Math.max(dot, 0) / far ** 2;
        const lamp = [8 + Math.sin(radians(turned)) * 5 * far, 12 - Math.cos(radians(turned)) * 5 * far];
        const gray = Math.round(255 * toSrgb(0.03 + 0.97 * Math.min(light, 1)));
        const facts: [string, string][] = [[t.dot, dot.toFixed(2).replace("-0.00", "0.00")], [t.arrives, `${Math.round(light * 100)}%`]];
        return (
          <>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.drawing}. ${facts.map((fact) => fact.join(": ")).join(", ")}`}>
              <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
              <rect x="3.5" y="12" width="9" height="1" fill={`rgb(${gray} ${gray} ${gray})`} />
              <path d="M8 12V8M7.6 8.7L8 8L8.4 8.7" fill="none" stroke="#c9d4f5" strokeWidth="0.15" />
              <text className="small" x="5.9" y="8.4">{t.normal}</text>
              <path d={`M8 12L${lamp.join(" ")}`} stroke="#ffb454" strokeWidth="0.12" strokeDasharray="0.4 0.25" />
              <circle cx={lamp[0]} cy={lamp[1]} r="0.55" fill="#ffd28a" />
              <text className="small" x={lamp[0] + 1.9} y={lamp[1]}>{t.lamp}</text>
            </svg>
            <div className="data">
              <Facts facts={facts} />
              <Slider label={t.angle} value={turned} min={0} max={step === 1 ? 40 : 120} step={5} unit="°" onChange={setAngle} />
              {step === 1 && <Slider label={t.distance} value={distance} min={1} max={2} step={0.1} unit=" m" onChange={setDistance} />}
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
