"use client";

// The CPU and the GPU work at the same time, so the CPU must wait before it reads.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Checkbox, Facts, Timeline } from "./parts";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "CPU ghi lệnh, GPU thực thi",
    steps: [
      { name: "Ghi lệnh", explanation: "CPU gọi các lệnh vkCmd... Chúng chỉ được ghi vào command buffer. GPU chưa làm gì." },
      { name: "Kết thúc ghi", explanation: "vkEndCommandBuffer đóng command buffer lại. Nó sẵn sàng để gửi, nhưng GPU vẫn chưa biết gì." },
      { name: "Submit", explanation: "vkQueueSubmit2 đưa command buffer vào queue rồi trả về ngay, không chờ GPU làm xong." },
      { name: "GPU thực thi", explanation: "GPU chạy các lệnh đã ghi. CPU cũng đang chạy, nên chương trình phải quyết định: chờ, hay đi tiếp." },
      { name: "CPU đọc ảnh", explanation: "CPU đọc kết quả. Chỉ khi đã chờ fence, nó mới chắc chắn GPU đã ghi xong." },
    ],
    wait: "CPU chờ fence trước khi đọc", cpu: "CPU", gpu: "GPU", record: "ghi", waiting: "chờ fence", read: "đọc", execute: "thực thi",
    state: "Command buffer", states: ["Recording", "Executable", "Pending", "Pending"], after: "Executable hoặc Invalid",
    fence: "Fence", signaled: "đã signal", unsignaled: "chưa signal", image: "Ảnh CPU đọc được", nothing: "chưa đọc", good: "đầy đủ", bad: "không biết trước: GPU chưa ghi xong",
  },
  en: {
    title: "The CPU records, the GPU executes",
    steps: [
      { name: "Record", explanation: "The CPU calls vkCmd... commands. They are only recorded into the command buffer. The GPU does nothing yet." },
      { name: "End recording", explanation: "vkEndCommandBuffer closes the command buffer. It is ready to be sent, but the GPU still knows nothing." },
      { name: "Submit", explanation: "vkQueueSubmit2 puts the command buffer into the queue and returns at once, without waiting for the GPU." },
      { name: "The GPU executes", explanation: "The GPU runs the recorded commands. The CPU is running too, so the program has to decide: wait, or go on." },
      { name: "The CPU reads", explanation: "The CPU reads the result. Only after waiting for the fence is it sure that the GPU has finished writing." },
    ],
    wait: "The CPU waits for the fence before it reads", cpu: "CPU", gpu: "GPU", record: "record", waiting: "wait for fence", read: "read", execute: "execute",
    state: "Command buffer", states: ["Recording", "Executable", "Pending", "Pending"], after: "Executable or Invalid",
    fence: "Fence", signaled: "signaled", unsignaled: "not signaled", image: "Image the CPU reads", nothing: "not read yet", good: "complete", bad: "unpredictable: the GPU is still writing",
  },
};

const GPU_START = 5;
const GPU_END = 12;

export function CommandBufferSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [waits, setWaits] = useState(true);
  const readAt = waits ? GPU_END : GPU_START;
  const times = [2, 4, GPU_START, waits ? 9 : GPU_START + 1, readAt + 2];
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const now = times[step];
        const finished = now >= GPU_END;
        const image = step < 4 ? t.nothing : waits ? t.good : t.bad;
        return (
          <>
            <Timeline
              now={now}
              end={16}
              label={`${t.steps[step].name}. ${t.image}: ${image}`}
              lanes={[
                { name: t.cpu, bars: [{ from: 0, to: 4, text: t.record }, ...(waits ? [{ from: GPU_START, to: GPU_END, text: t.waiting }] : []), { from: readAt, to: readAt + 3, text: t.read, failed: !waits }] },
                { name: t.gpu, bars: [{ from: GPU_START, to: GPU_END, text: t.execute }] },
              ]}
            />
            <div className="data">
              <Checkbox checked={waits} onChange={setWaits}>{t.wait}</Checkbox>
              <Facts facts={[[t.state, finished ? t.after : t.states[Math.min(step, 3)]], [t.fence, finished ? t.signaled : t.unsignaled], [t.image, image]]} />
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
