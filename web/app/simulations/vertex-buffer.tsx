"use client";

// The bytes of a vertex buffer, read with the stride and offset the Learner chooses. Whatever comes out is drawn.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Choice } from "./parts";
import { CLEAR_COLOR, rasterize, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "GPU đọc vertex buffer như thế nào",
    steps: [
      { name: "Buffer", explanation: "Buffer là một dãy số float, mỗi số 4 byte. Nó không cho biết đâu là vị trí, đâu là màu. Chọn một đỉnh để xem GPU đọc những số nào." },
      { name: "Stride", explanation: "Stride là khoảng cách từ đỉnh này đến đỉnh tiếp theo. Một đỉnh ở đây có 5 số float, tức là 20 byte. Với stride sai, từ đỉnh 1 trở đi GPU đọc lệch chỗ." },
      { name: "Offset", explanation: "Offset là vị trí của một attribute bên trong đỉnh. Màu nằm sau hai số float của vị trí, nên offset là 8. Với offset 0, GPU lấy vị trí làm màu." },
      { name: "Index", explanation: "Index buffer chọn các đỉnh, cứ ba chỉ số thành một tam giác. Sáu chỉ số dùng lại đỉnh 0 và đỉnh 2, nên bốn đỉnh là đủ cho hình vuông." },
    ],
    bytes: "Vertex buffer, mỗi dòng 20 byte", vertex: "Đỉnh", read: (vertex: number) => `GPU đọc cho đỉnh ${vertex}`, position: "Vị trí", color: "Màu",
    stride: "Stride (byte)", offset: "Offset của màu (byte)", indices: "Chỉ số", outside: "ngoài buffer", picture: `Ảnh ${SIZE} x ${SIZE} pixel`, drawn: "pixel được vẽ",
  },
  en: {
    title: "How the GPU reads a vertex buffer",
    steps: [
      { name: "Buffer", explanation: "The buffer is a row of floats with 4 bytes each. It does not say which are positions and which are colors. Choose a vertex to see which numbers the GPU reads for it." },
      { name: "Stride", explanation: "The stride is the distance from one vertex to the next. A vertex here has 5 floats, so 20 bytes. With a wrong stride, the GPU reads the wrong place from vertex 1 on." },
      { name: "Offset", explanation: "The offset is where an attribute is inside its vertex. The color comes after the two floats of the position, so its offset is 8. With an offset of 0, the GPU takes the position as a color." },
      { name: "Index", explanation: "The index buffer picks vertices, and every three indices form a triangle. Six indices use vertices 0 and 2 again, so four vertices are enough for the square." },
    ],
    bytes: "Vertex buffer, 20 bytes per row", vertex: "Vertex", read: (vertex: number) => `The GPU reads for vertex ${vertex}`, position: "Position", color: "Color",
    stride: "Stride (bytes)", offset: "Offset of the color (bytes)", indices: "Indices", outside: "outside the buffer", picture: `Image of ${SIZE} x ${SIZE} pixels`, drawn: "pixels drawn",
  },
};

const FLOATS = [
  -0.7, -0.7, 1, 0.2, 0.2,
  0.7, -0.7, 1, 0.8, 0.2,
  0.7, 0.7, 0.2, 0.8, 0.5,
  -0.7, 0.7, 0.2, 0.4, 1,
];
const PER_VERTEX = 5;
const STRIDES = [20, 12, 24];
const OFFSETS = [8, 0];
const INDICES = [[0, 1, 2, 2, 3, 0], [0, 1, 2], [0, 1, 2, 3, 0, 1]];

const channel = (value: number) => Math.round(Math.min(Math.max(value, 0), 1) * 255);

export function VertexBufferSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [vertex, setVertex] = useState(1);
  const [stride, setStride] = useState(0);
  const [offset, setOffset] = useState(0);
  const [list, setList] = useState(0);

  // Where each float of a vertex is, counted in floats.
  const places = (index: number) => {
    const start = (index * STRIDES[stride]) / 4;
    const color = start + OFFSETS[offset] / 4;
    return { position: [start, start + 1], color: [color, color + 1, color + 2] };
  };
  const read = (from: number[]) => from.map((place) => FLOATS[place] ?? 0);
  const show = (from: number[]) => from.map((place) => FLOATS[place]?.toFixed(1) ?? "?").join(", ");
  const picked = places(vertex);
  const isOutside = [...picked.position, ...picked.color].some((place) => place >= FLOATS.length);

  const indices = INDICES[list];
  const pixels = Array.from({ length: indices.length / 3 }, (_, triangle) => indices.slice(triangle * 3, triangle * 3 + 3)).flatMap((corners) => {
    const points = corners.map((index) => {
      const [x, y] = read(places(index).position);
      return { x: ((x + 1) / 2) * SIZE, y: ((y + 1) / 2) * SIZE };
    });
    const colors = corners.map((index) => read(places(index).color));
    return rasterize(points).map(({ x, y, weights }) => ({
      x, y, color: `rgb(${[0, 1, 2].map((c) => channel(weights.reduce((sum, weight, corner) => sum + weight * colors[corner][c], 0))).join(" ")})`,
    }));
  });
  const drawn = new Set(pixels.map(({ x, y }) => `${x},${y}`)).size;

  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {() => (
        <>
          <div>
            <svg viewBox="0 0 16 9.4" role="img" aria-label={`${t.bytes}. ${t.read(vertex)}: ${show(picked.position)}; ${show(picked.color)}`}>
              {FLOATS.map((value, place) => {
                const isPosition = picked.position.includes(place);
                const isColor = picked.color.includes(place);
                return (
                  <g key={place} className={`box ${isPosition || isColor ? "now" : "later"}`} transform={`translate(${(place % PER_VERTEX) * 3.2} ${Math.floor(place / PER_VERTEX) * 2.4})`}>
                    <rect x="0.1" y="0.1" width="3" height="2" rx="0.4" />
                    <text x="1.6" y="1.1">{value.toFixed(1)}</text>
                  </g>
                );
              })}
            </svg>
            <p className="caption">{t.bytes}</p>
            <svg className="below" viewBox={`-0.5 -0.5 ${SIZE + 1} ${SIZE + 1}`} role="img" aria-label={`${t.picture}. ${drawn} ${t.drawn}`}>
              <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
              {pixels.map(({ x, y, color }, index) => <rect key={index} className="fragment" x={x} y={y} width="1" height="1" fill={color} />)}
            </svg>
          </div>
          <div className="data">
            <p>{t.read(vertex)}:</p>
            <table>
              <tbody>
                <tr><th scope="row">{t.position}</th><td>{show(picked.position)}</td></tr>
                <tr><th scope="row">{t.color}</th><td>{show(picked.color)}</td></tr>
              </tbody>
            </table>
            {isOutside && <p><strong>? = {t.outside}</strong></p>}
            <Choice label={t.vertex} value={vertex} options={["0", "1", "2", "3"]} onChange={setVertex} />
            <Choice label={t.stride} value={stride} options={STRIDES.map(String)} onChange={setStride} />
            <Choice label={t.offset} value={offset} options={OFFSETS.map(String)} onChange={setOffset} />
            <Choice label={t.indices} value={list} options={INDICES.map((each) => each.join(", "))} onChange={setList} />
          </div>
        </>
      )}
    </SteppedSimulation>
  );
}
