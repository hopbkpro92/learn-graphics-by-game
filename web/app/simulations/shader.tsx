"use client";

// The two shaders of the Challenge: three vertices become uv, and uv becomes the color of every pixel.
import type { Locale } from "@lgbg/content";
import { useId, useState } from "react";
import { Facts } from "./parts";
import { SteppedSimulation } from "./stepped-simulation";

const SIZE = 16;
const CORNERS = [[0, 0], [2, 0], [0, 2]];
const SKY_TOP = [0.1, 0.15, 0.45];
const SKY_BOTTOM = [1, 0.55, 0.25];

const TEXT = {
  vi: {
    title: "Từ ba đỉnh đến màu của từng pixel",
    steps: [
      { name: "Vertex shader", explanation: "Vertex shader chạy ba lần, mỗi lần nhận số thứ tự của một đỉnh. Nó trả về uv và vị trí của đỉnh, với vị trí = uv * 2 - 1." },
      { name: "Tam giác", explanation: "Ba vị trí tạo thành một tam giác lớn hơn cả image. Phần nằm ngoài bị bỏ đi, phần còn lại phủ kín image." },
      { name: "Nội suy", explanation: "GPU tự tính uv cho từng pixel từ uv của ba đỉnh. Chọn một pixel để xem uv của nó." },
      { name: "Fragment shader", explanation: "Fragment shader chạy cho từng pixel, nhận uv đã nội suy và trả về màu. Ở đây uv.y càng lớn thì màu càng ngả cam." },
    ],
    vertex: "Đỉnh", position: "Vị trí", x: "Pixel theo chiều ngang", y: "Pixel theo chiều dọc", pixel: "Pixel", uv: "uv của pixel", color: "Màu trả về", picture: `Ảnh ${SIZE} x ${SIZE} pixel`, later: "chưa có",
  },
  en: {
    title: "From three vertices to the color of every pixel",
    steps: [
      { name: "Vertex shader", explanation: "The vertex shader runs three times, each time with the number of another vertex. It returns the vertex's uv and position, where position = uv * 2 - 1." },
      { name: "Triangle", explanation: "The three positions form a triangle larger than the image. What lies outside is dropped, and the rest covers the whole image." },
      { name: "Interpolation", explanation: "The GPU works out uv for every pixel from the uv of the three vertices. Pick a pixel to see its uv." },
      { name: "Fragment shader", explanation: "The fragment shader runs for every pixel, takes the interpolated uv and returns a color. Here a larger uv.y means more orange." },
    ],
    vertex: "Vertex", position: "Position", x: "Pixel across", y: "Pixel down", pixel: "Pixel", uv: "uv of the pixel", color: "Returned color", picture: `Image of ${SIZE} x ${SIZE} pixels`, later: "not yet",
  },
};

const uvOf = (pixel: number) => (pixel + 0.5) / SIZE;
const skyAt = (v: number) => SKY_TOP.map((top, channel) => top + (SKY_BOTTOM[channel] - top) * v);
const rgb = (color: number[]) => `rgb(${color.map((channel) => Math.round(channel * 255)).join(" ")})`;
const list = (values: number[]) => values.map((value) => value.toFixed(2)).join(", ");

export function ShaderSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const id = useId();
  const [x, setX] = useState(4);
  const [y, setY] = useState(11);
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => (
        <>
          <svg className="canvas" viewBox={`-0.5 -0.5 ${SIZE + 1} ${SIZE + 1}`} role="img" aria-label={`${t.picture}. ${t.steps[step].name}`}>
            <rect width={SIZE} height={SIZE} fill={step === 0 ? "#fff" : "#aab6d3"} />
            {step === 3 && Array.from({ length: SIZE }, (_, row) => <rect key={row} y={row} width={SIZE} height="1.01" fill={rgb(skyAt(uvOf(row)))} />)}
            <path className="grid" d={Array.from({ length: SIZE + 1 }, (_, i) => `M${i} 0V${SIZE}M0 ${i}H${SIZE}`).join("")} />
            {step >= 2 && <rect className="picked" x={x} y={y} width="1" height="1" />}
          </svg>
          <div className="data">
            {step < 2 ? (
              <table>
                <thead><tr><th>{t.vertex}</th><th>uv</th><th>{t.position}</th></tr></thead>
                <tbody>{CORNERS.map((uv, index) => <tr key={index}><th scope="row">{index}</th><td>{uv.join(", ")}</td><td>{uv.map((value) => value * 2 - 1).join(", ")}</td></tr>)}</tbody>
              </table>
            ) : (
              <>
                <label htmlFor={`${id}x`}>{t.x}</label>
                <input id={`${id}x`} type="range" min="0" max={SIZE - 1} value={x} onChange={(event) => setX(Number(event.target.value))} />
                <label htmlFor={`${id}y`}>{t.y}</label>
                <input id={`${id}y`} type="range" min="0" max={SIZE - 1} value={y} onChange={(event) => setY(Number(event.target.value))} />
                <Facts facts={[[t.pixel, `${x}, ${y}`], [t.uv, list([uvOf(x), uvOf(y)])], [t.color, step === 3 ? list(skyAt(uvOf(y))) : t.later]]} />
              </>
            )}
          </div>
        </>
      )}
    </SteppedSimulation>
  );
}
