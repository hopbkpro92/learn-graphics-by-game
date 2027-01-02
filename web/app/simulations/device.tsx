"use client";

// How a program gets from nothing to a queue, on three kinds of GPU.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Chain, Choice } from "./parts";
import { SteppedSimulation } from "./stepped-simulation";

const GPUS = [
  { families: [["graphics", "compute", "transfer"], ["compute", "transfer"], ["transfer"]], dynamicRendering: true },
  { families: [["graphics", "compute", "transfer"]], dynamicRendering: true },
  { families: [["transfer"], ["graphics", "compute", "transfer"]], dynamicRendering: false },
];

const TEXT = {
  vi: {
    title: "Từ chương trình đến queue",
    steps: [
      { name: "Instance", explanation: "Chương trình tạo VkInstance để nói chuyện với Vulkan. Lúc này chưa có GPU nào được chọn." },
      { name: "Physical device", explanation: "Chương trình hỏi máy có những GPU nào và chọn một. Nó chỉ xem thông tin, chưa tạo gì trên GPU." },
      { name: "Queue family", explanation: "Mỗi GPU có một danh sách queue family. Chương trình tìm family đầu tiên hỗ trợ graphics." },
      { name: "Device", explanation: "Chương trình tạo VkDevice và ghi rõ những feature cần bật, ở đây là dynamicRendering. GPU không hỗ trợ thì việc tạo device thất bại." },
      { name: "Queue", explanation: "Queue được tạo cùng device. Chương trình chỉ cần lấy ra để bắt đầu gửi việc." },
    ],
    gpu: "GPU", gpus: ["Card đồ họa rời (ví dụ)", "GPU tích hợp (ví dụ)", "Card cũ (ví dụ)"],
    family: "Family", supports: "Hỗ trợ", chosen: "được chọn", result: "Kết quả của bước này",
    results: (family: number, works: boolean) => [
      "Có instance", "Đã chọn GPU", `Chọn family ${family}`, works ? "Có device" : "VK_ERROR_FEATURE_NOT_PRESENT", works ? "Có queue, sẵn sàng gửi việc" : "Không có device nên không có queue",
    ],
  },
  en: {
    title: "From the program to a queue",
    steps: [
      { name: "Instance", explanation: "The program creates a VkInstance to talk to Vulkan. No GPU has been chosen yet." },
      { name: "Physical device", explanation: "The program asks which GPUs the machine has and picks one. It only reads information and creates nothing on the GPU." },
      { name: "Queue family", explanation: "Every GPU has a list of queue families. The program looks for the first one that supports graphics." },
      { name: "Device", explanation: "The program creates a VkDevice and names the features to turn on, here dynamicRendering. If the GPU does not support one, creating the device fails." },
      { name: "Queue", explanation: "Queues are created together with the device. The program only has to get one to start sending work." },
    ],
    gpu: "GPU", gpus: ["Graphics card (example)", "Integrated GPU (example)", "Old card (example)"],
    family: "Family", supports: "Supports", chosen: "chosen", result: "Result of this step",
    results: (family: number, works: boolean) => [
      "There is an instance", "A GPU is chosen", `Family ${family} is chosen`, works ? "There is a device" : "VK_ERROR_FEATURE_NOT_PRESENT", works ? "There is a queue, ready for work" : "No device, so no queue",
    ],
  },
};

export function DeviceSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [gpu, setGpu] = useState(0);
  const { families, dynamicRendering } = GPUS[gpu];
  const chosen = families.findIndex((supported) => supported.includes("graphics"));
  const results = t.results(chosen, dynamicRendering);
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => (
        <>
          <Chain
            current={step}
            label={results[step]}
            boxes={["VkInstance", "VkPhysicalDevice", "Queue family", "VkDevice", "VkQueue"].map((text, index) => ({ text, failed: index >= 3 && !dynamicRendering }))}
          />
          <div className="data">
            <p>{t.result}: <strong>{results[step]}</strong></p>
            <Choice label={t.gpu} value={gpu} options={t.gpus} onChange={setGpu} />
            <table>
              <thead><tr><th>{t.family}</th><th>{t.supports}</th></tr></thead>
              <tbody>
                {families.map((supported, index) => (
                  <tr key={index}><th scope="row">{index}</th><td>{supported.join(", ")}{step >= 2 && index === chosen && <b> ({t.chosen})</b>}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </SteppedSimulation>
  );
}
