"use client";

// One small house drawn many times, and which matrix each vertex reads from the second vertex buffer.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { CORNERS, EDGES, toPixel } from "./house";
import { apply, lookAt, multiply, perspective, type Mat4 } from "./math3d";
import { Choice, Facts, Slider } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Nhiều ngôi nhà từ một mesh",
    steps: [
      { name: "Mỗi vật một lệnh", explanation: "CPU ghi một push constant và một lệnh vẽ cho mỗi ngôi nhà. Kéo số ngôi nhà: số lệnh tăng theo." },
      { name: "Một lệnh, chung chỗ", explanation: "Một lệnh với instanceCount vẽ tất cả. Nhưng mọi instance dùng chung một ma trận, nên chúng chồng lên nhau." },
      { name: "Thêm buffer ma trận", explanation: "Buffer thứ hai có một ma trận cho mỗi instance. Chọn input rate khác để xem chuyện gì xảy ra khi GPU đổi ma trận sau mỗi đỉnh." },
    ],
    count: "Số ngôi nhà", rate: "Input rate của buffer 1", commands: "Lệnh CPU ghi", draws: "Lệnh vẽ", matrices: "Ma trận trong buffer 1", reads: "Nhà thứ 2 dùng ma trận", drawing: "Ảnh kết quả",
    same: "chung một ma trận", own: "số 1", torn: (from: number, to: number) => `số ${from} đến ${to}, mỗi đỉnh một cái`,
  },
  en: {
    title: "Many houses from one mesh",
    steps: [
      { name: "One command each", explanation: "The CPU records a push constant and a draw command for each house. Drag the number of houses: the commands grow with it." },
      { name: "One command, one place", explanation: "One command with instanceCount draws them all. But all instances share one matrix, so they stand on top of each other." },
      { name: "Add a buffer of matrices", explanation: "The second buffer has one matrix for each instance. Pick the other input rate to see what happens when the GPU moves on for each vertex." },
    ],
    count: "Number of houses", rate: "Input rate of buffer 1", commands: "Commands the CPU records", draws: "Draw commands", matrices: "Matrices in buffer 1", reads: "House 2 uses matrix", drawing: "The picture",
    same: "the only one", own: "number 1", torn: (from: number, to: number) => `numbers ${from} to ${to}, one per vertex`,
  },
};

const RATES = ["RATE_INSTANCE", "RATE_VERTEX"];
const CAMERA = multiply(perspective(50, 0.1, 100), lookAt([0, 9, 13], [0, 0, 0.5]));

/** Where house number `index` stands: rows of 4, from the back to the front. */
const place = (index: number): Mat4 => [
  [1, 0, 0, ((index % 4) - 1.5) * 3.2], [0, 1, 0, 0], [0, 0, 1, (Math.floor(index / 4) - 1) * 3.6], [0, 0, 0, 1],
];

export function InstancingSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [count, setCount] = useState(8);
  const [rate, setRate] = useState(0);
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const perVertex = step === 2 && rate === 1;
        // Beyond the end of the buffer, a real GPU may read anything. Here it starts again.
        const matrixOf = (instance: number, vertex: number) => (step === 1 ? 5 : perVertex ? vertex % count : instance);
        const facts: [string, string][] = [
          [t.draws, String(step === 0 ? count : 1)],
          [t.commands, String(step === 0 ? count * 2 : 1)],
          [t.matrices, String(step === 2 ? count : 0)],
          [t.reads, step === 0 ? t.own : step === 1 ? t.same : perVertex ? t.torn(0, Math.min(CORNERS.length, count) - 1) : t.own],
        ];
        return (
          <>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.drawing}: ${facts.map(([name, value]) => `${name} ${value}`).join(", ")}`}>
              <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
              {Array.from({ length: count }, (_, instance) => {
                const pixels = CORNERS.map((corner, vertex) => toPixel(apply(multiply(CAMERA, place(matrixOf(instance, vertex))), [...corner, 1])));
                return <path key={instance} className="wire" d={EDGES.map(([from, to]) => `M${pixels[from].join(" ")}L${pixels[to].join(" ")}`).join("")} />;
              })}
            </svg>
            <div className="data">
              <Facts facts={facts} />
              <Slider label={t.count} value={count} min={2} max={12} step={1} onChange={setCount} />
              {step === 2 && <Choice label={t.rate} value={rate} options={RATES} onChange={setRate} />}
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
