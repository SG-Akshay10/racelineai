import type { Point } from '../types';

// ─── Catmull-Rom Interpolation ────────────────────────────────────────────────
// Standard tension-0.5 centripetal Catmull-Rom.
// Interpolates between P1 and P2 at parameter t ∈ [0, 1].

export function catmullRom(P0: Point, P1: Point, P2: Point, P3: Point, t: number): Point {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (
      2 * P1.x
      + (-P0.x + P2.x) * t
      + (2 * P0.x - 5 * P1.x + 4 * P2.x - P3.x) * t2
      + (-P0.x + 3 * P1.x - 3 * P2.x + P3.x) * t3
    ),
    y: 0.5 * (
      2 * P1.y
      + (-P0.y + P2.y) * t
      + (2 * P0.y - 5 * P1.y + 4 * P2.y - P3.y) * t2
      + (-P0.y + 3 * P1.y - 3 * P2.y + P3.y) * t3
    ),
  };
}

/** First derivative (tangent vector) of Catmull-Rom at parameter t */
export function catmullRomD1(P0: Point, P1: Point, P2: Point, P3: Point, t: number): Point {
  const t2 = t * t;
  return {
    x: 0.5 * (
      (-P0.x + P2.x)
      + 2 * (2 * P0.x - 5 * P1.x + 4 * P2.x - P3.x) * t
      + 3 * (-P0.x + 3 * P1.x - 3 * P2.x + P3.x) * t2
    ),
    y: 0.5 * (
      (-P0.y + P2.y)
      + 2 * (2 * P0.y - 5 * P1.y + 4 * P2.y - P3.y) * t
      + 3 * (-P0.y + 3 * P1.y - 3 * P2.y + P3.y) * t2
    ),
  };
}

/** Second derivative of Catmull-Rom at parameter t */
export function catmullRomD2(P0: Point, P1: Point, P2: Point, P3: Point, t: number): Point {
  return {
    x: 0.5 * (
      2 * (2 * P0.x - 5 * P1.x + 4 * P2.x - P3.x)
      + 6 * (-P0.x + 3 * P1.x - 3 * P2.x + P3.x) * t
    ),
    y: 0.5 * (
      2 * (2 * P0.y - 5 * P1.y + 4 * P2.y - P3.y)
      + 6 * (-P0.y + 3 * P1.y - 3 * P2.y + P3.y) * t
    ),
  };
}

// ─── Curvature ────────────────────────────────────────────────────────────────

/**
 * Curvature κ = |x'y'' - y'x''| / (x'² + y'²)^(3/2)
 * d1 = first derivative {x, y}, d2 = second derivative {x, y}
 */
export function computeCurvature(d1: Point, d2: Point): number {
  const num = Math.abs(d1.x * d2.y - d1.y * d2.x);
  const denom = Math.pow(d1.x * d1.x + d1.y * d1.y, 1.5);
  return denom < 1e-10 ? 0 : num / denom;
}

// ─── Track Interpolation ──────────────────────────────────────────────────────

/**
 * Given a closed array of control points, produce `numPoints` interpolated
 * positions + tangents + curvatures along the closed Catmull-Rom spline.
 */
export function interpolateClosedSpline(
  controlPoints: Point[],
  numPoints: number,
): {
  points: Point[];
  tangents: Point[];
  curvatures: number[];
} {
  const N = controlPoints.length;
  if (N < 2) {
    return { points: [], tangents: [], curvatures: [] };
  }

  const points: Point[] = [];
  const tangents: Point[] = [];
  const curvatures: number[] = [];

  for (let i = 0; i < numPoints; i++) {
    // Map i → segment index + local t
    const globalT = (i / numPoints) * N;
    const segIdx = Math.floor(globalT) % N;
    const t = globalT - Math.floor(globalT);

    // Wrap indices for closed loop
    const i0 = ((segIdx - 1) + N) % N;
    const i1 = segIdx % N;
    const i2 = (segIdx + 1) % N;
    const i3 = (segIdx + 2) % N;

    const P0 = controlPoints[i0];
    const P1 = controlPoints[i1];
    const P2 = controlPoints[i2];
    const P3 = controlPoints[i3];

    points.push(catmullRom(P0, P1, P2, P3, t));
    const d1 = catmullRomD1(P0, P1, P2, P3, t);
    const d2 = catmullRomD2(P0, P1, P2, P3, t);
    tangents.push(d1);
    curvatures.push(computeCurvature(d1, d2));
  }

  return { points, tangents, curvatures };
}

// ─── Arc Lengths ──────────────────────────────────────────────────────────────

/**
 * Compute cumulative arc lengths along the interpolated point array.
 * arcLengths[0] = 0, arcLengths[N-1] = total arc length.
 */
export function computeArcLengths(points: Point[]): number[] {
  const lengths: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    lengths.push(lengths[i - 1] + Math.sqrt(dx * dx + dy * dy));
  }
  return lengths;
}

// ─── Downsampling ─────────────────────────────────────────────────────────────

/**
 * Uniformly stride-downsample a point array to at most `maxPoints` points.
 * Always includes the first point; last point is included if the stride aligns.
 */
export function downsample(points: Point[], maxPoints: number): Point[] {
  if (points.length <= maxPoints) return points;
  const stride = points.length / maxPoints;
  const result: Point[] = [];
  for (let i = 0; i < maxPoints; i++) {
    result.push(points[Math.round(i * stride)]);
  }
  return result;
}

// ─── Distance ────────────────────────────────────────────────────────────────

export function dist(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// ─── Self-Intersection Detection ─────────────────────────────────────────────

/**
 * Detect if any two non-adjacent segments of the interpolated track cross.
 * Checks a coarsened version (every 10th point) to keep it O(n²/100).
 */
export function hasSelfIntersection(points: Point[]): boolean {
  const stride = 10;
  const segs: [Point, Point][] = [];
  for (let i = 0; i < points.length; i += stride) {
    const next = (i + stride) % points.length;
    segs.push([points[i], points[next]]);
  }

  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 2; j < segs.length - (i === 0 ? 1 : 0); j++) {
      if (segmentsIntersect(segs[i][0], segs[i][1], segs[j][0], segs[j][1])) {
        return true;
      }
    }
  }
  return false;
}

function cross2d(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function onSegment(p: Point, q: Point, r: Point): boolean {
  return (
    Math.min(p.x, r.x) <= q.x &&
    q.x <= Math.max(p.x, r.x) &&
    Math.min(p.y, r.y) <= q.y &&
    q.y <= Math.max(p.y, r.y)
  );
}

function segmentsIntersect(p1: Point, p2: Point, p3: Point, p4: Point): boolean {
  const d1 = cross2d(p3, p4, p1);
  const d2 = cross2d(p3, p4, p2);
  const d3 = cross2d(p1, p2, p3);
  const d4 = cross2d(p1, p2, p4);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
      ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  if (d1 === 0 && onSegment(p3, p1, p4)) return true;
  if (d2 === 0 && onSegment(p3, p2, p4)) return true;
  if (d3 === 0 && onSegment(p1, p3, p2)) return true;
  if (d4 === 0 && onSegment(p1, p4, p2)) return true;
  return false;
}
