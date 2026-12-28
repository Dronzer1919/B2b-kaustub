/**
 * The warehouse diorama. Everything is a function of the time `t`, so any stage
 * can be shown at any moment. x runs towards the docks, z towards the viewer.
 */
import { IDENTITY, Mat, Painter, Vec, frame } from './gl';

export const STAGE_SECONDS = 7;
export const STAGE_COUNT = 5;

const ORANGE: Vec = [0.96, 0.36, 0.04];
const YELLOW: Vec = [0.95, 0.66, 0.04];
const WALL: Vec = [0.42, 0.42, 0.43];
const ROOF: Vec = [0.5, 0.5, 0.51];
const TRIM: Vec = [0.66, 0.66, 0.67];
const DARK: Vec = [0.16, 0.16, 0.18];
const WHITE: Vec = [0.87, 0.87, 0.89];
const WOOD: Vec = [0.79, 0.56, 0.3];
const WOOD_DARK: Vec = [0.6, 0.4, 0.2];
const SKIN: Vec = [0.91, 0.68, 0.52];
const BLUE: Vec = [0.32, 0.27, 0.66];
const GLASS: Vec = [0.3, 0.45, 0.58];

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => clamp(n) * clamp(n) * (3 - 2 * clamp(n));
const mix = (a: number, b: number, n: number) => a + (b - a) * n;

type Point = [number, number];

/** A smooth curve through control points (two ends and one or two handles). */
function curve(...points: Point[]): Point[] {
  return Array.from({ length: 25 }, (_, i): Point => {
    let left = points;
    const n = i / 24;
    while (left.length > 1)
      left = left
        .slice(1)
        .map(([x, z], k): Point => [mix(left[k]![0], x, n), mix(left[k]![1], z, n)]);
    return left[0]!;
  });
}

/* The truck's three moves, as finely sampled lines. */
/** Dock to the buyer's shop. */
const OUT: Point[] = [[10, 3.5], ...curve([13, 3.5], [19, 3.5], [19, 9.5]), [19, 39]];
/** The U-turn past the shop, then the drive home past the dock entrance. */
const UTURN: Point[] = [
  ...curve([19, 39], [19, 45], [23, 46], [23, 42]),
  ...curve([23, 42], [23, 37], [19, 37], [19, 32]).slice(1),
];
const HOME: Point[] = [
  [19, 32],
  [19, -3],
];
/** Backing from the road into the dock. */
const BACK_IN: Point[] = curve([19, -3], [19, 3.5], [14, 3.5]).concat([[10, 3.5]]);

interface Pose {
  x: number;
  z: number;
  yaw: number;
}

/** A place on `line`, with the cab facing the way of travel, or against it in reverse. */
function along(line: Point[], share: number, reverse = false): Pose {
  const lengths = line.slice(1).map(([x, z], i) => Math.hypot(x - line[i]![0], z - line[i]![1]));
  let left = clamp(share) * lengths.reduce((a, b) => a + b, 0);
  let i = 0;
  while (i < lengths.length - 1 && left > lengths[i]!) left -= lengths[i++]!;
  const [ax, az] = line[i]!;
  const [bx, bz] = line[i + 1]!;
  const n = clamp(left / lengths[i]!);
  const yaw = Math.atan2(az - bz, bx - ax) + (reverse ? Math.PI : 0);
  return { x: mix(ax, bx, n), z: mix(az, bz, n), yaw };
}

/** Where the order's truck is. It drives forward everywhere except into the dock. */
function truckAt(stage: number, progress: number): Pose {
  if (stage === 0) {
    return progress < 0.62
      ? along(HOME, ease(progress / 0.62))
      : along(BACK_IN, ease((progress - 0.66) / 0.3), true);
  }
  if (stage === 3) return along(OUT, ease((progress - 0.08) / 0.88));
  if (stage === 4) return along(UTURN, ease((progress - 0.76) / 0.24));
  return along(OUT, 0);
}

export function stageAt(t: number): { stage: number; progress: number } {
  const s = t / STAGE_SECONDS;
  return { stage: Math.floor(s) % STAGE_COUNT, progress: s - Math.floor(s) };
}

/** Where the camera looks and where the label floats for each stage. */
export function focusAt(t: number): { target: Vec; zoom: number; label: Vec } {
  const { stage, progress } = stageAt(t);
  const truck = truckAt(stage, progress);
  switch (stage) {
    case 0:
      return { target: [truck.x - 3, 1, truck.z + 2], zoom: 15, label: [truck.x, 4, truck.z] };
    case 1:
      return { target: [8, 1, 7], zoom: 12, label: [9, 2.6, 9.5] };
    case 2:
      return { target: [7, 1, 5], zoom: 11.5, label: [9, 4, 5.5] };
    case 3:
      return { target: [truck.x - 1, 1, truck.z], zoom: 14, label: [truck.x, 4, truck.z] };
    default:
      return { target: [15, 1, 38], zoom: 12, label: [13, 5.6, 39] };
  }
}

/* ---------- models ---------- */

function pallet(p: Painter, m: Mat, load = true): void {
  for (const z of [-0.45, 0, 0.45]) p.box(m, 0, 0.07, z, 1.3, 0.14, 0.18, WOOD_DARK);
  p.box(m, 0, 0.19, 0, 1.35, 0.1, 1.15, WOOD);
  if (!load) return;
  p.box(m, -0.3, 0.55, 0, 0.6, 0.6, 0.95, WOOD);
  p.box(m, 0.34, 0.5, 0, 0.58, 0.5, 0.95, WOOD);
  p.box(m, -0.3, 0.87, 0, 0.14, 0.04, 0.96, WOOD_DARK);
  p.box(m, 0.34, 0.77, 0, 0.14, 0.04, 0.96, WOOD_DARK);
}

function wheel(p: Painter, m: Mat, x: number, z: number, radius: number): void {
  p.drum(m, x, radius, z, radius, 0.34, DARK, true);
  p.drum(m, x, radius, z, radius * 0.45, 0.38, TRIM, true);
}

function cab(p: Painter, m: Mat, x: number): void {
  p.box(m, x, 1.55, 0, 1.8, 1.9, 2.1, YELLOW);
  p.box(m, x + 0.92, 1.95, 0, 0.08, 0.75, 1.8, GLASS);
  for (const z of [-1.06, 1.06]) p.box(m, x + 0.3, 1.95, z, 0.8, 0.7, 0.04, GLASS);
  p.box(m, x + 0.95, 0.8, 0, 0.16, 0.35, 2.15, DARK);
  for (const z of [-0.7, 0.7]) p.box(m, x + 1.04, 0.85, z, 0.04, 0.18, 0.35, WHITE);
}

/** The truck that carries the order. Its open bed shows the cargo. */
function hauler(p: Painter, m: Mat, cargo: number): void {
  p.box(m, -0.2, 0.75, 0, 7.6, 0.25, 1.5, DARK);
  p.box(m, -1.2, 1.0, 0, 5.8, 0.22, 2.3, WHITE);
  p.box(m, 1.65, 1.6, 0, 0.14, 1.1, 2.3, WHITE);
  for (const z of [-1.12, 1.12]) p.box(m, -1.2, 1.16, z, 5.8, 0.14, 0.08, ORANGE);
  cab(p, m, 2.8);
  for (const x of [-3.4, -2.25, 2.9]) for (const z of [-0.95, 0.95]) wheel(p, m, x, z, 0.52);
  for (let k = 0; k < cargo; k++) pallet(p, frame(m, -3 + k * 1.8, 1.11, 0));
}

/** The smaller closed truck, parked or passing. */
function van(p: Painter, m: Mat, body: Vec): void {
  p.box(m, 0, 0.7, 0, 4.4, 0.25, 1.4, DARK);
  p.box(m, -0.7, 1.85, 0, 3, 2, 2.1, body);
  p.box(m, -0.7, 2.9, 0, 3.05, 0.1, 2.15, TRIM);
  cab(p, m, 1.75);
  for (const x of [-1.5, 1.8]) for (const z of [-0.95, 0.95]) wheel(p, m, x, z, 0.48);
}

function forklift(p: Painter, m: Mat, carrying: boolean): void {
  p.box(m, -0.2, 0.65, 0, 1.6, 0.6, 1.2, YELLOW);
  p.box(m, -0.95, 0.85, 0, 0.35, 0.8, 1.2, DARK);
  p.box(m, -0.35, 1.15, 0, 0.45, 0.4, 0.5, DARK);
  p.box(m, -0.35, 1.6, 0, 0.3, 0.5, 0.45, ORANGE);
  p.drum(m, -0.35, 2.03, 0, 0.17, 0.3, SKIN);
  for (const x of [-0.8, 0.35])
    for (const z of [-0.55, 0.55]) p.box(m, x, 1.6, z, 0.08, 1.4, 0.08, DARK);
  p.box(m, -0.22, 2.33, 0, 1.3, 0.1, 1.25, YELLOW);
  const lift = carrying ? 0.55 : 0.12;
  for (const z of [-0.38, 0.38]) {
    p.box(m, 0.68, 1.25, z, 0.1, 2.1, 0.1, DARK);
    p.box(m, 1.25, lift, z, 1.1, 0.08, 0.16, DARK);
  }
  for (const x of [-0.65, 0.35]) for (const z of [-0.68, 0.68]) wheel(p, m, x, z, 0.33);
  if (carrying) pallet(p, frame(m, 1.45, lift + 0.04, 0));
}

/** `stride` swings the legs; `jack` puts a loaded pallet jack in front. */
function worker(p: Painter, m: Mat, stride: number, jack = false): void {
  const swing = Math.sin(stride) * 0.22;
  p.box(m, swing, 0.32, -0.12, 0.18, 0.64, 0.17, ORANGE);
  p.box(m, -swing, 0.32, 0.12, 0.18, 0.64, 0.17, ORANGE);
  p.box(m, 0, 0.95, 0, 0.3, 0.62, 0.46, ORANGE);
  p.box(m, 0, 1.12, 0, 0.32, 0.12, 0.48, WHITE);
  for (const z of [-0.3, 0.3])
    p.box(m, jack ? 0.18 : -Math.sign(z) * swing, 0.95, z, jack ? 0.4 : 0.12, 0.14, 0.12, BLUE);
  p.drum(m, 0, 1.42, 0, 0.17, 0.28, SKIN);
  p.drum(m, 0, 1.6, 0, 0.21, 0.13, YELLOW);
  if (!jack) return;
  p.box(m, 0.55, 0.55, 0, 0.08, 0.9, 0.08, DARK);
  p.box(m, 0.65, 0.3, 0, 0.3, 0.4, 0.5, ORANGE);
  for (const z of [-0.35, 0.35]) p.box(m, 1.45, 0.1, z, 1.4, 0.1, 0.2, DARK);
  pallet(p, frame(m, 1.55, 0.12, 0));
}

/** A worker going back and forth between two points. */
function patrol(
  p: Painter,
  t: number,
  from: [number, number],
  to: [number, number],
  seconds: number,
  jack = false,
): void {
  const cycle = (t / seconds) % 2;
  const out = cycle < 1;
  const n = ease(out ? cycle : 2 - cycle);
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const yaw = Math.atan2(out ? -dz : dz, out ? dx : -dx);
  const m = frame(IDENTITY, mix(from[0], to[0], n), 0, mix(from[1], to[1], n), yaw);
  worker(p, m, t * 7, jack);
}

function warehouse(p: Painter, t: number, doorsOpen: number): void {
  const w = IDENTITY;
  p.box(w, -1, 2.5, 0, 12, 5, 12, WALL);
  p.box(w, -1, 5.05, 0, 12, 0.1, 12, ROOF);
  for (const z of [-5.9, 5.9]) p.box(w, -1, 5.2, z, 12.2, 0.4, 0.2, TRIM);
  for (const x of [-6.9, 4.9]) p.box(w, x, 5.2, 0, 0.2, 0.4, 12, TRIM);
  // Panel seams.
  for (let x = -5; x <= 3; x += 2) p.box(w, x, 2.5, 6.01, 0.04, 5, 0.02, DARK);
  p.box(w, -1, 2.6, 6.01, 12, 0.04, 0.02, DARK);
  // Three loading docks.
  for (const [i, z] of [-3.7, 0, 3.7].entries()) {
    const open = i === 2 ? doorsOpen : 0;
    p.box(w, 5.02, 1.6, z, 0.04, 3.2, 2.5, DARK);
    p.box(w, 5.08, 1.6 + open * 1.45, z, 0.06, 3.2 - open * 2.9, 2.5, WHITE);
    for (const side of [-1.45, 1.45]) p.box(w, 5.2, 1.75, z + side, 0.4, 3.5, 0.35, ORANGE);
    p.box(w, 5.2, 3.55, z, 0.4, 0.45, 3.25, ORANGE);
    p.box(w, 5.42, 3.6, z, 0.05, 0.18, 0.7, YELLOW);
  }
  // Staff door.
  p.box(w, 1.5, 1.1, 6.04, 1.3, 2.2, 0.08, YELLOW);
  p.box(w, 1.95, 1.1, 6.1, 0.12, 0.12, 0.06, DARK);
  // Roof vents and air handlers with turning fans.
  for (let x = -5.5; x <= -2.5; x += 1.5)
    for (let z = -1.5; z <= 3; z += 1.5)
      for (let k = 0; k < 4; k++) p.box(w, x, 5.13, z + k * 0.22, 1.1, 0.06, 0.1, TRIM);
  for (const z of [-3.4, 1.2]) {
    p.box(w, 2, 5.45, z, 2.2, 0.7, 3.4, TRIM);
    for (const offset of [-0.8, 0.8]) {
      const fan = frame(w, 2, 5.82, z + offset, t * 5);
      p.drum(w, 2, 5.81, z + offset, 0.72, 0.04, DARK);
      for (let k = 0; k < 3; k++)
        p.box(frame(fan, 0, 0, 0, (k * Math.PI) / 3), 0, 0.03, 0, 1.3, 0.04, 0.16, WHITE);
      p.drum(w, 2, 5.89, z + offset, 0.16, 0.1, TRIM);
    }
  }
}

function containers(p: Painter): void {
  const stack: [number, number, number, Vec][] = [
    [4, 0, -9, YELLOW],
    [4, 1, -9, ORANGE],
    [4, 0, -11.4, DARK],
    [4, 1, -11.4, YELLOW],
    [10.4, 0, -11.4, ORANGE],
  ];
  for (const [x, level, z, color] of stack) {
    const m = frame(IDENTITY, x, level * 2.25, z);
    p.box(m, 0, 1.1, 0, 6, 2.2, 2.2, color);
    for (let r = -2.6; r <= 2.6; r += 0.52) {
      p.box(m, r, 1.1, 1.12, 0.14, 1.9, 0.06, color);
      p.box(m, r, 2.22, 0, 0.14, 0.05, 2, color);
    }
  }
}

/** The buyer's shop, where the order ends up. */
function shop(p: Painter): void {
  const m = frame(IDENTITY, 12, 0, 39);
  p.box(m, 0, 2, 0, 4.4, 4, 6, WHITE);
  p.box(m, 0, 4.15, 0, 4.7, 0.3, 6.3, ORANGE);
  p.box(m, 2.22, 1.1, -1.6, 0.06, 2.2, 1.4, DARK);
  p.box(m, 2.22, 1.5, 1.1, 0.06, 1.6, 2.8, GLASS);
  for (let k = 0; k < 8; k++)
    p.box(m, 2.65, 2.75, -2.45 + k * 0.7, 0.9, 0.14, 0.7, k % 2 ? WHITE : ORANGE);
}

export function paintGround(p: Painter, ground: Vec, road: Vec): void {
  const w = IDENTITY;
  p.box(w, 4, -0.4, 4, 180, 0.8, 180, ground);
  p.box(w, 19, 0.005, 4, 4.4, 0.01, 180, road);
  p.box(w, 11.5, 0.008, 3.5, 11, 0.01, 3.4, road);
  p.box(w, 4, 0.006, -15, 180, 0.01, 2.8, road);
  // Turning circle beyond the shop.
  p.drum(w, 21, 0.007, 41.5, 5.5, 0.01, road);
  for (let z = -86; z < 94; z += 2.6) p.box(w, 19, 0.015, z, 0.16, 0.01, 1.2, TRIM);
  for (const z of [-5.4, -1.85, 1.85, 5.4]) p.box(w, 8.5, 0.018, z, 6, 0.01, 0.12, YELLOW);
}

export function paintScene(p: Painter, t: number): void {
  const { stage, progress } = stageAt(t);
  const trip = stage === 2 ? Math.min(2, Math.floor(progress * 3)) : 0;
  const q = stage === 2 ? clamp(progress * 3 - trip) : 0;

  warehouse(p, t, stage === 1 || stage === 2 ? 1 : 0);
  containers(p);
  shop(p);

  // The order's truck and its three pallets.
  const unloaded = stage === 4 ? Math.min(3, Math.floor(progress * 4)) : 0;
  const cargo =
    stage === 2 ? trip + (q >= 0.55 ? 1 : 0) : stage === 3 ? 3 : stage === 4 ? 3 - unloaded : 0;
  const truck = truckAt(stage, progress);
  hauler(p, frame(IDENTITY, truck.x, 0, truck.z, truck.yaw), cargo);

  // Pallets waiting in the staging bay.
  for (let k = 0; k < 3; k++) {
    const waiting =
      (stage === 1 && progress > 0.15 + k * 0.25) ||
      (stage === 2 && (k > trip || (k === trip && q < 0.08)));
    if (waiting) pallet(p, frame(IDENTITY, 7 + k * 1.8, 0, 9.6));
  }
  // Delivered pallets outside the shop.
  const delivered = stage === 4 ? unloaded : stage === 0 && progress < 0.7 ? 3 : 0;
  for (let k = 0; k < delivered; k++) pallet(p, frame(IDENTITY, 15.6, 0, 37 + k * 1.7));

  // The forklift shuttles between the staging bay and the truck's side.
  const x = 7 + trip * 1.8;
  const north = Math.PI / 2;
  if (stage === 2) {
    const carrying = q >= 0.08 && q < 0.55;
    const z =
      q < 0.55 ? mix(8.15, 6.1, ease((q - 0.08) / 0.47)) : mix(6.1, 8.15, ease((q - 0.55) / 0.45));
    const nextX = q < 0.55 || trip === 2 ? x : mix(x, x + 1.8, ease((q - 0.55) / 0.45));
    forklift(p, frame(IDENTITY, nextX, 0, z, north), carrying);
  } else {
    forklift(p, frame(IDENTITY, 4.2, 0, 9, 0.35), false);
  }

  // Parked trucks, one passing on the back road.
  van(p, frame(IDENTITY, 9, 0, -3.6), DARK);
  van(p, frame(IDENTITY, 9, 0, 0), TRIM);
  van(p, frame(IDENTITY, ((t * 6) % 120) - 60, 0, -15), WHITE);

  // People.
  patrol(p, t, [-6, 9], [1, 9], 6, true);
  patrol(p, t + 3, [6.3, -6.4], [13, -6.4], 7, true);
  patrol(p, t, [-1, 7.4], [3.5, 11], 5);
  patrol(p, t + 2, [12.2, 6], [6.4, 11.5], 6);
  patrol(p, t, [15, 35.2], [15, 42], 5);

  // Stored goods around the yard.
  for (const [px, pz] of [
    [-8.4, 3],
    [-8.4, 4.7],
    [-8.4, 1.3],
    [-5, 11.2],
    [-3.4, 11.2],
    [6.6, -7.2],
  ] as const) {
    pallet(p, frame(IDENTITY, px, 0, pz));
  }
  pallet(p, frame(IDENTITY, -8.4, 0.85, 3));
  pallet(p, frame(IDENTITY, -5, 0.85, 11.2));
}
