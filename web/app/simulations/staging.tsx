"use client";

// Where the vertices are after each step, and what reading them costs in every frame.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Chain, Checkbox, Choice, Facts, type Box } from "./parts";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Đường đi của các đỉnh vào GPU",
    steps: [
      { name: "Ghi từ CPU", explanation: "CPU chép các đỉnh bằng memcpy vào bộ nhớ mà nó ghi được. GPU chưa làm gì." },
      { name: "Copy", explanation: "GPU chạy vkCmdCopyBuffer: dữ liệu đi qua bus một lần, vào bộ nhớ riêng của GPU. Không có staging buffer thì bước này không có." },
      { name: "Barrier", explanation: "Barrier bắt lệnh vẽ chờ lệnh copy ghi xong. Bỏ barrier thì GPU có thể đọc khi dữ liệu chưa đến." },
      { name: "Vẽ", explanation: "Ở mọi frame, GPU đọc lại toàn bộ các đỉnh. Lúc này chỗ chúng nằm mới quan trọng. So sánh thời gian đọc ở hai cách." },
    ],
    path: "Các đỉnh đang ở đâu", program: "Dữ liệu của chương trình", staging: "Staging buffer", vertex: "Vertex buffer", cpu: "CPU ghi được", gpu: "trong bộ nhớ GPU", shader: "Vertex shader",
    tooEarly: "đọc khi chưa copy xong", right: "đọc đúng các đỉnh", way: "Cách làm", ways: ["Qua staging buffer", "Để trong bộ nhớ CPU ghi được"], size: "Dung lượng các đỉnh", barrier: "Có barrier",
    once: "Đi qua bus", perFrame: "GPU đọc mỗi frame", share: "Phần của một frame 60 FPS", onlyOnce: "một lần", everyFrame: "ở mọi frame", note: "Tính với 16 GB/s qua bus và 270 GB/s trong bộ nhớ GPU, gần bằng RTX 4060.",
  },
  en: {
    title: "How the vertices get to the GPU",
    steps: [
      { name: "CPU write", explanation: "The CPU copies the vertices with memcpy into memory it can write. The GPU has done nothing yet." },
      { name: "Copy", explanation: "The GPU runs vkCmdCopyBuffer: the data crosses the bus once, into the GPU's own memory. Without a staging buffer there is no such step." },
      { name: "Barrier", explanation: "The barrier makes the draw wait until the copy has been written. Without it, the GPU may read before the data has arrived." },
      { name: "Draw", explanation: "The GPU reads all the vertices again in every frame. This is when their place matters. Compare the time to read them both ways." },
    ],
    path: "Where the vertices are", program: "Data of the program", staging: "Staging buffer", vertex: "Vertex buffer", cpu: "CPU can write", gpu: "in the GPU's memory", shader: "Vertex shader",
    tooEarly: "reads before the copy ends", right: "reads the right vertices", way: "Method", ways: ["Through a staging buffer", "Stay in memory the CPU can write"], size: "Size of the vertices", barrier: "With a barrier",
    once: "Crosses the bus", perFrame: "GPU reads per frame", share: "Part of a frame at 60 FPS", onlyOnce: "once", everyFrame: "in every frame", note: "Calculated with 16 GB/s over the bus and 270 GB/s in the GPU's memory, close to an RTX 4060.",
  },
};

const SIZES = [1, 20, 100];
const BUS = 16;
const GPU_MEMORY = 270;
const FRAME = 1000 / 60;

export function StagingSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [way, setWay] = useState(0);
  const [size, setSize] = useState(1);
  const [barrier, setBarrier] = useState(true);
  const staged = way === 0;
  const tooEarly = staged && !barrier;
  const shader: Box = { text: t.shader, note: tooEarly ? t.tooEarly : t.right, failed: tooEarly };
  const boxes: Box[] = staged
    ? [{ text: t.program }, { text: t.staging, note: t.cpu }, { text: t.vertex, note: t.gpu }, shader]
    : [{ text: t.program }, { text: t.vertex, note: t.cpu }, shader];
  // 1 GB/s is 1 MB per millisecond.
  const milliseconds = SIZES[size] / (staged ? GPU_MEMORY : BUS);
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => (
        <>
          <Chain boxes={boxes} current={staged ? [1, 2, 2, 3][step] : [1, 1, 1, 2][step]} label={t.path} />
          <div className="data">
            <Choice label={t.way} value={way} options={t.ways} onChange={setWay} />
            <Choice label={t.size} value={size} options={SIZES.map((each) => `${each} MB`)} onChange={setSize} />
            {staged && <Checkbox checked={barrier} onChange={setBarrier}>{t.barrier}</Checkbox>}
            <Facts facts={[
              [t.once, staged ? t.onlyOnce : t.everyFrame],
              [t.perFrame, `${milliseconds.toFixed(milliseconds < 0.1 ? 3 : 2)} ms`],
              [t.share, `${((milliseconds / FRAME) * 100).toFixed(1)}%`],
            ]} />
            <p className="caption">{t.note}</p>
          </div>
        </>
      )}
    </SteppedSimulation>
  );
}
