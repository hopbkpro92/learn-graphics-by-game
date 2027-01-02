"use client";

// The same three vertices through a graphics pipeline whose state the Learner chooses.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Choice } from "./parts";
import { CLEAR_COLOR, rasterize, SIZE, type Point } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Trạng thái của pipeline quyết định kết quả",
    steps: [
      { name: "Topology", explanation: "Topology nói cách nối các đỉnh. TRIANGLE_LIST: cứ ba đỉnh thành một tam giác. LINE_STRIP: nối thành đường. POINT_LIST: mỗi đỉnh là một điểm." },
      { name: "Viewport", explanation: "Viewport là vùng của image mà vị trí từ -1 đến 1 trải ra. Viewport nhỏ hơn thì cả hình co lại theo." },
      { name: "Cull mode", explanation: "Cull mode bỏ các tam giác quay mặt trước hoặc mặt sau. Với frontFace là COUNTER_CLOCKWISE, tam giác này có các đỉnh đi theo chiều kim đồng hồ nên là mặt sau." },
      { name: "Color write mask", explanation: "Color write mask chọn những kênh màu được ghi vào image. Để bằng 0 thì pipeline vẫn chạy, nhưng không có gì thay đổi trên ảnh." },
    ],
    viewports: ["cả image", "nửa trái", "góc trên bên trái"], masks: ["R, G, B, A", "chỉ R", "0 (không ghi gì)"], written: "Pixel thay đổi", picture: `Ảnh ${SIZE} x ${SIZE} pixel`,
  },
  en: {
    title: "Pipeline state decides the result",
    steps: [
      { name: "Topology", explanation: "Topology says how vertices are connected. TRIANGLE_LIST: every three vertices form a triangle. LINE_STRIP: they form a line. POINT_LIST: each vertex is a point." },
      { name: "Viewport", explanation: "The viewport is the part of the image that positions from -1 to 1 are spread over. A smaller viewport shrinks the whole shape." },
      { name: "Cull mode", explanation: "Cull mode drops triangles that show their front or their back. With frontFace COUNTER_CLOCKWISE, this triangle's vertices go clockwise, so we see its back." },
      { name: "Color write mask", explanation: "The color write mask picks the color channels written to the image. With 0 the pipeline still runs, but nothing on the image changes." },
    ],
    viewports: ["whole image", "left half", "top left corner"], masks: ["R, G, B, A", "only R", "0 (write nothing)"], written: "Pixels changed", picture: `Image of ${SIZE} x ${SIZE} pixels`,
  },
};

const POSITIONS = [{ x: 0, y: -0.8 }, { x: 0.8, y: 0.7 }, { x: -0.8, y: 0.7 }];
const VIEWPORTS = [{ w: SIZE, h: SIZE }, { w: SIZE / 2, h: SIZE }, { w: SIZE / 2, h: SIZE / 2 }];
const CLEAR = [26, 31, 51];

/** The pixels along the lines between the vertices. */
function trace(corners: Point[]) {
  const found = new Map<string, { x: number; y: number; weights: number[] }>();
  for (const [from, to] of [[0, 1], [1, 2]]) {
    for (let i = 0; i <= 64; i++) {
      const part = i / 64;
      const x = Math.floor(corners[from].x + (corners[to].x - corners[from].x) * part);
      const y = Math.floor(corners[from].y + (corners[to].y - corners[from].y) * part);
      const weights = [0, 0, 0];
      weights[from] = 1 - part;
      weights[to] = part;
      if (!found.has(`${x},${y}`)) found.set(`${x},${y}`, { x, y, weights });
    }
  }
  return [...found.values()];
}

export function PipelineStateSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [topology, setTopology] = useState(0);
  const [viewport, setViewport] = useState(0);
  const [cull, setCull] = useState(0);
  const [mask, setMask] = useState(0);
  const { w, h } = VIEWPORTS[viewport];
  const corners = POSITIONS.map(({ x, y }) => ({ x: ((x + 1) / 2) * w, y: ((y + 1) / 2) * h }));
  // Only triangles have a front and a back. This one shows its back.
  const shape =
    topology === 1 ? trace(corners)
    : topology === 2 ? corners.map(({ x, y }, index) => ({ x: Math.floor(x), y: Math.floor(y), weights: [0, 1, 2].map((i) => (i === index ? 1 : 0)) }))
    : cull === 1 ? [] : rasterize(corners);
  const pixels = mask === 2 ? [] : shape;
  const colorOf = (weights: number[]) => `rgb(${weights.map((weight, channel) => (mask === 0 || channel === 0 ? Math.round(weight * 255) : CLEAR[channel])).join(" ")})`;
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {() => (
        <>
          <svg viewBox={`-0.5 -0.5 ${SIZE + 1} ${SIZE + 1}`} role="img" aria-label={`${t.picture}. ${t.written}: ${pixels.length}`}>
            <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
            {pixels.map(({ x, y, weights }) => <rect key={`${x},${y}`} className="fragment" x={x} y={y} width="1" height="1" fill={colorOf(weights)} />)}
            <rect className="viewport" width={w} height={h} />
          </svg>
          <div className="data">
            <p>{t.written}: <strong>{pixels.length}</strong></p>
            <Choice label="Topology" value={topology} options={["TRIANGLE_LIST", "LINE_STRIP", "POINT_LIST"]} onChange={setTopology} />
            <Choice label="Viewport" value={viewport} options={t.viewports} onChange={setViewport} />
            <Choice label="Cull mode" value={cull} options={["NONE", "BACK", "FRONT"]} onChange={setCull} />
            <Choice label="Color write mask" value={mask} options={t.masks} onChange={setMask} />
          </div>
        </>
      )}
    </SteppedSimulation>
  );
}
