"use client";

// Two triangles that cut through each other, drawn into a color image and a depth buffer, fragment by fragment.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Checkbox, Choice } from "./parts";
import { CLEAR_COLOR, rasterize, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Hai tam giác cắt nhau và một depth buffer",
    steps: [
      { name: "Xóa", explanation: "Ảnh màu được xóa về màu nền, và depth buffer được xóa về một con số. Số 1 là xa nhất, nên mọi thứ vẽ sau đó đều gần hơn." },
      { name: "Tam giác thứ nhất", explanation: "Mỗi fragment so depth của nó với số đang lưu. Fragment qua được thì màu và depth của nó được ghi vào." },
      { name: "Tam giác thứ hai", explanation: "Hai tam giác cắt nhau, nên mỗi tam giác thắng ở một phần. Đổi thứ tự vẽ: có depth buffer thì ảnh không đổi, không có thì đổi." },
    ],
    color: "Ảnh màu", depth: "Depth buffer: càng sáng càng xa", order: "Thứ tự vẽ", orders: ["Cam rồi xanh", "Xanh rồi cam"], clear: "Giá trị xóa depth", test: "Kiểm tra depth", write: "Ghi depth",
    passed: "Fragment được ghi", dropped: "Fragment bị bỏ", seen: "Pixel thấy được: cam / xanh",
  },
  en: {
    title: "Two triangles that cut through each other, and a depth buffer",
    steps: [
      { name: "Clear", explanation: "The color image is cleared to the background, and the depth buffer to a number. 1 is the farthest, so everything drawn afterwards is closer." },
      { name: "First triangle", explanation: "Each fragment compares its depth with the stored number. If it passes, its color and its depth are written." },
      { name: "Second triangle", explanation: "The triangles cut through each other, so each one wins in a part. Change the order of drawing: with a depth buffer the image stays the same, without one it changes." },
    ],
    color: "Color image", depth: "Depth buffer: brighter is farther", order: "Order of drawing", orders: ["Orange, then blue", "Blue, then orange"], clear: "Depth is cleared to", test: "Test depth", write: "Write depth",
    passed: "Fragments written", dropped: "Fragments dropped", seen: "Pixels you see: orange / blue",
  },
};

type Triangle = { color: string; corners: { x: number; y: number; z: number }[] };
const TRIANGLES: Triangle[] = [
  { color: "#ffb454", corners: [{ x: 1, y: 3, z: 0.2 }, { x: 15, y: 8, z: 0.9 }, { x: 1, y: 13, z: 0.2 }] },
  { color: "#6ea0ff", corners: [{ x: 15, y: 3, z: 0.2 }, { x: 15, y: 13, z: 0.2 }, { x: 1, y: 8, z: 0.9 }] },
];
const FRAGMENTS = TRIANGLES.map(({ color, corners }) => rasterize(corners).map(({ x, y, weights }) => (
  { place: y * SIZE + x, color, depth: weights.reduce((sum, weight, i) => sum + weight * corners[i].z, 0) }
)));

export function DepthSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [order, setOrder] = useState(0);
  const [clear, setClear] = useState(0);
  const [test, setTest] = useState(true);
  const [write, setWrite] = useState(true);
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const colors = Array<string>(SIZE * SIZE).fill(CLEAR_COLOR);
        const depths = Array<number>(SIZE * SIZE).fill(1 - clear);
        let written = 0;
        let dropped = 0;
        for (const fragments of (order === 0 ? FRAGMENTS : FRAGMENTS.toReversed()).slice(0, step)) {
          for (const { place, color, depth } of fragments) {
            if (test && depth >= depths[place]) { dropped++; continue; }
            written++;
            colors[place] = color;
            // Without the test, Vulkan does not write depth either.
            if (test && write) depths[place] = depth;
          }
        }
        const seen = TRIANGLES.map(({ color }) => colors.filter((each) => each === color).length);
        const draw = (fills: string[], label: string) => (
          <div>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={label}>
              {fills.map((fill, place) => <rect key={place} className="fragment" x={place % SIZE} y={Math.floor(place / SIZE)} width="1.02" height="1.02" fill={fill} />)}
            </svg>
            <p className="caption">{label}</p>
          </div>
        );
        return (
          <>
            <div className="pair">
              {draw(colors, t.color)}
              {draw(depths.map((depth) => `rgb(${[0, 0, 0].map(() => Math.round(depth * 255)).join(" ")})`), t.depth)}
            </div>
            <div className="data">
              <table>
                <tbody>
                  <tr><th scope="row">{t.passed}</th><td>{written}</td></tr>
                  <tr><th scope="row">{t.dropped}</th><td>{dropped}</td></tr>
                  <tr><th scope="row">{t.seen}</th><td>{seen.join(" / ")}</td></tr>
                </tbody>
              </table>
              <Choice label={t.order} value={order} options={t.orders} onChange={setOrder} />
              <Choice label={t.clear} value={clear} options={["1", "0"]} onChange={setClear} />
              <Checkbox checked={test} onChange={setTest}>{t.test}</Checkbox>
              <Checkbox checked={write} onChange={setWrite}>{t.write}</Checkbox>
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
