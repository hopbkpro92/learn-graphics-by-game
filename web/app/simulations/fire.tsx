"use client";

// How rebirth keeps a fire burning, and how two waves make its light flicker.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Checkbox, Facts, Slider } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "60 hạt lửa",
    steps: [
      { name: "Tái sinh", explanation: "Kéo thời gian để lửa cháy. Mỗi hạt bay lên, nhỏ dần và đỏ dần. Sau đó hãy tắt tái sinh và kéo tiếp." },
      { name: "Nhấp nháy", explanation: "Đường vàng là độ sáng của ngọn lửa theo thời gian. Với một sóng, mắt nhận ra nhịp ngay. Thêm sóng thứ hai, nhịp đó biến mất." },
    ],
    time: "Thời gian", rebirth: "Tái sinh", burning: "Hạt đang cháy", flame: "Các hạt lửa", second: "Thêm sóng thứ hai", brightness: "Độ sáng", wave: "Độ sáng của lửa theo thời gian",
  },
  en: {
    title: "60 particles of fire",
    steps: [
      { name: "Rebirth", explanation: "Drag the time to let the fire burn. Each particle rises, and gets smaller and redder. Then turn off rebirth, and drag on." },
      { name: "Flicker", explanation: "The yellow line is the brightness of the fire over time. With one wave, the eye notices the rhythm at once. Add the second one, and the rhythm disappears." },
    ],
    time: "Time", rebirth: "Rebirth", burning: "Particles on fire", flame: "The particles of the fire", second: "Add the second wave", brightness: "Brightness", wave: "The brightness of the fire over time",
  },
};

const COUNT = 60;
/** A number from 0 to 1 that looks random, but is always the same for the same input. */
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const flicker = (time: number, second: boolean) => 1 + 0.2 * Math.sin(time * 17) + (second ? 0.15 * Math.sin(time * 31) : 0);

export function FireSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [time, setTime] = useState(0.8);
  const [rebirth, setRebirth] = useState(true);
  const [second, setSecond] = useState(false);
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const slider = <Slider label={t.time} value={time} min={0} max={3} step={0.1} unit=" s" onChange={setTime} />;
        if (step === 1) {
          const y = (at: number) => 16 - flicker(at, second) * 9;
          const facts: [string, string][] = [[t.brightness, number.format(flicker(time, second))]];
          return (
            <>
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.wave}. ${facts[0].join(": ")}`}>
                <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
                <path d={`M0 7H${SIZE}`} stroke="#39415c" strokeWidth="0.1" />
                <path d={`M${Array.from({ length: 161 }, (_, i) => `${i / 10} ${y((i / 160) * 3).toFixed(3)}`).join("L")}`} fill="none" stroke="#ffb454" strokeWidth="0.16" strokeLinejoin="round" />
                <circle cx={(time / 3) * SIZE} cy={y(time)} r="0.4" fill="#ffd75e" />
              </svg>
              <div className="data">
                <Facts facts={facts} />
                {slider}
                <Checkbox checked={second} onChange={setSecond}>{t.second}</Checkbox>
              </div>
            </>
          );
        }
        const flames = Array.from({ length: COUNT }, (_, id) => {
          const lifetime = 0.5 + 0.9 * hash(id), lived = time + lifetime * hash(id + 100); // They do not start together
          const births = Math.floor(lived / lifetime), seed = id + 1000 * births;
          const life = (lived % lifetime) / lifetime, side = hash(seed + 200) * 2 - 1;
          return { id, life, burning: rebirth || births === 0, x: 8 + side * 2.2 * (1 - 0.8 * life), y: 13 - life * lifetime * (6 + 3 * hash(seed + 300)) };
        }).filter(({ burning }) => burning);
        const facts: [string, string][] = [[t.burning, `${flames.length} / ${COUNT}`]];
        return (
          <>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.flame}. ${facts[0].join(": ")}`}>
              <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
              {flames.map(({ id, life, x, y }) => (
                <circle key={id} cx={x} cy={y} r={0.9 - 0.55 * life} fill={`rgb(255 ${Math.round(190 - 150 * life)} ${Math.round(70 - 60 * life)})`} opacity={0.75 * (1 - life)} />
              ))}
              <path d="M5.2 13h5.6V16H5.2Z" fill="#265c8c" />
            </svg>
            <div className="data">
              <Facts facts={facts} />
              {slider}
              <Checkbox checked={rebirth} onChange={setRebirth}>{t.rebirth}</Checkbox>
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
