"use client";

// One gray pixel on its way from the texture to the screen, with and without the conversions.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Chain, Checkbox, Facts, Slider, type Box } from "./parts";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Một pixel từ texture ra màn hình",
    steps: [
      { name: "Số trong file", explanation: "Texture lưu một con số từ 0 đến 255. Kéo nó đến 128: con số là một nửa, nhưng màn hình chỉ phát ra khoảng 22% ánh sáng." },
      { name: "Shader đọc", explanation: "Với format SRGB, GPU đổi con số thành lượng ánh sáng. Với UNORM, shader nhận nguyên con số đó." },
      { name: "Nhân độ sáng", explanation: "Shader nhân với lượng ánh sáng chiếu tới. Phép nhân này chỉ có nghĩa khi cả hai đều là lượng ánh sáng." },
      { name: "Ghi vào ảnh", explanation: "Với format SRGB, GPU đổi ngược lại khi ghi. Bỏ chọn một trong hai ô để xem ảnh tối đi hoặc nhạt đi." },
    ],
    stored: "Số trong texture", light: "Ánh sáng chiếu tới", texture: "Texture là SRGB", target: "Ảnh kết quả là SRGB",
    boxes: ["Texture", "Shader đọc được", "Sau khi nhân", "Ảnh kết quả"], of: "trên 255", result: "Trên màn hình", real: "Nếu tính đúng", verdict: "So với ánh sáng thật", gives: "ánh sáng", right: "đúng", dark: "quá tối", pale: "quá sáng", path: "Đường đi của pixel",
  },
  en: {
    title: "One pixel from the texture to the screen",
    steps: [
      { name: "The number in the file", explanation: "The texture stores a number from 0 to 255. Drag it to 128: the number is half, but the screen gives off only about 22% of the light." },
      { name: "The shader reads", explanation: "With an SRGB format, the GPU turns the number into an amount of light. With UNORM, the shader gets the number as it is." },
      { name: "Multiply", explanation: "The shader multiplies by the light that arrives. That only makes sense if both are amounts of light." },
      { name: "Write the picture", explanation: "With an SRGB format, the GPU converts back while writing. Clear one of the two boxes to see the picture turn dark or pale." },
    ],
    stored: "Number in the texture", light: "Light that arrives", texture: "The texture is SRGB", target: "The target is SRGB",
    boxes: ["Texture", "The shader reads", "After multiplying", "The picture"], of: "of 255", result: "On the screen", real: "If done right", verdict: "Compared to real light", gives: "light", right: "right", dark: "too dark", pale: "too bright", path: "The way of the pixel",
  },
};

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const gray = (stored: number) => `rgb(${Array(3).fill(Math.round(stored * 255)).join(" ")})`;

export function SrgbSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [stored, setStored] = useState(128);
  const [light, setLight] = useState(50);
  const [texture, setTexture] = useState(true);
  const [target, setTarget] = useState(true);
  const read = texture ? toLinear(stored / 255) : stored / 255;
  const lit = (read * light) / 100;
  const written = target ? toSrgb(lit) : lit;
  const real = toSrgb((toLinear(stored / 255) * light) / 100);
  const difference = Math.round(written * 255) - Math.round(real * 255);
  const percent = (value: number) => `${Math.round(toLinear(value) * 100)}% ${t.gives}`;
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const boxes: Box[] = [
          { text: t.boxes[0], note: `${stored} ${t.of}` },
          { text: t.boxes[1], note: read.toFixed(2) },
          { text: t.boxes[2], note: `${read.toFixed(2)} x ${(light / 100).toFixed(2)} = ${lit.toFixed(2)}` },
          { text: t.boxes[3], note: `${Math.round(written * 255)} ${t.of}`, failed: difference !== 0 },
        ];
        const shown = step === 3 ? written : stored / 255;
        const facts: [string, string][] = step === 3
          ? [[t.result, percent(written)], [t.real, percent(real)], [t.verdict, difference === 0 ? t.right : difference < 0 ? t.dark : t.pale]]
          : [[t.boxes[0], percent(stored / 255)]];
        return (
          <>
            <Chain boxes={boxes} current={step} label={t.path} />
            <div className="data">
              <svg viewBox="0 0 16 4" role="img" aria-label={facts.map((fact) => fact.join(": ")).join(", ")}>
                <rect width="8" height="4" fill={gray(shown)} />
                <rect x="8" width="8" height="4" fill={gray(step === 3 ? real : shown)} />
              </svg>
              <Facts facts={facts} />
              <Slider label={t.stored} value={stored} min={0} max={255} step={1} onChange={setStored} />
              {step >= 2 && <Slider label={t.light} value={light} min={0} max={100} step={5} unit="%" onChange={setLight} />}
              {step >= 1 && <Checkbox checked={texture} onChange={setTexture}>{t.texture}</Checkbox>}
              {step === 3 && <Checkbox checked={target} onChange={setTarget}>{t.target}</Checkbox>}
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
