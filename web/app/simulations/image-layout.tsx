"use client";

// One image that is rendered into and then copied, with and without the barrier in between.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Checkbox, Facts, Timeline } from "./parts";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Image đổi layout nhờ barrier",
    steps: [
      { name: "Image mới", explanation: "Image vừa tạo có layout UNDEFINED: bên trong chưa có gì đáng giữ." },
      { name: "Barrier 1", explanation: "Barrier đầu tiên đổi layout sang COLOR_ATTACHMENT_OPTIMAL, để render ghi vào được." },
      { name: "Render", explanation: "GPU ghi màu vào image." },
      { name: "Barrier 2", explanation: "Barrier thứ hai làm hai việc: bắt copy chờ render ghi xong, và đổi layout sang TRANSFER_SRC_OPTIMAL. Thử bỏ nó đi để xem điều gì sai." },
      { name: "Copy", explanation: "Lệnh copy đọc image, và cần layout TRANSFER_SRC_OPTIMAL." },
    ],
    use: "Dùng barrier 2", render: "render ghi", copy: "copy đọc", lanes: ["GPU: ghi màu", "GPU: copy"],
    layout: "Layout hiện tại", problems: "Lỗi", none: "không có", wrongLayout: "copy cần TRANSFER_SRC_OPTIMAL", hazard: "copy đọc khi render chưa chắc ghi xong",
  },
  en: {
    title: "Barriers change an image's layout",
    steps: [
      { name: "New image", explanation: "A new image has the layout UNDEFINED: there is nothing in it worth keeping." },
      { name: "Barrier 1", explanation: "The first barrier changes the layout to COLOR_ATTACHMENT_OPTIMAL, so rendering can write to it." },
      { name: "Render", explanation: "The GPU writes colors into the image." },
      { name: "Barrier 2", explanation: "The second barrier does two things: it makes the copy wait until rendering has written, and it changes the layout to TRANSFER_SRC_OPTIMAL. Try leaving it out to see what goes wrong." },
      { name: "Copy", explanation: "The copy command reads the image, and needs the layout TRANSFER_SRC_OPTIMAL." },
    ],
    use: "Use barrier 2", render: "render writes", copy: "copy reads", lanes: ["GPU: write colors", "GPU: copy"],
    layout: "Current layout", problems: "Problems", none: "none", wrongLayout: "the copy needs TRANSFER_SRC_OPTIMAL", hazard: "the copy reads while rendering may still be writing",
  },
};

const TIMES = [0, 2, 5, 9, 12];

export function ImageLayoutSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [barrier, setBarrier] = useState(true);
  const copyAt = barrier ? 9 : 5;
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const layout = step === 0 ? "UNDEFINED" : step >= 3 && barrier ? "TRANSFER_SRC_OPTIMAL" : "COLOR_ATTACHMENT_OPTIMAL";
        const problems = step === 4 && !barrier ? `${t.wrongLayout}; ${t.hazard}` : t.none;
        return (
          <>
            <Timeline
              now={TIMES[step]}
              end={16}
              label={`${t.layout}: ${layout}. ${t.problems}: ${problems}`}
              lanes={[
                { name: t.lanes[0], bars: [{ from: 2.5, to: 8.5, text: t.render }] },
                { name: t.lanes[1], bars: [{ from: copyAt + 0.5, to: copyAt + 6, text: t.copy, failed: !barrier }] },
              ]}
            />
            <div className="data">
              <Checkbox checked={barrier} onChange={setBarrier}>{t.use}</Checkbox>
              <p>{t.layout}: <strong className="long">{layout}</strong></p>
              <p>{t.problems}: <strong>{problems}</strong></p>
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
