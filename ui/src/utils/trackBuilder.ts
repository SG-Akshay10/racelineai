import type { Point, TrackData, WallPoint } from '../types';
import {
  interpolateClosedSpline,
  computeArcLengths,
  downsample,
  dist,
  hasSelfIntersection,
} from './splineUtils';
import {
  TRACK_HALF_WIDTH,
  NUM_INTERPOLATED,
  MAX_CONTROL_POINTS,
  MIN_ARC_LENGTH,
  CHECKPOINT_COUNT,
  FRICTION_CONSTANT,
} from '../constants/config';

// ─── Track Builder ────────────────────────────────────────────────────────────

/**
 * Build a full TrackData object from raw user-drawn points.
 * Pipeline:
 *   rawPoints → downsample → interpolate 1000 pts → curvature → arc lengths
 *   → checkpoints → wall points → theoreticalMinLap → validate
 */
export function buildTrack(rawPoints: Point[]): TrackData {
  // Step 1: Downsample control points
  const controlPoints = downsample(rawPoints, MAX_CONTROL_POINTS);

  if (controlPoints.length < 3) {
    return makeInvalidTrack(controlPoints, 'Draw at least a small loop to define a track.');
  }

  // Step 2: Interpolate 1000 points along closed Catmull-Rom spline
  const { points, tangents, curvatures } = interpolateClosedSpline(
    controlPoints,
    NUM_INTERPOLATED,
  );

  if (points.length === 0) {
    return makeInvalidTrack(controlPoints, 'Could not interpolate track. Try drawing more points.');
  }

  // Step 3: Arc lengths
  const arcLengths = computeArcLengths(points);
  const totalLength = arcLengths[arcLengths.length - 1];

  // Step 4: Validate length
  if (totalLength < MIN_ARC_LENGTH) {
    return {
      controlPoints,
      points,
      tangents,
      curvature: curvatures,
      arcLengths,
      totalLength,
      checkpoints: [],
      wallPoints: [],
      theoreticalMinLap: 0,
      valid: false,
      validationError: `Track too short (${Math.round(totalLength)}px). Draw a larger track (min 500px).`,
    };
  }

  // Step 5: Checkpoints (every 5% of arc length)
  const checkpoints = computeCheckpoints(arcLengths, totalLength);

  // Step 6: Wall boundary points
  const wallPoints = computeWallPoints(points, tangents);

  // Step 7: Theoretical minimum lap time
  const theoreticalMinLap = computeTheoreticalMinLap(arcLengths, curvatures);

  // Step 8: Self-intersection warning (stored in validationError, but still valid)
  const selfIntersects = hasSelfIntersection(points);

  return {
    controlPoints,
    points,
    tangents,
    curvature: curvatures,
    arcLengths,
    totalLength,
    checkpoints,
    wallPoints,
    theoreticalMinLap,
    valid: true,
    validationError: selfIntersects
      ? 'Warning: track crosses itself (Figure-8 style). Racing will continue.'
      : null,
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeInvalidTrack(controlPoints: Point[], error: string): TrackData {
  return {
    controlPoints,
    points: [],
    tangents: [],
    curvature: [],
    arcLengths: [],
    totalLength: 0,
    checkpoints: [],
    wallPoints: [],
    theoreticalMinLap: 0,
    valid: false,
    validationError: error,
  };
}

/**
 * Place CHECKPOINT_COUNT checkpoints at equal arc-length intervals.
 * Returns an array of point indices.
 */
function computeCheckpoints(arcLengths: number[], totalLength: number): number[] {
  const checkpoints: number[] = [];
  for (let k = 0; k < CHECKPOINT_COUNT; k++) {
    const target = (k / CHECKPOINT_COUNT) * totalLength;
    // Binary search for the closest index
    let lo = 0;
    let hi = arcLengths.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (arcLengths[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    checkpoints.push(lo);
  }
  return checkpoints;
}

/**
 * Compute left/right wall boundary points ±TRACK_HALF_WIDTH
 * perpendicular to the tangent at each centerline point.
 */
function computeWallPoints(points: Point[], tangents: Point[]): WallPoint[] {
  return points.map((pt, i) => {
    const t = tangents[i];
    const len = Math.sqrt(t.x * t.x + t.y * t.y);
    if (len < 1e-10) {
      return { left: { ...pt }, right: { ...pt } };
    }
    // Left normal: rotate tangent 90° counter-clockwise
    const nx = -t.y / len;
    const ny = t.x / len;
    return {
      left: { x: pt.x + nx * TRACK_HALF_WIDTH, y: pt.y + ny * TRACK_HALF_WIDTH },
      right: { x: pt.x - nx * TRACK_HALF_WIDTH, y: pt.y - ny * TRACK_HALF_WIDTH },
    };
  });
}

/**
 * Physics lower bound: integrate ds / sqrt(FRICTION / max(κ, ε)) over the track.
 * This gives the theoretical minimum lap time assuming perfect corner entry speed.
 */
function computeTheoreticalMinLap(arcLengths: number[], curvatures: number[]): number {
  let time = 0;
  for (let i = 1; i < arcLengths.length; i++) {
    const ds = arcLengths[i] - arcLengths[i - 1];
    const kappa = Math.max(curvatures[i], 1e-6);
    const maxSpeed = Math.sqrt(FRICTION_CONSTANT / kappa);
    time += ds / maxSpeed;
  }
  return time;
}

// ─── Canvas Drawing Helpers ───────────────────────────────────────────────────

/**
 * Draw the track road, centerline dashes, walls, and start/finish line
 * onto the given canvas context.
 */
export function drawTrackOnCanvas(
  ctx: CanvasRenderingContext2D,
  track: TrackData,
  options: {
    scale?: number;
    offsetX?: number;
    offsetY?: number;
    showCheckpoints?: boolean;
    showWalls?: boolean;
  } = {},
): void {
  const { scale = 1, offsetX = 0, offsetY = 0, showCheckpoints = false, showWalls = true } = options;

  const tx = (x: number) => x * scale + offsetX;
  const ty = (y: number) => y * scale + offsetY;

  if (track.points.length === 0) return;

  try {
    // ── Road surface (wide gray fill) ───────────────────────────────────────
    ctx.beginPath();
    ctx.moveTo(tx(track.points[0].x), ty(track.points[0].y));
    for (let i = 1; i < track.points.length; i++) {
      ctx.lineTo(tx(track.points[i].x), ty(track.points[i].y));
    }
    ctx.closePath();
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 * scale;
    ctx.strokeStyle = '#2D2D2D';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // ── Wall edges ──────────────────────────────────────────────────────────
    if (showWalls && track.wallPoints.length > 0) {
      // Left wall
      ctx.beginPath();
      ctx.moveTo(tx(track.wallPoints[0].left.x), ty(track.wallPoints[0].left.y));
      for (let i = 1; i < track.wallPoints.length; i++) {
        ctx.lineTo(tx(track.wallPoints[i].left.x), ty(track.wallPoints[i].left.y));
      }
      ctx.closePath();
      ctx.lineWidth = 1.5 * scale;
      ctx.strokeStyle = '#484848';
      ctx.stroke();

      // Right wall
      ctx.beginPath();
      ctx.moveTo(tx(track.wallPoints[0].right.x), ty(track.wallPoints[0].right.y));
      for (let i = 1; i < track.wallPoints.length; i++) {
        ctx.lineTo(tx(track.wallPoints[i].right.x), ty(track.wallPoints[i].right.y));
      }
      ctx.closePath();
      ctx.lineWidth = 1.5 * scale;
      ctx.strokeStyle = '#484848';
      ctx.stroke();
    }

    // ── Center dashes ───────────────────────────────────────────────────────
    ctx.setLineDash([10 * scale, 14 * scale]);
    ctx.beginPath();
    ctx.moveTo(tx(track.points[0].x), ty(track.points[0].y));
    for (let i = 1; i < track.points.length; i++) {
      ctx.lineTo(tx(track.points[i].x), ty(track.points[i].y));
    }
    ctx.closePath();
    ctx.lineWidth = 1.5 * scale;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.stroke();
    ctx.setLineDash([]);

    // ── Start/finish line ───────────────────────────────────────────────────
    drawStartFinish(ctx, track, tx, ty, scale);

    // ── Checkpoints ─────────────────────────────────────────────────────────
    if (showCheckpoints && track.checkpoints.length > 0) {
      for (let k = 1; k < track.checkpoints.length; k++) {
        const idx = track.checkpoints[k];
        const pt = track.points[idx];
        const wall = track.wallPoints[idx];
        if (!wall) continue;
        ctx.beginPath();
        ctx.moveTo(tx(wall.left.x), ty(wall.left.y));
        ctx.lineTo(tx(wall.right.x), ty(wall.right.y));
        ctx.lineWidth = 1 * scale;
        ctx.strokeStyle = 'rgba(255, 149, 0, 0.3)';
        ctx.stroke();
        void pt; // suppress unused warning
      }
    }
  } catch (_e) {
    // Silently skip canvas errors
  }
}

function drawStartFinish(
  ctx: CanvasRenderingContext2D,
  track: TrackData,
  tx: (x: number) => number,
  ty: (y: number) => number,
  scale: number,
): void {
  if (track.wallPoints.length === 0) return;
  const wall = track.wallPoints[0];
  const pt = track.points[0];

  // Checkerboard start line
  ctx.beginPath();
  ctx.moveTo(tx(wall.left.x), ty(wall.left.y));
  ctx.lineTo(tx(wall.right.x), ty(wall.right.y));
  ctx.lineWidth = 4 * scale;
  ctx.strokeStyle = '#FF3B30';
  ctx.stroke();

  // Startling dot
  ctx.beginPath();
  ctx.arc(tx(pt.x), ty(pt.y), 5 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#FF3B30';
  ctx.fill();
}

// ─── Point-on-track lookup ────────────────────────────────────────────────────

/**
 * Given a cumulative arc-length value, find the nearest track point index
 * using binary search on arcLengths.
 */
export function arcLengthToIndex(arcLengths: number[], target: number): number {
  let lo = 0;
  let hi = arcLengths.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arcLengths[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// ─── Snap to Start ────────────────────────────────────────────────────────────

/**
 * Snap the last point of rawPoints to the first point (closing the loop)
 * if the distance is within CLOSE_THRESHOLD px.
 * Returns a new array with the snapped last point.
 */
export function snapToStart(rawPoints: Point[], threshold: number): Point[] | null {
  if (rawPoints.length < 3) return null;
  const first = rawPoints[0];
  const last = rawPoints[rawPoints.length - 1];
  if (dist(first, last) <= threshold) {
    return [...rawPoints.slice(0, -1), { ...first }];
  }
  return null;
}

/**
 * Distance from the last drawn point to the start point.
 * Used to decide whether to enable the "Close Track" button.
 */
export function distToStart(rawPoints: Point[]): number {
  if (rawPoints.length < 2) return Infinity;
  return dist(rawPoints[0], rawPoints[rawPoints.length - 1]);
}
