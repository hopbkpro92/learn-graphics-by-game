"use client";

// A barrel made of triangles: how many vertices it needs, and what its indices can count to.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { toPixel } from "./house";
import { apply, lookAt, multiply, perspective, type Vec3 } from "./math3d";
import { Facts, Slider } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Một thùng phuy từ các tam giác",
    steps: [
      { name: "Chỉ có tam giác", explanation: "Không có index, mỗi tam giác mang ba đỉnh riêng. Kéo số cạnh: thùng tròn hơn, nhưng dữ liệu cũng lớn lên." },
      { name: "Dùng chung đỉnh", explanation: "Với index buffer, các tam giác cạnh nhau dùng chung đỉnh. Nhưng mỗi đỉnh chỉ có một normal, nên nắp và thân bị làm tròn vào nhau." },
      { name: "Cạnh sắc", explanation: "Ở mép, mỗi vị trí có hai đỉnh: một với normal của nắp, một với normal của thân. File model thường như vậy." },
      { name: "16 hay 32 bit", explanation: "Một index 16 bit đếm đến 65.535. Kéo số thứ tự của đỉnh vượt qua mức đó để xem GPU đọc ra số nào." },
    ],
    sides: "Số cạnh", triangles: "Tam giác", vertices: "Đỉnh trong buffer", bytes: "Dung lượng", normals: "Normal ở mép", rounded: "một, chéo ra ngoài", sharp: "hai", drawing: "Thùng phuy", index: "Số thứ tự của đỉnh", reads: "đọc được",
  },
  en: {
    title: "A barrel made of triangles",
    steps: [
      { name: "Just triangles", explanation: "Without indices, each triangle brings its own three vertices. Drag the number of sides: the barrel gets rounder, but the data grows too." },
      { name: "Share vertices", explanation: "With an index buffer, neighboring triangles share vertices. But each vertex has only one normal, so the lid and the side look rounded into each other." },
      { name: "Sharp edges", explanation: "At the edge, each position has two vertices: one with the normal of the lid, one with that of the side. Model files usually look like this." },
      { name: "16 or 32 bits", explanation: "A 16-bit index counts to 65,535. Drag the number of the vertex beyond that to see which number the GPU reads." },
    ],
    sides: "Sides", triangles: "Triangles", vertices: "Vertices in the buffer", bytes: "Size", normals: "Normals at the edge", rounded: "one, pointing diagonally", sharp: "two", drawing: "The barrel", index: "Number of the vertex", reads: "reads",
  },
};

const CAMERA = multiply(perspective(45, 0.1, 100), lookAt([0, 2.2, 4.2], [0, 0, 0]));
const pixel = (at: Vec3) => toPixel(apply(CAMERA, [...at, 1]));
const line = (from: Vec3, to: Vec3) => `M${pixel(from).join(" ")}L${pixel(to).join(" ")}`;
const VERTEX_BYTES = 32; // Position, normal and texture coordinate

export function ModelMeshSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [sides, setSides] = useState(12);
  const [index, setIndex] = useState(70000);
  const ring = (y: number, radius = 0.9) => Array.from({ length: sides }, (_, i): Vec3 => [radius * Math.cos((i / sides) * 2 * Math.PI), y, radius * Math.sin((i / sides) * 2 * Math.PI)]);
  const bottom = ring(-1.1), top = ring(1.1), next = (i: number) => (i + 1) % sides;
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => {
        const triangles = sides * 4; // Two for each side, and one in each lid
        const vertices = step === 0 ? triangles * 3 : step === 1 ? sides * 2 + 2 : sides * 4 + 2; // The lids have one in the middle
        const bytes = vertices * VERTEX_BYTES + (step === 0 ? 0 : triangles * 3 * 2);
        const facts: [string, string][] = step === 3
          ? [[`uint32_t ${t.reads}`, String(index)], [`uint16_t ${t.reads}`, String(index % 65536)]]
          : [[t.triangles, String(triangles)], [t.vertices, String(vertices)], [t.bytes, `${(bytes / 1024).toFixed(1)} KB`], ...(step ? [[t.normals, step === 1 ? t.rounded : t.sharp] as [string, string]] : [])];
        const normals = top.flatMap((at, i) => {
          if (step === 0 || step === 3 || i % Math.ceil(sides / 12)) return [];
          const out: Vec3 = [at[0] / 0.9, 0, at[2] / 0.9];
          const end = (up: number, side: number): Vec3 => [at[0] + out[0] * side * 0.45, at[1] + up * 0.45, at[2] + out[2] * side * 0.45];
          return step === 1 ? [line(at, end(0.7, 0.7))] : [line(at, end(1, 0)), line(at, end(0, 1))];
        });
        return (
          <>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.drawing}: ${facts.map((fact) => fact.join(" ")).join(", ")}`}>
              <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
              <path className="wire" style={{ strokeWidth: 0.07 }} d={top.map((at, i) => line(at, top[next(i)]) + line(bottom[i], bottom[next(i)]) + line(bottom[i], at) + line(bottom[i], top[next(i)]) + line([0, 1.1, 0], at)).join("")} />
              <path d={normals.join("")} fill="none" stroke="#ffb454" strokeWidth="0.14" />
            </svg>
            <div className="data">
              <Facts facts={facts} />
              {step < 3 && <Slider label={t.sides} value={sides} min={6} max={48} step={2} onChange={setSides} />}
              {step === 3 && <Slider label={t.index} value={index} min={0} max={100000} step={5000} onChange={setIndex} />}
            </div>
          </>
        );
      }}
    </SteppedSimulation>
  );
}
