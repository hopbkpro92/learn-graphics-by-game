"use client";

// From a numbered place in the shader to a real buffer, and what the picture looks like for each way to fill it in.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { House } from "./house";
import { lookAt, multiply, perspective, rotateY } from "./math3d";
import { Chain, Checkbox, Choice, type Box } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Shader tìm thấy buffer bằng cách nào",
    steps: [
      { name: "Set layout", explanation: "Set layout chỉ nói shader chờ gì: binding 0 là một uniform buffer. Chưa có buffer nào ở đây." },
      { name: "Cấp phát set", explanation: "Một set được cấp phát từ pool theo layout đó. Binding 0 của nó còn trống." },
      { name: "Ghi vào set", explanation: "vkUpdateDescriptorSets cho binding 0 trỏ tới một buffer. Set chỉ giữ địa chỉ, không chép dữ liệu. Chọn buffer khác để xem." },
      { name: "Bind và vẽ", explanation: "Lệnh vẽ dùng set đang được bind. Shader đi theo binding 0 đến buffer, và đọc camera ở đó." },
    ],
    shader: "Shader: set 0, binding 0", layout: "Set layout", expects: "binding 0: uniform buffer", set: "Descriptor set", empty: "binding 0: trống", points: (buffer: string) => `binding 0: ${buffer}`,
    target: "Binding 0 trỏ tới", targets: ["Buffer của camera gần", "Buffer của camera xa", "Chưa ghi gì"], short: ["camera gần", "camera xa"], bound: "Set được bind trước khi vẽ",
    result: "Kết quả", drawn: "Ngôi nhà, nhìn từ", notYet: "chưa vẽ", noSet: "lỗi: không có set nào được bind", noBuffer: "lỗi: binding 0 chưa trỏ tới đâu", path: "Đường đi từ shader đến dữ liệu",
  },
  en: {
    title: "How the shader finds the buffer",
    steps: [
      { name: "Set layout", explanation: "The set layout only says what the shader expects: binding 0 is a uniform buffer. There is no buffer here yet." },
      { name: "Allocate a set", explanation: "A set is allocated from the pool with that layout. Its binding 0 is still empty." },
      { name: "Write to the set", explanation: "vkUpdateDescriptorSets points binding 0 at a buffer. The set only keeps the address and copies no data. Pick another buffer to see." },
      { name: "Bind and draw", explanation: "The draw command uses the set that is bound. The shader follows binding 0 to the buffer, and reads the camera there." },
    ],
    shader: "Shader: set 0, binding 0", layout: "Set layout", expects: "binding 0: uniform buffer", set: "Descriptor set", empty: "binding 0: empty", points: (buffer: string) => `binding 0: ${buffer}`,
    target: "Binding 0 points to", targets: ["Buffer of the near camera", "Buffer of the far camera", "Nothing written"], short: ["near camera", "far camera"], bound: "The set is bound before drawing",
    result: "Result", drawn: "The house, seen from the", notYet: "not drawn yet", noSet: "error: no set is bound", noBuffer: "error: binding 0 points nowhere", path: "The path from the shader to the data",
  },
};

const MODEL = rotateY(30);
const CAMERAS = [5, 11].map((distance) => multiply(perspective(60, 0.1, 100), lookAt([0, distance * 0.3, distance], [0, 0, 0])));

export function DescriptorSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [target, setTarget] = useState(0);
  const [bound, setBound] = useState(true);
  const isWritten = target < CAMERAS.length;
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const error = step < 3 ? null : !bound ? t.noSet : !isWritten ? t.noBuffer : null;
        const drawn = step === 3 && !error;
        const result = step < 3 ? t.notYet : error ?? `${t.drawn} ${t.short[target]}`;
        const boxes: Box[] = [
          { text: t.layout, note: t.expects },
          { text: t.set, note: step >= 2 && isWritten ? t.points(t.short[target]) : t.empty },
          { text: isWritten ? t.targets[target] : "?", failed: !isWritten },
          { text: t.shader, note: error ?? undefined, failed: Boolean(error) },
        ];
        return (
          <>
            <Chain boxes={boxes} current={step} label={t.path} />
            <div className="data">
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.result}: ${result}`}>
                <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
                {drawn && <House mvp={multiply(CAMERAS[target], MODEL)} />}
              </svg>
              <p>{t.result}: <strong className="long">{result}</strong></p>
              <Choice label={t.target} value={target} options={t.targets} onChange={setTarget} />
              <Checkbox checked={bound} onChange={setBound}>{t.bound}</Checkbox>
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
