"use client";

// When the CPU and the GPU work on which frame, for a number of frames in flight.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Choice, Facts, Slider, Timeline } from "./parts";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "CPU và GPU chia nhau các frame",
    steps: [
      { name: "Frame 0", explanation: "CPU ghi lệnh cho frame 0 rồi submit. Chưa có frame nào trước đó nên nó không phải chờ." },
      { name: "Frame 1", explanation: "Khi có từ 2 frame in flight, CPU ghi luôn frame 1 bằng bộ tài nguyên khác, trong lúc GPU render frame 0. Khi chỉ có 1, CPU phải chờ GPU xong." },
      { name: "Frame 2", explanation: "Với 2 frame in flight, frame 2 dùng lại tài nguyên của frame 0. CPU chờ fence của frame 0, rồi mới ghi." },
      { name: "Đều đặn", explanation: "Sau vài frame, nhịp trở nên đều. Hãy đổi số frame in flight, và so thời gian mỗi frame với độ trễ." },
    ],
    lanes: ["CPU ghi lệnh", "GPU render"], inFlight: "Frames in flight", cpu: "CPU cần", gpu: "GPU cần",
    each: "Thời gian mỗi frame", latency: "Độ trễ của một frame", cpuWait: "CPU chờ mỗi frame", gpuWait: "GPU nghỉ mỗi frame", label: "Các frame theo thời gian",
  },
  en: {
    title: "The CPU and the GPU share the frames",
    steps: [
      { name: "Frame 0", explanation: "The CPU records the commands of frame 0 and submits them. There is no earlier frame, so it does not have to wait." },
      { name: "Frame 1", explanation: "With 2 or more frames in flight, the CPU records frame 1 right away with other resources, while the GPU renders frame 0. With only 1, the CPU has to wait for the GPU." },
      { name: "Frame 2", explanation: "With 2 frames in flight, frame 2 reuses the resources of frame 0. The CPU waits for the fence of frame 0, and only then records." },
      { name: "Steady", explanation: "After a few frames the rhythm is steady. Change the number of frames in flight, and compare the time per frame with the latency." },
    ],
    lanes: ["CPU records", "GPU renders"], inFlight: "Frames in flight", cpu: "The CPU needs", gpu: "The GPU needs",
    each: "Time per frame", latency: "Latency of a frame", cpuWait: "CPU waits per frame", gpuWait: "GPU rests per frame", label: "The frames over time",
  },
};

const COUNT = 16;

function schedule(inFlight: number, cpu: number, gpu: number) {
  const frames: { cpuStart: number; cpuEnd: number; gpuStart: number; gpuEnd: number }[] = [];
  for (let n = 0; n < COUNT; n++) {
    const cpuStart = Math.max(frames[n - 1]?.cpuEnd ?? 0, frames[n - inFlight]?.gpuEnd ?? 0);
    const cpuEnd = cpuStart + cpu;
    const gpuStart = Math.max(cpuEnd, frames[n - 1]?.gpuEnd ?? 0);
    frames.push({ cpuStart, cpuEnd, gpuStart, gpuEnd: gpuStart + gpu });
  }
  return frames;
}

export function FramesInFlightSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [more, setMore] = useState(1);
  const [cpu, setCpu] = useState(6);
  const [gpu, setGpu] = useState(10);
  const frames = schedule(more + 1, cpu, gpu);
  const end = 4 * (cpu + gpu); // The same for every number of frames in flight, so that they can be compared
  const visible = frames.map((frame, n) => ({ ...frame, text: String(n) }));
  const [before, last] = frames.slice(-2);
  const each = last.gpuEnd - before.gpuEnd;
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => (
        <>
          <Timeline
            now={step === 3 ? end : frames[step].cpuEnd}
            end={end}
            label={`${t.label}. ${t.steps[step].name}`}
            lanes={[
              { name: t.lanes[0], bars: visible.filter((f) => f.cpuEnd <= end).map((f) => ({ from: f.cpuStart, to: f.cpuEnd, text: f.text })) },
              { name: t.lanes[1], bars: visible.filter((f) => f.gpuEnd <= end).map((f) => ({ from: f.gpuStart, to: f.gpuEnd, text: f.text })) },
            ]}
          />
          <div className="data">
            <Choice label={t.inFlight} value={more} options={["1", "2", "3"]} onChange={setMore} />
            <Slider label={t.cpu} value={cpu} min={2} max={16} step={1} unit=" ms" onChange={setCpu} />
            <Slider label={t.gpu} value={gpu} min={2} max={16} step={1} unit=" ms" onChange={setGpu} />
            <Facts facts={[
              [t.each, `${each} ms`], [t.latency, `${last.gpuEnd - last.cpuStart} ms`], [t.cpuWait, `${each - cpu} ms`], [t.gpuWait, `${each - gpu} ms`],
            ]} />
          </div>
        </>
      )}
    </SteppedSimulation>
  );
}
