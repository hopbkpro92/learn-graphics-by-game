"use client";

// One triangle on its way through the graphics pipeline, on an image small enough to see every pixel.
import type { Locale } from "@lgbg/content";
import { useId, useState } from "react";
import { SteppedSimulation } from "./stepped-simulation";

export const SIZE = 16;
const PIXELS = SIZE * SIZE;
export const CLEAR_COLOR = "rgb(26 31 51)";

const TEXT = {
  vi: {
    title: "Một tam giác đi qua graphics pipeline",
    steps: [
      { name: "Dữ liệu đỉnh", explanation: "Chương trình đưa vào ba đỉnh. Mỗi đỉnh có một vị trí và một màu. Chưa có gì trên ảnh." },
      { name: "Vertex shader", explanation: "Vertex shader chạy ba lần, mỗi lần cho một đỉnh, và trả về vị trí của đỉnh đó. GPU đổi vị trí từ khoảng -1 đến 1 sang tọa độ pixel." },
      { name: "Primitive assembly", explanation: "GPU nối ba đỉnh thành một tam giác. Lúc này nó vẫn là hình học, chưa phải pixel." },
      { name: "Rasterizer", explanation: "Rasterizer tìm những pixel có tâm nằm trong tam giác. Mỗi pixel như vậy tạo ra một fragment." },
      { name: "Fragment shader", explanation: "Fragment shader chạy một lần cho mỗi fragment và trả về màu. Màu của ba đỉnh được nội suy: fragment càng gần đỉnh nào thì càng giống màu đỉnh đó." },
      { name: "Ghi vào image", explanation: "Màu của các fragment được ghi vào image. Những pixel còn lại giữ màu đã xóa lúc đầu." },
    ],
    data: "Dữ liệu sau bước này",
    results: (fragments: number) => [
      "3 đỉnh: vị trí và màu", "3 vị trí trên ảnh", "1 tam giác", `${fragments} fragment`, `${fragments} màu`, `${PIXELS} pixel, trong đó ${fragments} pixel thuộc tam giác`,
    ],
    vertex: "Đỉnh", position: "Vị trí", pixel: "Tọa độ pixel", color: "Màu",
    colors: ["đỏ", "xanh lá", "xanh dương"],
    picture: `Ảnh ${SIZE} x ${SIZE} pixel`,
    move: "Di chuyển đỉnh A sang trái hoặc phải",
  },
  en: {
    title: "One triangle going through the graphics pipeline",
    steps: [
      { name: "Vertex data", explanation: "The program provides three vertices. Each has a position and a color. Nothing is on the image yet." },
      { name: "Vertex shader", explanation: "The vertex shader runs three times, once per vertex, and returns that vertex's position. The GPU turns it from the range -1 to 1 into pixel coordinates." },
      { name: "Primitive assembly", explanation: "The GPU connects the three vertices into one triangle. It is still geometry, not pixels." },
      { name: "Rasterizer", explanation: "The rasterizer finds the pixels whose center is inside the triangle. Each of them produces one fragment." },
      { name: "Fragment shader", explanation: "The fragment shader runs once per fragment and returns a color. The colors of the three vertices are interpolated: the closer a fragment is to a vertex, the more it has of its color." },
      { name: "Write to the image", explanation: "The fragments' colors are written to the image. All other pixels keep the color the image was cleared to." },
    ],
    data: "Data after this step",
    results: (fragments: number) => [
      "3 vertices: position and color", "3 positions on the image", "1 triangle", `${fragments} fragments`, `${fragments} colors`, `${PIXELS} pixels, ${fragments} of them in the triangle`,
    ],
    vertex: "Vertex", position: "Position", pixel: "Pixel coordinates", color: "Color",
    colors: ["red", "green", "blue"],
    picture: `Image of ${SIZE} x ${SIZE} pixels`,
    move: "Move vertex A left or right",
  },
};

export type Point = { x: number; y: number };

/** Vulkan's positions go from -1 to 1, with y pointing down. */
const toPixels = ({ x, y }: Point): Point => ({ x: ((x + 1) / 2) * SIZE, y: ((y + 1) / 2) * SIZE });

/** Twice the signed area of the triangle a, b, p: its sign says on which side of the edge a-b the point is. */
const edge = (a: Point, b: Point, p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

/** The pixels whose center is inside the triangle, with how much each vertex counts there. */
export function rasterize([a, b, c]: Point[]) {
  const area = edge(a, b, c);
  return Array.from({ length: PIXELS }, (_, index) => ({ x: index % SIZE, y: Math.floor(index / SIZE) })).flatMap(({ x, y }) => {
    const center = { x: x + 0.5, y: y + 0.5 };
    const weights = [edge(b, c, center), edge(c, a, center), edge(a, b, center)].map((part) => part / area);
    return weights.every((weight) => weight >= 0) ? [{ x, y, weights }] : [];
  });
}

const colorOf = (weights: number[]) => `rgb(${weights.map((weight) => Math.round(weight * 255)).join(" ")})`;
const signed = (value: number) => value.toFixed(1).replace("-0.0", "0.0");

export function PipelineSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const moveId = useId();
  const [topX, setTopX] = useState(0);
  const positions = [{ x: topX, y: -0.8 }, { x: 0.8, y: 0.7 }, { x: -0.8, y: 0.7 }];
  const corners = positions.map(toPixels);
  const fragments = rasterize(corners);
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => (
        <>
          <svg className="canvas" viewBox={`-0.5 -0.5 ${SIZE + 1} ${SIZE + 1}`} role="img" aria-label={`${t.picture}. ${t.results(fragments.length)[step]}`}>
            <rect width={SIZE} height={SIZE} fill={step === 5 ? CLEAR_COLOR : "#fff"} />
            {fragments.map(({ x, y, weights }) => (
              <rect key={`${x},${y}`} className="fragment" x={x} y={y} width="1" height="1" opacity={step >= 3 ? 1 : 0} fill={step >= 4 ? colorOf(weights) : "#aab6d3"} />
            ))}
            <path className="grid" d={Array.from({ length: SIZE + 1 }, (_, i) => `M${i} 0V${SIZE}M0 ${i}H${SIZE}`).join("")} />
            {step >= 2 && step <= 4 && <polygon className="edges" points={corners.map(({ x, y }) => `${x},${y}`).join(" ")} />}
            {step >= 1 && step <= 4 && corners.map(({ x, y }, index) => (
              <g key={index}>
                <circle cx={x} cy={y} r="0.75" fill={VERTEX_COLORS[index]} />
                <text x={x} y={y}>{"ABC"[index]}</text>
              </g>
            ))}
          </svg>
          <div className="data">
            <p>{t.data}: <strong>{t.results(fragments.length)[step]}</strong></p>
            <table>
              <thead><tr><th>{t.vertex}</th><th>{step === 0 ? t.position : t.pixel}</th><th>{t.color}</th></tr></thead>
              <tbody>
                {(step === 0 ? positions : corners).map(({ x, y }, index) => (
                  <tr key={index}><th scope="row">{"ABC"[index]}</th><td>{signed(x)}, {signed(y)}</td><td>{t.colors[index]}</td></tr>
                ))}
              </tbody>
            </table>
            <label htmlFor={moveId}>{t.move}</label>
            <input id={moveId} type="range" min="-0.8" max="0.8" step="0.1" value={topX} onChange={(event) => setTopX(Number(event.target.value))} />
          </div>
        </>
      )}
    </SteppedSimulation>
  );
}

// Dark enough for the white letter on top; the fragments use the pure colors.
const VERTEX_COLORS = ["#c01c28", "#1a7a3c", "#2450c8"];
