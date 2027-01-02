"use client";

// Why creating an image, allocating memory and connecting the two are three steps.
import type { Locale } from "@lgbg/content";
import { useId, useState } from "react";
import { Chain, Choice, Facts } from "./parts";
import { SteppedSimulation } from "./stepped-simulation";

const FORMATS = [{ name: "R8_UNORM", bytes: 1 }, { name: "R8G8B8A8_UNORM", bytes: 4 }, { name: "R16G16B16A16_SFLOAT", bytes: 8 }];
const ALIGNMENT = 64; // KiB. Every GPU has its own rules; this one is made up.

const TEXT = {
  vi: {
    title: "Image và bộ nhớ của nó",
    steps: [
      { name: "Tạo image", explanation: "VkImage mới chỉ là bản mô tả: kích thước, format và usage. Nó chưa có chỗ nào để chứa pixel." },
      { name: "Hỏi yêu cầu", explanation: "Chương trình hỏi image cần bao nhiêu bộ nhớ. Câu trả lời thường lớn hơn số byte của các pixel, vì GPU có cách sắp xếp riêng." },
      { name: "Cấp phát", explanation: "Chương trình cấp phát một khối bộ nhớ đủ lớn và đúng loại. Khối này chưa liên quan gì đến image." },
      { name: "Gắn lại", explanation: "vkBindImageMemory nối image với khối bộ nhớ. Từ lúc này image mới có chỗ chứa pixel." },
      { name: "Tạo view", explanation: "VkImageView nói cách nhìn vào image: phần nào và theo format nào. Render luôn đi qua view." },
    ],
    size: "Cạnh của image (pixel)", format: "Format", pixels: "Dữ liệu pixel", needed: "GPU cần (ví dụ)", memory: "Bộ nhớ của image", usable: "Render được chưa",
    unknown: "chưa biết", none: "chưa có", bound: "đã gắn", yes: "được", no: "chưa",
  },
  en: {
    title: "An image and its memory",
    steps: [
      { name: "Create the image", explanation: "A VkImage is only a description so far: size, format and usage. It has no place to keep pixels." },
      { name: "Ask what it needs", explanation: "The program asks how much memory the image needs. The answer is often more than the bytes of its pixels, because the GPU arranges them in its own way." },
      { name: "Allocate", explanation: "The program allocates a block of memory that is large enough and of the right kind. It has nothing to do with the image yet." },
      { name: "Bind", explanation: "vkBindImageMemory connects the image to the block. Only now does the image have room for pixels." },
      { name: "Create the view", explanation: "A VkImageView says how to look at the image: which part, and in which format. Rendering always goes through a view." },
    ],
    size: "Side of the image (pixels)", format: "Format", pixels: "Pixel data", needed: "The GPU needs (example)", memory: "Memory of the image", usable: "Ready to render into",
    unknown: "not known yet", none: "none yet", bound: "bound", yes: "yes", no: "not yet",
  },
};

export function ImageMemorySimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const sizeId = useId();
  const [side, setSide] = useState(500);
  const [format, setFormat] = useState(1);
  const { name, bytes } = FORMATS[format];
  const pixels = Math.ceil((side * side * bytes) / 1024);
  const needed = Math.ceil(pixels / ALIGNMENT) * ALIGNMENT;
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => (
        <>
          <Chain
            current={step}
            label={t.steps[step].name}
            boxes={[
              { text: "VkImage", note: `${side} x ${side}, ${name}` }, { text: "VkMemoryRequirements", note: `${needed} KiB` }, { text: "VkDeviceMemory", note: `${needed} KiB` },
              { text: "vkBindImageMemory", note: "VkImage + VkDeviceMemory" }, { text: "VkImageView", note: name },
            ]}
          />
          <div className="data">
            <label htmlFor={sizeId}>{t.size}: <strong>{side} x {side}</strong></label>
            <input id={sizeId} type="range" min="100" max="2000" step="100" value={side} onChange={(event) => setSide(Number(event.target.value))} />
            <Choice label={t.format} value={format} options={FORMATS.map((each) => each.name)} onChange={setFormat} />
            <Facts facts={[
              [t.pixels, `${pixels} KiB`], [t.needed, step >= 1 ? `${needed} KiB` : t.unknown], [t.memory, step >= 3 ? t.bound : t.none], [t.usable, step >= 4 ? t.yes : t.no],
            ]} />
          </div>
        </>
      )}
    </SteppedSimulation>
  );
}
