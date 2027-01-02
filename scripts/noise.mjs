// Shared by the scripts that draw textures. The same numbers on every machine, between 0 and 1.
export const random = (x, y) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
};
export const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
export function noise(x, y) {
  const [i, j] = [Math.floor(x), Math.floor(y)], [u, v] = [smooth(x - i), smooth(y - j)];
  return mix(mix(random(i, j), random(i + 1, j), u), mix(random(i, j + 1), random(i + 1, j + 1), u), v);
}
