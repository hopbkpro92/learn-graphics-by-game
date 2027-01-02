// The little 3D math the Simulations need, with the conventions of Vulkan: depth from 0 to 1, and y down on the image.
export type Vec3 = [number, number, number];
export type Vec4 = [number, number, number, number];
/** Rows first, so it reads like in a book. */
export type Mat4 = Vec4[];

export const multiply = (a: Mat4, b: Mat4): Mat4 =>
  a.map((row) => [0, 1, 2, 3].map((column) => row.reduce((sum, value, i) => sum + value * b[i][column], 0)) as Vec4);

export const apply = (m: Mat4, v: Vec4): Vec4 => m.map((row) => row.reduce((sum, value, i) => sum + value * v[i], 0)) as Vec4;

/** Around the y axis, like glm::rotate. */
export function rotateY(degrees: number): Mat4 {
  const angle = (degrees * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [[c, 0, s, 0], [0, 1, 0, 0], [-s, 0, c, 0], [0, 0, 0, 1]];
}

const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normalize = (v: Vec3): Vec3 => v.map((part) => part / Math.hypot(...v)) as Vec3;

/** Like glm::lookAt, with y up. The camera looks along -z. */
export function lookAt(from: Vec3, to: Vec3): Mat4 {
  const forward = normalize(subtract(to, from));
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  return [
    [...right, -dot(right, from)],
    [...up, -dot(up, from)],
    [-forward[0], -forward[1], -forward[2], dot(forward, from)],
    [0, 0, 0, 1],
  ];
}

/** Like glm::perspective for a square image, with depth from 0 to 1. `flipY` is what Vulkan needs. */
export function perspective(degrees: number, near: number, far: number, flipY = true): Mat4 {
  const scale = 1 / Math.tan((degrees * Math.PI) / 360);
  return [
    [scale, 0, 0, 0],
    [0, flipY ? -scale : scale, 0, 0],
    [0, 0, far / (near - far), (far * near) / (near - far)],
    [0, 0, -1, 0],
  ];
}

/** What the GPU does after the vertex shader. */
export const divide = ([x, y, z, w]: Vec4): Vec3 => [x / w, y / w, z / w];
