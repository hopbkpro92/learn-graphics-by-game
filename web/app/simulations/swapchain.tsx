"use client";

// One frame of a game: an image leaves the swapchain, is rendered into, and comes back to be shown.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Checkbox, Facts, Timeline } from "./parts";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Một frame đi qua swapchain",
    steps: [
      { name: "Acquire", explanation: "Chương trình xin một image để render vào. Image A đang hiện trên màn hình nên swapchain đưa image B. Semaphore imageAvailable báo cho GPU khi B dùng được." },
      { name: "Submit", explanation: "CPU gửi command buffer rồi đi tiếp ngay. GPU chờ imageAvailable, rồi bắt đầu render vào B. Khi xong, nó signal semaphore renderFinished và fence." },
      { name: "Present", explanation: "CPU yêu cầu hiện image B, dù GPU có thể chưa render xong. Vì vậy present phải chờ renderFinished. Thử bỏ việc chờ để xem điều gì sai." },
      { name: "Render xong", explanation: "GPU render xong B và signal renderFinished cùng fence. Fence cho CPU biết command buffer của frame này dùng lại được." },
      { name: "Hiển thị", explanation: "Màn hình chuyển sang image B. Image A được trả về swapchain, và frame sau có thể xin lại nó." },
    ],
    wait: "Present chờ semaphore renderFinished", lanes: ["CPU", "GPU", "Màn hình"],
    bars: { acquire: "acquire", submit: "submit", present: "present", render: "render vào B", old: "hiện A", new: "hiện B" },
    shown: "đang hiển thị", free: "rảnh", yours: "của chương trình", rendering: "đang render", queued: "chờ hiển thị", torn: "đang hiển thị khi chưa render xong", image: "Image",
    fence: "Fence", signaled: "đã signal", unsignaled: "chưa signal",
  },
  en: {
    title: "One frame going through the swapchain",
    steps: [
      { name: "Acquire", explanation: "The program asks for an image to render into. Image A is on the screen, so the swapchain hands out image B. The semaphore imageAvailable tells the GPU when B can be used." },
      { name: "Submit", explanation: "The CPU sends the command buffer and goes on at once. The GPU waits for imageAvailable, then starts rendering into B. When it is done, it signals the semaphore renderFinished and the fence." },
      { name: "Present", explanation: "The CPU asks to show image B, although the GPU may not have finished it. So presenting has to wait for renderFinished. Try leaving out the wait to see what goes wrong." },
      { name: "Rendering done", explanation: "The GPU finishes B and signals renderFinished and the fence. The fence tells the CPU that this frame's command buffer can be used again." },
      { name: "Show", explanation: "The screen switches to image B. Image A goes back to the swapchain, and a later frame can acquire it." },
    ],
    wait: "Present waits for the semaphore renderFinished", lanes: ["CPU", "GPU", "Screen"],
    bars: { acquire: "acquire", submit: "submit", present: "present", render: "render into B", old: "show A", new: "show B" },
    shown: "on the screen", free: "free", yours: "held by the program", rendering: "being rendered", queued: "waiting to be shown", torn: "on the screen before it is finished", image: "Image",
    fence: "Fence", signaled: "signaled", unsignaled: "not signaled",
  },
};

const TIMES = [1.5, 5, 7.6, 11, 14];
const RENDER_END = 11;

export function SwapchainSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [waits, setWaits] = useState(true);
  const showAt = waits ? 12 : 7;
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const now = TIMES[step];
        const isShown = now >= showAt;
        const b = isShown ? (now < RENDER_END ? t.torn : t.shown) : step === 0 ? t.yours : step === 1 ? t.rendering : t.queued;
        return (
          <>
            <Timeline
              now={now}
              end={16}
              label={`${t.steps[step].name}. ${t.image} B: ${b}`}
              lanes={[
                { name: t.lanes[0], bars: [{ from: 0, to: 3.3, text: t.bars.acquire }, { from: 3.3, to: 6.4, text: t.bars.submit }, { from: 6.4, to: 9.7, text: t.bars.present }] },
                { name: t.lanes[1], bars: [{ from: 4.5, to: RENDER_END, text: t.bars.render }] },
                { name: t.lanes[2], bars: [{ from: 0, to: showAt, text: t.bars.old }, { from: showAt, to: 16, text: t.bars.new, failed: !waits }] },
              ]}
            />
            <div className="data">
              <Checkbox checked={waits} onChange={setWaits}>{t.wait}</Checkbox>
              <Facts facts={[
                [`${t.image}\u00a0A`, isShown ? t.free : t.shown], [`${t.image}\u00a0B`, b], [`${t.image}\u00a0C`, t.free], [t.fence, now >= RENDER_END ? t.signaled : t.unsignaled],
              ]} />
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
