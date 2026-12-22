/* While the 3D room is being built, wide screens show a still picture of it with
   the covers laid where the sleeves are. The stills are made from the 3D room by
   tools/make-stills.mjs; run it again after changing how the room looks. */
const WIDEST = 2.4;               // the shape of the stills, which are cropped at the sides
export const stillFits = (w, h) => w >= 700 && w / h <= (w < 1100 ? 1.6 : WIDEST);

/* Where each sleeve falls on screen. The same camera and shelves as scene/room.js
   and scene/index.js, worked out without loading them; a test keeps them equal. */
export function sleeveSpots(w, h) {
  const eye = [2.65, w < 1100 ? 11.25 : 7.8], look = [2.4, -2];
  const length = Math.hypot(look[0] - eye[0], look[1] - eye[1]);
  const [fy, fz] = [(look[0] - eye[0]) / length, (look[1] - eye[1]) / length];
  const zoom = h / 2 / Math.tan(48 * Math.PI / 360);
  const spot = (x, y, z) => {
    const dy = y - eye[0], dz = z - eye[1], depth = dy * fy + dz * fz;
    return [w / 2 + x / depth * zoom, h / 2 - (dz * fy - dy * fz) / depth * zoom];
  };
  return Array.from({ length: 12 }, (_, i) => {
    const x = -3.7 + (i % 6) * 1.48, y = i < 6 ? 3.32 : 1.8;
    const corners = [-.59, .59].flatMap(a => [-.59, .59].map(b => spot(x + a, y + b, -2.32)));
    const xs = corners.map(c => c[0]), ys = corners.map(c => c[1]);
    const left = Math.min(...xs), top = Math.min(...ys);
    return { x: left, y: top, w: Math.max(...xs) - left, h: Math.max(...ys) - top };
  });
}
