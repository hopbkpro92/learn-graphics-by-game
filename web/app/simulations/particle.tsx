"use client";

// How small steps add up to a curve, and what the GPU draws when nobody waits for the compute shader.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Checkbox, Facts, Slider, Timeline } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Đường bay của một hạt",
    steps: [
      { name: "Từng bước", explanation: "Mỗi chấm là vị trí sau một bước, và mũi tên là vận tốc. Kéo để cho hạt bay tiếp. Trong mỗi bước, vận tốc giảm đi một lượng như nhau. Sau đó, vận tốc nhân với độ dài của bước được cộng vào vị trí." },
      { name: "Chờ rồi mới vẽ", explanation: "Hai dòng bên dưới là hai việc của GPU trong ba frame. Hãy tắt từng barrier và xem hai việc chồng lên nhau ở đâu." },
    ],
    step: "Số bước", speed: "Vận tốc ban đầu", height: "Độ cao", velocity: "Vận tốc lên trên", drawing: "Hạt và các vị trí trước đó",
    move: "Di chuyển", draw: "Vẽ", before: "Barrier trước khi vẽ", between: "Barrier giữa hai frame", result: "Kết quả", label: "Việc của GPU theo thời gian",
    results: ["đúng", "vẽ các hạt mới di chuyển một nửa", "hạt bị di chuyển trong lúc đang vẽ", "sai ở cả hai chỗ"],
  },
  en: {
    title: "The flight of one particle",
    steps: [
      { name: "Step by step", explanation: "Each dot is a position after one step, and the arrow is the velocity. Drag to let the particle fly on. In each step, the velocity gets smaller by the same amount. Then the velocity, times the length of the step, is added to the position." },
      { name: "Wait, then draw", explanation: "The two rows below are the two jobs of the GPU in three frames. Turn off each barrier, and see where the jobs overlap." },
    ],
    step: "Steps", speed: "Velocity at the start", height: "Height", velocity: "Velocity upwards", drawing: "The particle and where it was before",
    move: "Move", draw: "Draw", before: "Barrier before drawing", between: "Barrier between two frames", result: "Result", label: "The jobs of the GPU over time",
    results: ["correct", "draws particles that have only half moved", "particles move while they are drawn", "wrong in both places"],
  },
};

const STEP = 0.1, GRAVITY = -10;

export function ParticleSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [count, setCount] = useState(3);
  const [speed, setSpeed] = useState(6);
  const [before, setBefore] = useState(true);
  const [between, setBetween] = useState(true);
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        if (step === 1) {
          // Without a barrier, a job starts before the one it depends on has ended
          const moves: { from: number; to: number }[] = [], draws: { from: number; to: number }[] = [];
          let time = 0;
          for (let frame = 0; frame < 3; frame++) {
            const move = { from: time, to: time + 4 };
            const from = before ? move.to : move.to - 2;
            const draw = { from, to: from + 4 };
            moves.push(move);
            draws.push(draw);
            time = between ? draw.to : Math.max(move.to, draw.to - 2);
          }
          const result = t.results[(before ? 0 : 1) + (between ? 0 : 2)];
          const overlaps = (a: { from: number; to: number }, others: { from: number; to: number }[]) => others.some((b) => a.from < b.to && b.from < a.to);
          const lane = (name: string, bars: typeof moves, others: typeof moves) => ({ name, bars: bars.map((bar, frame) => ({ ...bar, text: String(frame), failed: overlaps(bar, others) })) });
          return (
            <>
              <Timeline now={24} end={24} label={`${t.label}. ${t.result}: ${result}`} lanes={[lane(t.move, moves, draws), lane(t.draw, draws, moves)]} />
              <div className="data">
                <Facts facts={[[t.result, result]]} />
                <Checkbox checked={before} onChange={setBefore}>{t.before}</Checkbox>
                <Checkbox checked={between} onChange={setBetween}>{t.between}</Checkbox>
              </div>
            </>
          );
        }
        const places = [{ x: 0, y: 0, up: speed }];
        for (let i = 0; i < count; i++) {
          const { x, y, up } = places[i], next = up + GRAVITY * STEP;
          places.push({ x: x + 1 * STEP, y: y + next * STEP, up: next });
        }
        const { x, y, up } = places[count], px = (x: number) => 1.2 + x * 9, py = (y: number) => 14.6 - y * 4.2;
        const facts: [string, string][] = [[t.height, `${number.format(y)} m`], [t.velocity, `${number.format(up)} m/s`]];
        return (
          <>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.drawing}. ${facts.map((fact) => fact.join(": ")).join(", ")}`}>
              <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
              <path d={`M0 ${py(0) + 0.5}H${SIZE}`} stroke="#39415c" strokeWidth="0.15" />
              {places.slice(0, -1).map((place, i) => <circle key={i} cx={px(place.x)} cy={py(place.y)} r="0.22" fill="#ffb454" opacity="0.6" />)}
              <path d={`M${px(x)} ${py(y)}l0.9 ${-up * 0.42}`} stroke="#c9d4f5" strokeWidth="0.16" />
              <circle cx={px(x) + 0.9} cy={py(y) - up * 0.42} r="0.2" fill="#c9d4f5" />
              <circle cx={px(x)} cy={py(y)} r="0.45" fill="#ffd75e" />
            </svg>
            <div className="data">
              <Facts facts={facts} />
              <Slider label={t.step} value={count} min={0} max={11} step={1} onChange={setCount} />
              <Slider label={t.speed} value={speed} min={6} max={8} step={1} unit=" m/s" onChange={setSpeed} />
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
