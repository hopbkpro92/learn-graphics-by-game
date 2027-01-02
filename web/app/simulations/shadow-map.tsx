"use client";

// A lamp, a crate and a floor from the side: what the lamp sees, and how a point is compared with it.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Facts, Slider } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Nhà kho nhìn từ bên cạnh",
    steps: [
      { name: "Vẽ từ đèn", explanation: "Mỗi pixel của shadow map là một hướng từ đèn. Nó giữ độ sâu của bề mặt đầu tiên. Dải bên dưới là map đó: càng sáng là càng sâu." },
      { name: "So sánh", explanation: "Giờ vẽ từ mắt bạn. Kéo điểm đi: độ sâu của nó nhìn từ đèn được so với con số trong map. Sâu hơn nghĩa là có vật chắn." },
      { name: "Kết quả", explanation: "Làm vậy cho mọi pixel, và bóng hiện ra phía sau thùng gỗ. Không ai phải tính hình dạng của bóng." },
    ],
    pixels: "Số pixel của map", place: "Vị trí của điểm", own: "Độ sâu của điểm", stored: "Độ sâu trong map", point: "Điểm này", lit: "được chiếu sáng", dark: "trong bóng", map: "Shadow map", lamp: "Đèn", drawing: "Đèn, thùng gỗ và sàn", shadow: "Bóng trên sàn", length: "dài",
  },
  en: {
    title: "The warehouse from the side",
    steps: [
      { name: "Draw from the lamp", explanation: "Each pixel of the shadow map is a direction from the lamp. It holds the depth of the first surface. The strip below is that map: brighter means deeper." },
      { name: "Compare", explanation: "Now draw from your eye. Drag the point: its depth, as seen from the lamp, is compared with the one in the map. Deeper means that something is in the way." },
      { name: "The result", explanation: "Do this for every pixel, and the shadow appears behind the crate. Nobody had to work out its shape." },
    ],
    pixels: "Pixels in the map", place: "Place of the point", own: "Depth of the point", stored: "Depth in the map", point: "This point is", lit: "lit", dark: "in shadow", map: "Shadow map", lamp: "Lamp", drawing: "The lamp, the crate and the floor", shadow: "Shadow on the floor", length: "length",
  },
};

const LAMP = { x: 3, y: 1.5 }, FLOOR = 12.5, CRATE = { left: 7, right: 9.5, top: 9.5 };
/** From 0 at the lamp to 1 at the floor */
const depthAt = (y: number) => (y - LAMP.y) / (FLOOR - LAMP.y);

/** The depth of the first surface on the way from the lamp to `x` on the floor */
function firstHit(x: number) {
  if (x <= LAMP.x) return 1;
  const enter = Math.max(depthAt(CRATE.top), (CRATE.left - LAMP.x) / (x - LAMP.x));
  return enter < (CRATE.right - LAMP.x) / (x - LAMP.x) ? Math.min(enter, 1) : 1;
}

const gray = (depth: number) => `rgb(${Array(3).fill(Math.round(255 * Math.max(0, (depth - 0.45) / 0.55))).join(" ")})`;

export function ShadowMapSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [pixels, setPixels] = useState(32);
  const [place, setPlace] = useState(11);
  const onCrate = place >= CRATE.left && place <= CRATE.right;
  const own = onCrate ? depthAt(CRATE.top) : 1;
  const stored = firstHit(LAMP.x + (place - LAMP.x) / own);
  const lit = own <= stored + 0.001;
  const shadowEnd = LAMP.x + (CRATE.right - LAMP.x) / depthAt(CRATE.top);
  const point = { x: place, y: onCrate ? CRATE.top : FLOOR };
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const facts: [string, string][] = step === 0 ? [[t.map, `${pixels} pixel`]]
          : step === 1 ? [[t.own, own.toFixed(2)], [t.stored, stored.toFixed(2)], [t.point, lit ? t.lit : t.dark]]
          : [[t.shadow, `${t.length} ${((shadowEnd - CRATE.right) / 2.5).toFixed(1)} m`]];
        const width = SIZE / pixels;
        return (
          <>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.drawing}. ${facts.map((fact) => fact.join(": ")).join(", ")}`}>
              <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
              {step === 0 && Array.from({ length: pixels }, (_, i) => {
                const x = (i + 0.5) * width, depth = firstHit(x);
                return <path key={i} d={`M${LAMP.x} ${LAMP.y}L${LAMP.x + (x - LAMP.x) * depth} ${LAMP.y + (FLOOR - LAMP.y) * depth}`} stroke="#ffb454" strokeWidth="0.05" />;
              })}
              {step === 2 && <path d={`M${LAMP.x} ${LAMP.y}L0 ${FLOOR}H${CRATE.left}V${CRATE.top}H${CRATE.right}L${shadowEnd} ${FLOOR}H${SIZE}Z`} fill="#ffb454" opacity="0.25" />}
              <rect x="0" y={FLOOR} width={SIZE} height="0.4" fill="#aeb4c4" />
              {step === 2 && <rect x={CRATE.right} y={FLOOR} width={shadowEnd - CRATE.right} height="0.4" fill="#2e3550" />}
              <rect x={CRATE.left} y={CRATE.top} width={CRATE.right - CRATE.left} height={FLOOR - CRATE.top} fill="#a8703a" />
              <circle cx={LAMP.x} cy={LAMP.y} r="0.5" fill="#ffd28a" />
              <text className="small" x={LAMP.x + 1.7} y={LAMP.y}>{t.lamp}</text>
              {step === 1 && <>
                <path d={`M${LAMP.x} ${LAMP.y}L${point.x} ${point.y}`} stroke={lit ? "#7fd6a8" : "#ff7a6b"} strokeWidth="0.14" strokeDasharray="0.4 0.25" />
                <circle cx={point.x} cy={point.y} r="0.35" fill={lit ? "#7fd6a8" : "#ff7a6b"} />
              </>}
              {step < 2 && Array.from({ length: pixels }, (_, i) => <rect key={i} x={i * width} y="14" width={width + 0.02} height="2" shapeRendering="crispEdges" fill={gray(firstHit((i + 0.5) * width))} />)}
              {step < 2 && <text className="small" x="2.9" y="13.45">{t.map}</text>}
              {step === 1 && <rect x={Math.min(LAMP.x + (place - LAMP.x) / own, SIZE) - 0.15} y="13.9" width="0.3" height="2.1" fill={lit ? "#7fd6a8" : "#ff7a6b"} />}
            </svg>
            <div className="data">
              <Facts facts={facts} />
              {step === 0 && <Slider label={t.pixels} value={pixels} min={8} max={64} step={8} onChange={setPixels} />}
              {step === 1 && <Slider label={t.place} value={place} min={0} max={16} step={0.5} onChange={setPlace} />}
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
