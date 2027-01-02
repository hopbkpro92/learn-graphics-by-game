"use client";

// A camera as a position, a yaw and a pitch: seen from above, from the side, and through its own eyes.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { House } from "./house";
import { lookAt, multiply, perspective, type Vec3 } from "./math3d";
import { Checkbox, Choice, Facts, Slider } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Yaw, pitch và bốn phím",
    steps: [
      { name: "Yaw", explanation: "Nhìn từ trên xuống. Yaw 0 nhìn về -z, tức là lên phía trên hình. Kéo yaw: cả hướng tới và hướng phải đều quay theo." },
      { name: "Di chuyển", explanation: "Mỗi phím cộng thêm một hướng. Giữ W và D cùng lúc, rồi so quãng đường đi được trong 1 giây khi có và không có normalize." },
      { name: "Pitch", explanation: "Nhìn từ bên cạnh. Kéo pitch quá 90 độ: camera nhìn ra sau lưng và lộn ngược. Vì vậy game giới hạn nó ở 89 độ." },
      { name: "Qua camera", explanation: "Ma trận view kết hợp vị trí, yaw và pitch. Đây là ngôi nhà khi nhìn bằng camera đó." },
    ],
    keys: "Phím đang giữ", options: ["W", "W và D"], normalize: "Normalize hướng đi", forward: "Hướng tới", right: "Hướng phải", look: "Hướng nhìn", walked: "Đi được trong 1 giây", top: "Nhìn từ trên", side: "Nhìn từ bên cạnh", seen: "Nhìn qua camera",
    state: "Camera", fine: "đầu hướng lên", flipped: "lộn ngược", floor: "sàn",
  },
  en: {
    title: "Yaw, pitch and four keys",
    steps: [
      { name: "Yaw", explanation: "Seen from above. Yaw 0 looks along -z, which is up in this drawing. Drag the yaw: both the forward and the right direction turn with it." },
      { name: "Moving", explanation: "Each key adds a direction. Hold W and D together, and compare how far you get in 1 second with and without normalizing." },
      { name: "Pitch", explanation: "Seen from the side. Drag the pitch beyond 90 degrees: the camera looks behind itself, upside down. That is why games stop at 89 degrees." },
      { name: "Through the camera", explanation: "The view matrix combines the position, yaw and pitch. This is the house, seen with that camera." },
    ],
    keys: "Keys held down", options: ["W", "W and D"], normalize: "Normalize the direction", forward: "Forward", right: "Right", look: "Looks along", walked: "Walked in 1 second", top: "Seen from above", side: "Seen from the side", seen: "Seen through the camera",
    state: "Camera", fine: "head up", flipped: "upside down", floor: "floor",
  },
};

const SPEED = 2.5;
const show = (v: number[]) => v.map((part) => (Math.abs(part) < 0.005 ? 0 : part).toFixed(2)).join(", ");
const arrow = (x: number, y: number, dx: number, dy: number) => {
  const [tx, ty] = [x + dx, y + dy], length = Math.hypot(dx, dy), [ux, uy] = [dx / length, dy / length];
  return `M${x} ${y}L${tx} ${ty}M${tx - 0.7 * ux - 0.4 * uy} ${ty - 0.7 * uy + 0.4 * ux}L${tx} ${ty}L${tx - 0.7 * ux + 0.4 * uy} ${ty - 0.7 * uy - 0.4 * ux}`;
};

export function CameraSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [yaw, setYaw] = useState(-30);
  const [pitch, setPitch] = useState(-10);
  const [keys, setKeys] = useState(0);
  const [normalized, setNormalized] = useState(false);
  const [y, p] = [yaw, pitch].map((degrees) => (degrees * Math.PI) / 180);
  const forward: Vec3 = [Math.sin(y), 0, -Math.cos(y)], right: Vec3 = [Math.cos(y), 0, Math.sin(y)];
  const look: Vec3 = [Math.cos(p) * Math.sin(y), Math.sin(p), -Math.cos(p) * Math.cos(y)];
  const sum = forward.map((part, i) => part + (keys ? right[i] : 0));
  const length = normalized ? 1 : Math.hypot(...sum);
  const walk = sum.map((part) => (part / Math.hypot(...sum)) * length);
  const flipped = Math.abs(pitch) > 90;
  const eye: Vec3 = [2.6, 0.4, 4.5];
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const facts: [string, string][] = [
          step === 1 ? [t.walked, `${(length * SPEED).toFixed(2)} m`] : step === 0 ? [t.forward, show(forward)] : [t.look, show(look)],
          step < 2 ? [t.right, show(right)] : [t.state, flipped ? t.flipped : t.fine],
        ];
        const view = multiply(perspective(60, 0.1, 100), lookAt(eye, eye.map((part, i) => part + look[i]) as Vec3));
        return (
          <>
            {step < 2 && (
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.top}. ${facts.map((fact) => fact.join(": ")).join(". ")}`}>
                {Array.from({ length: 7 }, (_, i) => <path key={i} className="grid" d={`M${2 + i * 2} 0V16M0 ${2 + i * 2}H16`} />)}
                <path className="arrow" d={arrow(8, 10, right[0] * 4, right[2] * 4)} />
                <path className="arrow" d={arrow(8, 10, forward[0] * 4, forward[2] * 4)} />
                <text className="lane" style={{ textAnchor: "middle" }} x={8 + forward[0] * 5} y={10 + forward[2] * 5}>{t.forward}</text>
                <text className="lane" style={{ textAnchor: "middle" }} x={8 + right[0] * 5.4} y={10 + right[2] * 5.4}>{t.right}</text>
                {step === 1 && <path className="now" d={arrow(8, 10, walk[0] * 6, walk[2] * 6)} />}
                <circle cx="8" cy="10" r="0.6" fill="#c2410c" />
              </svg>
            )}
            {step === 2 && (
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.side}. ${t.state}: ${facts[1][1]}`}>
                <path className="grid" d="M0 14H16" />
                <text className="lane" style={{ textAnchor: "middle" }} x="14" y="15">{t.floor}</text>
                <g transform={`rotate(${-pitch} 6 8)`}>
                  <path className="now" d={arrow(6, 8, 7, 0)} />
                  <path className="arrow" d={arrow(6, 8, 0, -2.5)} />
                  <circle cx="6" cy="8" r="0.6" fill="#c2410c" />
                </g>
              </svg>
            )}
            {step === 3 && (
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.seen}. ${facts.map((fact) => fact.join(": ")).join(". ")}`}>
                <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
                <House mvp={view} />
              </svg>
            )}
            <div className="data">
              <Facts facts={facts} />
              {step !== 2 && <Slider label="Yaw" value={yaw} min={-60} max={60} step={5} unit="°" onChange={setYaw} />}
              {step >= 2 && <Slider label="Pitch" value={pitch} min={step === 2 ? -120 : -40} max={step === 2 ? 120 : 40} step={5} unit="°" onChange={setPitch} />}
              {step === 1 && <Choice label={t.keys} value={keys} options={t.options} onChange={setKeys} />}
              {step === 1 && <Checkbox checked={normalized} onChange={setNormalized}>{t.normalize}</Checkbox>}
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
