"use client";

// Why a surface shades itself, what a depth bias does about it, and how several comparisons soften an edge.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Choice, Facts, Slider } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Phóng to shadow map",
    steps: [
      { name: "Sọc và bias", explanation: "Đường nghiêng là mặt sàn, càng xuống thấp càng xa đèn. Các bậc là độ sâu trong map, một bậc cho mỗi pixel. Chỗ nào sàn nằm dưới bậc thì bị coi là trong bóng. Kéo bias để đẩy các bậc xuống." },
      { name: "Mép bóng", explanation: "Hàng trên là map: trái là bóng, phải là sáng. Hàng dưới là ánh sáng mỗi điểm nhận được. Hỏi nhiều chỗ hơn thì mép bóng có thêm các mức trung gian." },
    ],
    bias: "Depth bias", slope: "Độ dốc", wrong: "Phần bị tối oan", gap: "Bóng của vật", fine: "dính vào vật", loose: "tách khỏi vật", places: "Số chỗ được hỏi", levels: "Số mức sáng", map: "Map", light: "Ánh sáng", floor: "Sàn", stored: "Trong map", drawing: "Mặt sàn và các bậc độ sâu trong shadow map", edge: "Mép bóng trong map và trên sàn",
  },
  en: {
    title: "A close look at the shadow map",
    steps: [
      { name: "Stripes and bias", explanation: "The slanted line is the floor, and lower means further from the lamp. The steps are the depths in the map, one for each pixel. Where the floor is below a step, it counts as in shadow. Drag the bias to push the steps down." },
      { name: "The edge", explanation: "The upper row is the map: shadow on the left, light on the right. The lower row is the light each point gets. Ask in more places, and the edge gets levels in between." },
    ],
    bias: "Depth bias", slope: "Slope", wrong: "Dark by mistake", gap: "The shadow of an object", fine: "touches it", loose: "comes loose", places: "Places to ask", levels: "Levels of light", map: "Map", light: "Light", floor: "Floor", stored: "In the map", drawing: "The floor and the steps of depth in the shadow map", edge: "The edge of a shadow in the map and on the floor",
  },
};

const PIXELS = 8, WIDTH = SIZE / PIXELS;
const SIDES = ["1 x 1", "3 x 3", "5 x 5"];

export function SoftShadowSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [bias, setBias] = useState(0);
  const [slope, setSlope] = useState(1);
  const [side, setSide] = useState(0);
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        if (step === 1) {
          const cells = 16;
          const lit = Array.from({ length: cells }, (_, i) => {
            const places = Array.from({ length: 2 * side + 1 }, (_, k) => (i + k - side >= cells / 2 ? 1 : 0) as number);
            return places.reduce((sum, place) => sum + place, 0) / places.length;
          });
          const row = (values: number[], y: number) => values.map((value, i) => {
            const gray = Math.round(50 + 190 * value);
            return <rect key={i} x={i} y={y} width="1" height="4" shapeRendering="crispEdges" fill={`rgb(${gray} ${gray} ${gray})`} />;
          });
          const facts: [string, string][] = [[t.levels, String(new Set(lit).size)]];
          return (
            <>
              <svg viewBox={`0 0 ${SIZE} 12.4`} role="img" aria-label={`${t.edge}. ${facts[0].join(": ")}`}>
                <text className="lane" x="0" y="0.7">{t.map}</text>
                {row(Array.from({ length: cells }, (_, i) => (i >= cells / 2 ? 1 : 0)), 1.6)}
                <text className="lane" x="0" y="7.1">{t.light}</text>
                {row(lit, 8)}
              </svg>
              <div className="data">
                <Facts facts={facts} />
                <Choice label={t.places} value={side} options={SIDES} onChange={setSide} />
              </div>
            </>
          );
        }
        // One pixel of the map is 1 wide, so the floor gets `slope` deeper within it. The map holds the depth in the middle.
        const scale = 0.7, floor = (x: number) => 7 + (x / WIDTH - PIXELS / 2) * slope * scale;
        const wrong = Math.max(0, 0.5 - bias / slope), stored = (i: number) => floor((i + 0.5) * WIDTH) + bias * scale;
        const facts: [string, string][] = [[t.wrong, `${Math.round(wrong * 100)}%`], [t.gap, bias > slope ? t.loose : t.fine]];
        return (
          <>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.drawing}. ${facts.map((fact) => fact.join(": ")).join(", ")}`}>
              <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
              <path d={`M0 ${floor(0)}L${SIZE} ${floor(SIZE)}`} stroke="#c9d4f5" strokeWidth="0.16" />
              {Array.from({ length: PIXELS }, (_, i) => (
                <g key={i}>
                  <path d={`M${i * WIDTH} ${stored(i)}h${WIDTH}`} stroke="#ffb454" strokeWidth="0.16" />
                  <rect x={i * WIDTH} y="14.4" width={WIDTH} height="1.6" shapeRendering="crispEdges" fill="#d9dce6" />
                  <rect x={(i + 1 - wrong) * WIDTH} y="14.4" width={wrong * WIDTH} height="1.6" shapeRendering="crispEdges" fill="#39415c" />
                </g>
              ))}
              <path d="M0.6 1h1.2" stroke="#c9d4f5" strokeWidth="0.2" /><text className="small" style={{ textAnchor: "start" }} x="2.2" y="1">{t.floor}</text>
              <path d="M6.6 1h1.2" stroke="#ffb454" strokeWidth="0.2" /><text className="small" style={{ textAnchor: "start" }} x="8.2" y="1">{t.stored}</text>
            </svg>
            <div className="data">
              <Facts facts={facts} />
              <Slider label={t.bias} value={bias} min={0} max={2.5} step={0.1} onChange={setBias} />
              <Slider label={t.slope} value={slope} min={0.5} max={2} step={0.5} onChange={setSlope} />
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
