import type { Policy, TrackData, AgentLap, AgentRaceData, RaceConfig } from '../types';
import {
  TRACK_HALF_WIDTH,
  FRICTION_CONSTANT,
  CRASH_TIME_PENALTY,
  DNF_CRASH_LIMIT,
  CORNER_REF_CURVATURE,
  SPEED_MULTIPLIERS,
} from '../constants/config';

// ─── Speed at Point ───────────────────────────────────────────────────────────

/**
 * Compute the speed (px/s) of a policy at a given track point.
 *
 * speed = base_speed × corner_factor × wall_factor × consistency_factor + noise
 */
function speedAtPoint(
  curvature: number,
  policy: Policy,
  lapHistory: number[],
  speedMultiplier: number,
): number {
  // ── corner_factor ──────────────────────────────────────────────────────────
  const severity = Math.min(curvature / CORNER_REF_CURVATURE, 3.0);
  let cf = Math.max(0.25, 1.0 - 0.5 * severity * (1.0 - policy.corner_tolerance));

  // Corner King: bell-curve bonus at ideal apex curvature (~0.020)
  if (policy.corner_apex_bonus !== undefined) {
    const APEX_PEAK = 0.020;
    const sigma = 0.008;
    const deltaCurv = curvature - APEX_PEAK;
    const apexBonus = policy.corner_apex_bonus * Math.exp(-(deltaCurv * deltaCurv) / (2 * sigma * sigma)) * 0.4;
    cf = Math.min(cf + apexBonus, 1.8);
  }

  // Aggressive Braker: late_brake_factor keeps speed high in mild-curve approach
  if (policy.late_brake_factor !== undefined) {
    // Mild curvature (below corner ref) → apply boost; tight → normal braking kicks in
    if (severity < 1.0) {
      cf = Math.min(cf * policy.late_brake_factor, 1.6);
    }
  }

  // ── wall_factor (constant per policy; derived from effective lateral position) ──
  // effectiveWallDist = HALF_WIDTH * (0.5 + 0.5 * wall_sensitivity)
  const effectiveDist = TRACK_HALF_WIDTH * (0.5 + 0.5 * policy.wall_sensitivity);
  const normalizedDist = Math.min(effectiveDist / TRACK_HALF_WIDTH, 1.0);
  const wf = 1.0 - policy.wall_sensitivity * Math.pow(1.0 - normalizedDist, 2);

  // ── consistency_factor ────────────────────────────────────────────────────
  let consFactor = 1.0;
  if (lapHistory.length >= 2) {
    const mean = lapHistory.reduce((a, b) => a + b, 0) / lapHistory.length;
    const variance = lapHistory.reduce((s, t) => s + (t - mean) ** 2, 0) / lapHistory.length;
    const stdDev = Math.sqrt(variance);
    const cv = stdDev / (mean + 1e-6); // coefficient of variation
    consFactor = Math.max(0.5, 1.0 - policy.consistency_weight * cv * 0.5);
  }

  // ── noise ─────────────────────────────────────────────────────────────────
  const noise = (Math.random() - 0.5) * 2.0 * policy.aggression_level * policy.base_speed * 0.15;

  // Compose
  let speed = policy.base_speed * cf * wf * consFactor + noise;

  // Energy Saver throttle cap
  if (policy.throttle_cap !== undefined) {
    speed = Math.min(speed, policy.base_speed * policy.throttle_cap);
  }

  // Apply speed mode multiplier and hard clamp
  speed *= speedMultiplier;
  return Math.max(30, Math.min(speed, 900));
}

// ─── Crash Check ─────────────────────────────────────────────────────────────

/**
 * Determine whether the car crashes at this track point.
 * Crash probability increases quadratically when speed exceeds the
 * physics-safe threshold for the given curvature.
 */
function checkCrash(curvature: number, speed: number, policy: Policy): boolean {
  if (curvature < 1e-6) return false;
  const maxSafeSpeed = Math.sqrt(FRICTION_CONSTANT / curvature);
  const ratio = speed / maxSafeSpeed;
  if (ratio < 1.0) return false;
  const prob = Math.min(0.95, 0.4 * (ratio - 1.0) ** 2 + policy.aggression_level * 0.3);
  return Math.random() < prob;
}

// ─── Lap Pre-computation ─────────────────────────────────────────────────────

/**
 * Pre-compute a single lap for a given policy.
 * Returns:
 *   - speedProfile[1000]: speed at each track point
 *   - timeAtPoint[1000]: cumulative time elapsed when reaching each point
 *   - crashPoints[]: indices of crash events
 *   - isDNF: true if ≥ DNF_CRASH_LIMIT crashes in this lap
 *   - lapTime: total lap time (Infinity if DNF)
 *   - dnfPointIndex: index of the 3rd crash (where car stops for this lap)
 */
function preComputeLap(
  track: TrackData,
  policy: Policy,
  lapHistory: number[],
  speedMultiplier: number,
): AgentLap {
  const n = track.points.length;
  const speedProfile: number[] = new Array(n);
  const timeAtPoint: number[] = new Array(n).fill(0);
  const crashPoints: number[] = [];
  let crashCount = 0;
  let isDNF = false;
  let dnfPointIndex = n - 1;

  // Build speed profile
  for (let i = 0; i < n; i++) {
    speedProfile[i] = speedAtPoint(track.curvature[i], policy, lapHistory, speedMultiplier);
  }

  // Build time-at-point via cumulative integration
  timeAtPoint[0] = 0;
  for (let i = 1; i < n; i++) {
    const ds = track.arcLengths[i] - track.arcLengths[i - 1];
    const avgSpeed = (speedProfile[i - 1] + speedProfile[i]) / 2;
    timeAtPoint[i] = timeAtPoint[i - 1] + ds / avgSpeed;
  }

  // Inject crashes
  let cumulativePenalty = 0;
  for (let i = 0; i < n; i++) {
    if (checkCrash(track.curvature[i], speedProfile[i], policy)) {
      crashPoints.push(i);
      crashCount++;
      cumulativePenalty += CRASH_TIME_PENALTY;

      if (crashCount >= DNF_CRASH_LIMIT) {
        isDNF = true;
        dnfPointIndex = i;
        break;
      }
    }
    // Add accumulated penalty to subsequent times
    timeAtPoint[i] += cumulativePenalty;
  }

  // If DNF, fill remaining timeAtPoints with last known time (car is stopped)
  if (isDNF) {
    const lastTime = timeAtPoint[dnfPointIndex];
    for (let i = dnfPointIndex + 1; i < n; i++) {
      timeAtPoint[i] = lastTime;
    }
  }

  const lapTime = isDNF ? Infinity : timeAtPoint[n - 1];

  return {
    lapTime,
    crashPoints,
    isDNF,
    timeAtPoint,
    speedProfile,
    dnfPointIndex,
  };
}

// ─── Full Race Pre-computation ────────────────────────────────────────────────

/**
 * Pre-compute all laps for all enabled agents.
 * Returns an array of AgentRaceData (one per enabled agent).
 */
export function preComputeAllAgents(
  track: TrackData,
  config: RaceConfig,
  policies: Policy[],
): AgentRaceData[] {
  const speedMultiplier = SPEED_MULTIPLIERS[config.speedMode] ?? 1.0;
  const enabledPolicies = policies.filter((p) => config.enabledAgentIds.includes(p.id));

  return enabledPolicies.map((policy) => {
    const laps: AgentLap[] = [];
    const lapHistory: number[] = [];

    for (let lapIdx = 0; lapIdx < config.laps; lapIdx++) {
      const lap = preComputeLap(track, policy, lapHistory, speedMultiplier);
      laps.push(lap);
      if (!lap.isDNF && isFinite(lap.lapTime)) {
        lapHistory.push(lap.lapTime);
      }
    }

    // Build global time-at-point (flattened across all laps)
    const globalTimeAtPoint: number[] = [];
    let timeOffset = 0;
    for (const lap of laps) {
      for (let i = 0; i < lap.timeAtPoint.length; i++) {
        globalTimeAtPoint.push(lap.timeAtPoint[i] + timeOffset);
      }
      // Advance offset by the actual lap duration
      const lapDuration = lap.isDNF
        ? (lap.timeAtPoint[lap.dnfPointIndex] + CRASH_TIME_PENALTY * 3)  // DNF lap uses extra time
        : lap.timeAtPoint[lap.timeAtPoint.length - 1];
      timeOffset += lapDuration;
    }

    const totalRaceTime = timeOffset;

    return { policy, laps, globalTimeAtPoint, totalRaceTime };
  });
}

// ─── Position Lookup ─────────────────────────────────────────────────────────

/**
 * Given elapsed race time T, look up the car's position.
 * Returns the interpolated (x, y), current lap, point index, and DNF status.
 */
export function getPositionAtTime(
  agentData: AgentRaceData,
  track: TrackData,
  T: number,
): {
  x: number;
  y: number;
  pointIndex: number;
  currentLap: number;
  isDNF: boolean;
  finished: boolean;
} {
  const n = track.points.length;
  const totalPoints = agentData.globalTimeAtPoint.length;

  if (totalPoints === 0) {
    const pt = track.points[0];
    return { x: pt.x, y: pt.y, pointIndex: 0, currentLap: 0, isDNF: false, finished: false };
  }

  // Check if race is completely finished
  if (T >= agentData.totalRaceTime || T >= agentData.globalTimeAtPoint[totalPoints - 1]) {
    const lastPt = track.points[(totalPoints - 1) % n];
    return {
      x: lastPt.x,
      y: lastPt.y,
      pointIndex: (totalPoints - 1) % n,
      currentLap: agentData.laps.length,
      isDNF: false,
      finished: true,
    };
  }

  // Binary search for current time
  let lo = 0;
  let hi = totalPoints - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (agentData.globalTimeAtPoint[mid] < T) lo = mid + 1;
    else hi = mid;
  }

  const globalIdx = lo;
  const currentLap = Math.floor(globalIdx / n);
  const pointIndex = globalIdx % n;

  // Interpolate between adjacent points for sub-pixel accuracy
  let x = track.points[pointIndex].x;
  let y = track.points[pointIndex].y;

  if (globalIdx > 0 && globalIdx < totalPoints - 1) {
    const t0 = agentData.globalTimeAtPoint[globalIdx - 1];
    const t1 = agentData.globalTimeAtPoint[globalIdx];
    const alpha = t1 > t0 ? (T - t0) / (t1 - t0) : 0;
    const prevIdx = (pointIndex - 1 + n) % n;
    x = track.points[prevIdx].x + alpha * (track.points[pointIndex].x - track.points[prevIdx].x);
    y = track.points[prevIdx].y + alpha * (track.points[pointIndex].y - track.points[prevIdx].y);
  }

  // Check if this lap is a DNF and we're past the dnf point
  const lapData = agentData.laps[currentLap];
  const isDNF = lapData?.isDNF === true && pointIndex >= lapData.dnfPointIndex;

  return { x, y, pointIndex, currentLap, isDNF, finished: false };
}

// ─── Results Computation ──────────────────────────────────────────────────────

/**
 * Compute per-agent metric results from pre-computed race data.
 */
export function buildResults(
  agentRaceData: AgentRaceData[],
  config: RaceConfig,
  track: TrackData,
) {
  return agentRaceData.map((agentData) => {
    const { policy, laps } = agentData;
    const lapTimes = laps.map((l) => l.lapTime);
    const validLaps = lapTimes.filter((t) => isFinite(t));
    const fastestLap = validLaps.length > 0 ? Math.min(...validLaps) : Infinity;
    const avgLap =
      validLaps.length > 0
        ? validLaps.reduce((a, b) => a + b, 0) / validLaps.length
        : Infinity;

    let lapStdDev = 0;
    if (validLaps.length > 1) {
      const mean = avgLap;
      lapStdDev = Math.sqrt(
        validLaps.reduce((s, t) => s + (t - mean) ** 2, 0) / validLaps.length,
      );
    }

    const totalCrashes = laps.reduce((s, l) => s + l.crashPoints.length, 0);

    // Speed score: how close to theoretical minimum
    const speedScore = isFinite(fastestLap) && fastestLap > 0
      ? Math.min(track.theoreticalMinLap / fastestLap, 1.0)
      : 0;

    // Consistency score: lower std dev relative to mean = better
    const consistencyScore = isFinite(avgLap) && avgLap > 0
      ? Math.max(0, 1.0 - lapStdDev / avgLap)
      : 0;

    // Safety score: fewer crashes = better
    const maxCrashesExpected = config.laps * DNF_CRASH_LIMIT;
    const safetyScore = Math.max(0, 1.0 - totalCrashes / maxCrashesExpected);

    // Overall: 40% speed + 30% consistency + 30% safety
    const overallScore = 0.4 * speedScore + 0.3 * consistencyScore + 0.3 * safetyScore;

    return {
      policy,
      lapTimes,
      fastestLap,
      avgLap,
      lapStdDev,
      totalCrashes,
      speedScore,
      consistencyScore,
      safetyScore,
      overallScore,
    };
  });
}
