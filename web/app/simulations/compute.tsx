"use client";

// Which pixels a dispatch reaches, and which numbers a thread knows about itself.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { Choice, Facts, Slider } from "./parts";
import { SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Từ workgroup đến pixel",
    steps: [
      { name: "Dispatch", explanation: "Ảnh này có 16 x 16 pixel. Mỗi ô lớn là một workgroup. Hãy đổi kích thước workgroup, rồi tìm số workgroup vừa đủ để phủ kín ảnh. Phần xanh chưa được tính." },
      { name: "Một thread", explanation: "Kéo để chọn một thread. Số của nó trên toàn ảnh bằng số của workgroup nhân với kích thước workgroup, cộng số của nó bên trong workgroup." },
    ],
    size: "Một workgroup", across: "Workgroup theo chiều ngang", down: "Workgroup theo chiều dọc", threads: "Số thread", covered: "Phần ảnh đã tính", wasted: "Thread chạy thừa",
    x: "Cột", y: "Hàng", group: "Workgroup số", inside: "Số trong workgroup", pixel: "Pixel", drawing: "Ảnh và các workgroup", one: "Một thread trong ảnh",
  },
  en: {
    title: "From workgroups to pixels",
    steps: [
      { name: "Dispatch", explanation: "This picture has 16 x 16 pixels. Each large square is a workgroup. Change the size of a workgroup, and find out how many cover the whole picture. What is blue has not been calculated." },
      { name: "One thread", explanation: "Drag to pick a thread. Its number in the whole picture is the number of its workgroup times the size of a workgroup, plus its number inside the workgroup." },
    ],
    size: "One workgroup", across: "Workgroups across", down: "Workgroups down", threads: "Threads", covered: "Calculated so far", wasted: "Wasted threads",
    x: "Column", y: "Row", group: "Workgroup", inside: "Number inside it", pixel: "Pixel", drawing: "The picture and the workgroups", one: "One thread in the picture",
  },
};

const SIDES = [2, 4, 8];

export function ComputeSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [size, setSize] = useState(1);
  const [groups, setGroups] = useState([1, 1]);
  const [thread, setThread] = useState([6, 9]);
  const side = SIDES[size];
  const glowAt = (x: number, y: number) => {
    const glow = Math.max(0, 1 - Math.hypot((x + 0.5) / 8 - 1, (y + 0.5) / 8 - 1)) ** 2;
    return `rgb(${Math.round(255 * glow)} ${Math.round(140 * glow)} ${Math.round(51 * glow)})`;
  };
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const [across, down] = step === 0 ? groups : [SIZE / side, SIZE / side];
        const [width, height] = [Math.min(across * side, SIZE), Math.min(down * side, SIZE)];
        const threads = across * down * side * side;
        const [x, y] = thread;
        const inGroup = (divide: (value: number) => number) => `(${divide(x)}, ${divide(y)})`;
        const facts: [string, string][] = step === 0
          ? [[t.threads, String(threads)], [t.covered, `${Math.round((width * height) / SIZE / SIZE * 100)}%`], [t.wasted, String(threads - width * height)]]
          : [[t.group, inGroup((value) => Math.floor(value / side))], [t.inside, inGroup((value) => value % side)], [t.pixel, `(${x}, ${y})`]];
        return (
          <>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${step === 0 ? t.drawing : t.one}. ${facts.map((fact) => fact.join(": ")).join(", ")}`}>
              <rect width={SIZE} height={SIZE} fill="#1a3380" />
              {Array.from({ length: height }, (_, row) => Array.from({ length: width }, (_, column) => (
                <rect key={`${column} ${row}`} x={column} y={row} width="1" height="1" shapeRendering="crispEdges" fill={glowAt(column, row)} />
              )))}
              {Array.from({ length: Math.ceil(height / side) }, (_, row) => Array.from({ length: Math.ceil(width / side) }, (_, column) => (
                <rect key={`${column} ${row}`} x={column * side} y={row * side} width={side} height={side} fill="none" stroke="#c9d4f5" strokeWidth="0.06" />
              )))}
              {step === 1 && <>
                <rect x={x - (x % side)} y={y - (y % side)} width={side} height={side} fill="#ffb454" fillOpacity="0.25" stroke="#ffb454" strokeWidth="0.2" />
                <rect x={x} y={y} width="1" height="1" fill="#fff" />
              </>}
            </svg>
            <div className="data">
              <Facts facts={facts} />
              <Choice label={t.size} value={size} options={SIDES.map((value) => `${value} x ${value}`)} onChange={setSize} />
              {step === 0 ? <>
                <Slider label={t.across} value={groups[0]} min={1} max={10} step={1} onChange={(value) => setGroups([value, groups[1]])} />
                <Slider label={t.down} value={groups[1]} min={1} max={10} step={1} onChange={(value) => setGroups([groups[0], value])} />
              </> : <>
                <Slider label={t.x} value={x} min={0} max={SIZE - 1} step={1} onChange={(value) => setThread([value, y])} />
                <Slider label={t.y} value={y} min={0} max={SIZE - 1} step={1} onChange={(value) => setThread([x, value])} />
              </>}
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
