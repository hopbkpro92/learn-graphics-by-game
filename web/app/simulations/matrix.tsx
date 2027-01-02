"use client";

// A small house on its way from its own coordinates to the image, with one corner followed in numbers.
import type { Locale } from "@lgbg/content";
import { useState } from "react";
import { CORNERS, House, toPixel } from "./house";
import { apply, divide, lookAt, multiply, perspective, rotateY } from "./math3d";
import { Checkbox, Slider } from "./parts";
import { CLEAR_COLOR, SIZE } from "./pipeline";
import { SteppedSimulation } from "./stepped-simulation";

const TEXT = {
  vi: {
    title: "Một đỉnh đi qua ba ma trận",
    steps: [
      { name: "Model", explanation: "Ma trận model xoay ngôi nhà và đặt nó vào thế giới. Kéo góc xoay: tọa độ của đỉnh A đổi theo, còn khoảng cách đến camera chỉ đổi chút ít." },
      { name: "View", explanation: "Ma trận view đổi sang tọa độ nhìn từ camera. Camera ở gốc và nhìn về phía z âm, nên z của A là khoảng cách với dấu trừ." },
      { name: "Projection", explanation: "Ma trận projection chuẩn bị phối cảnh. Nó đặt khoảng cách đến camera vào w, và thu phóng x, y theo góc nhìn." },
      { name: "Chia cho w", explanation: "GPU tự chia x, y, z cho w. Kéo camera ra xa: w lớn lên, nên ngôi nhà nhỏ lại. Sau bước này, x và y trên ảnh nằm trong khoảng -1 đến 1." },
      { name: "Trên ảnh", explanation: "GPU đổi khoảng -1 đến 1 thành pixel. y = -1 là cạnh trên. Bỏ chọn đảo trục y để xem lỗi hay gặp nhất khi dùng GLM với Vulkan." },
    ],
    corner: "Đỉnh A", start: "Trong model", stages: ["Sau model", "Sau view", "Sau projection", "Sau khi chia", "Pixel"],
    angle: "Góc xoay", distance: "Khoảng cách camera", fov: "Góc nhìn", flip: "Đảo trục y", picture: "Ngôi nhà trên ảnh",
  },
  en: {
    title: "One vertex going through three matrices",
    steps: [
      { name: "Model", explanation: "The model matrix turns the house and places it in the world. Drag the angle: the coordinates of vertex A change, while its distance to the camera changes only a little." },
      { name: "View", explanation: "The view matrix changes to coordinates as seen from the camera. The camera is at the origin and looks towards negative z, so the z of A is the distance with a minus sign." },
      { name: "Projection", explanation: "The projection matrix prepares the perspective. It puts the distance to the camera into w, and scales x and y by the field of view." },
      { name: "Divide by w", explanation: "The GPU itself divides x, y and z by w. Move the camera away: w grows, so the house gets smaller. After this step, x and y on the image are between -1 and 1." },
      { name: "On the image", explanation: "The GPU turns the range -1 to 1 into pixels. y = -1 is the top edge. Turn off the y flip to see the most common mistake with GLM and Vulkan." },
    ],
    corner: "Vertex A", start: "In the model", stages: ["After model", "After view", "After projection", "After dividing", "Pixel"],
    angle: "Angle", distance: "Distance of the camera", fov: "Field of view", flip: "Flip the y axis", picture: "The house on the image",
  },
};

// The vertex whose numbers are shown, a corner of the ceiling.
const A = 5;

const show = (numbers: number[]) => numbers.map((value) => value.toFixed(2).replace("-0.00", "0.00")).join(", ");

export function MatrixSimulation({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [angle, setAngle] = useState(30);
  const [distance, setDistance] = useState(5);
  const [fov, setFov] = useState(60);
  const [flip, setFlip] = useState(true);
  const model = rotateY(angle);
  const view = lookAt([0, distance * 0.3, distance], [0, 0, 0]);
  const projection = perspective(fov, 0.1, 100, flip);
  const world = apply(model, [...CORNERS[A], 1]);
  const seen = apply(view, world);
  const clip = apply(projection, seen);
  const pixel = toPixel(clip);
  const values = [show(world.slice(0, 3)), show(seen.slice(0, 3)), `${show(clip.slice(0, 3))}, w = ${clip[3].toFixed(2)}`, show(divide(clip)), show(pixel)];
  return (
    <SteppedSimulation locale={locale} title={t.title} steps={t.steps}>
      {(step) => (
        <>
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${t.picture}. ${t.corner}: ${values[4]}`}>
            <rect width={SIZE} height={SIZE} fill={CLEAR_COLOR} />
            <House mvp={multiply(projection, multiply(view, model))} />
            <circle cx={pixel[0]} cy={pixel[1]} r="0.75" fill="#c2410c" />
            <text x={pixel[0]} y={pixel[1]}>A</text>
          </svg>
          <div className="data">
            <table>
              <thead><tr><th>{t.corner}</th><th>x, y, z</th></tr></thead>
              <tbody>
                <tr><th scope="row">{t.start}</th><td>{show(CORNERS[A])}</td></tr>
                {values.slice(0, step + 1).map((value, index) => <tr key={index}><th scope="row">{t.stages[index]}</th><td>{value}</td></tr>)}
              </tbody>
            </table>
            <Slider label={t.angle} value={angle} min={0} max={360} step={5} unit="°" onChange={setAngle} />
            <Slider label={t.distance} value={distance} min={3.5} max={14} step={0.5} onChange={setDistance} />
            <Slider label={t.fov} value={fov} min={30} max={100} step={5} unit="°" onChange={setFov} />
            <Checkbox checked={flip} onChange={setFlip}>{t.flip}</Checkbox>
          </div>
        </>
      )}
    </SteppedSimulation>
  );
}
