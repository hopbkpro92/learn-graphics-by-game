"use client";

// Which rendered frames reach the screen, and when, for each present mode. The swapchain has three images.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Facts, Slider, Timeline, type Bar } from "./parts";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Ba present mode, cùng một GPU",
    steps: [
      { name: "FIFO", explanation: "Các ảnh xếp hàng. Màn hình lấy một ảnh ở mỗi nhịp, 16 ms. Khi cả ba image đều bận, GPU phải chờ. Không ảnh nào bị bỏ, không bị xé hình." },
      { name: "MAILBOX", explanation: "GPU không chờ. Ở mỗi nhịp, màn hình lấy ảnh mới nhất đã xong, và các ảnh cũ hơn bị bỏ. Độ trễ thấp, nhưng GPU tốn điện cho cả ảnh không ai thấy." },
      { name: "IMMEDIATE", explanation: "Ảnh lên màn hình ngay khi xong, kể cả khi màn hình đang đọc dở ảnh trước. Khi đó nửa trên và nửa dưới thuộc về hai ảnh: hình bị xé." },
    ],
    lanes: ["GPU render", "Màn hình, mỗi vạch là một nhịp"], gpu: "GPU cần", label: "Các frame theo thời gian",
    rendered: "Frame render xong", dropped: "Frame bị bỏ", torn: "Lần xé hình", waited: "GPU chờ",
  },
  en: {
    title: "Three present modes, the same GPU",
    steps: [
      { name: "FIFO", explanation: "The images stand in line. The screen takes one at each beat, every 16 ms. When all three images are taken, the GPU has to wait. No image is dropped, and nothing is torn." },
      { name: "MAILBOX", explanation: "The GPU does not wait. At each beat the screen takes the newest finished image, and older ones are dropped. The latency is low, but the GPU uses power for images nobody sees." },
      { name: "IMMEDIATE", explanation: "An image goes to the screen as soon as it is done, even while the screen is still reading the last one. Then the upper and lower part belong to two images: the picture is torn." },
    ],
    lanes: ["GPU renders", "Screen, one mark per beat"], gpu: "The GPU needs", label: "The frames over time",
    rendered: "Frames finished", dropped: "Frames dropped", torn: "Times torn", waited: "GPU waited",
  },
};

const BEAT = 16;
const END = BEAT * 7;
const FIFO = 0;
const MAILBOX = 1;

function schedule(mode: number, gpu: number) {
  const frames: { start: number; end: number; shown: number }[] = [];
  let waited = 0;
  while ((frames.at(-1)?.end ?? 0) < END) {
    const n = frames.length;
    const free = frames[n - 1]?.end ?? 0;
    // With three images, a frame needs the one that leaves the screen when the frame before last appears.
    const start = mode === FIFO && n >= 3 ? Math.max(free, frames[n - 2].shown) : free;
    const end = start + gpu;
    const beat = Math.ceil(end / BEAT) * BEAT;
    const shown = mode === FIFO ? Math.max(beat, (frames[n - 1]?.shown ?? 0) + BEAT) : mode === MAILBOX ? beat : end;
    waited += Math.min(start, END) - Math.min(free, END);
    frames.push({ start, end, shown });
  }
  return { frames, waited };
}

export function PresentModeSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [gpu, setGpu] = useState(10);
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(mode) => {
        const { frames, waited } = schedule(mode, gpu);
        // An image that only just appears at the right edge is left out: there is no room for its number.
        // In MAILBOX, a newer frame that is ready for the same beat takes the place of an older one.
        const onScreen = frames.map((frame, n) => ({ ...frame, n })).filter(({ shown, n }) => shown < END - 4 && frames[n + 1]?.shown !== shown);
        const finished = frames.filter(({ end }) => end <= END);
        const dropped = finished.filter(({ shown }, n) => frames[n + 1]?.shown === shown).length;
        const isTorn = (shown: number) => shown % BEAT !== 0;
        const screen: Bar[] = onScreen.map(({ shown, n }, i) => ({ from: shown, to: onScreen[i + 1]?.shown ?? END, text: String(n), failed: isTorn(shown) }));
        return (
          <>
            <Timeline
              now={END}
              end={END}
              ticks={BEAT}
              label={`${t.label}. ${t.steps[mode].name}`}
              lanes={[
                { name: t.lanes[0], bars: finished.map(({ start, end }, n) => ({ from: start, to: end, text: String(n) })) },
                { name: t.lanes[1], bars: screen },
              ]}
            />
            <div className="data">
              <Slider label={t.gpu} value={gpu} min={6} max={30} step={1} unit=" ms" onChange={setGpu} />
              <Facts facts={[
                [t.rendered, String(finished.length)], [t.dropped, String(dropped)], [t.torn, String(screen.filter(({ failed }) => failed).length)], [t.waited, `${waited} ms`],
              ]} />
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
