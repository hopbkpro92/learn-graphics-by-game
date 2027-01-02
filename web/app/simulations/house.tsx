// The small house several Simulations look at, drawn as lines.
import { apply, divide, type Mat4, type Vec4 } from "./math3d";
import { SIZE } from "./pipeline";

// Four corners of the floor, four of the ceiling, and the two ends of the roof.
export const CORNERS: [number, number, number][] = [
  [-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1], [-1, 0.4, 1], [1, 0.4, 1], [1, 0.4, -1], [-1, 0.4, -1], [0, 1.3, 1], [0, 1.3, -1],
];
export const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7], [4, 8], [5, 8], [6, 9], [7, 9], [8, 9]];

/** Where a position after the projection ends up on the image. */
export function toPixel(clip: Vec4) {
  const [x, y] = divide(clip);
  return [((x + 1) / 2) * SIZE, ((y + 1) / 2) * SIZE];
}

export function House({ mvp }: { mvp: Mat4 }) {
  const pixels = CORNERS.map((corner) => toPixel(apply(mvp, [...corner, 1])));
  return EDGES.map(([from, to]) => <path key={`${from},${to}`} className="wire" d={`M${pixels[from].join(" ")}L${pixels[to].join(" ")}`} />);
}
