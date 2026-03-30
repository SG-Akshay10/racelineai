// ─── Geometry ────────────────────────────────────────────────────────────────

export interface Point {
  x: number;
  y: number;
}

export interface WallPoint {
  left: Point;
  right: Point;
}

// ─── Track ───────────────────────────────────────────────────────────────────

export interface TrackData {
  /** Downsampled user-drawn control points (≤200) */
  controlPoints: Point[];
  /** 1000 interpolated centerline points */
  points: Point[];
  /** First-derivative tangent vectors at each of the 1000 points */
  tangents: Point[];
  /** Raw curvature κ at each of the 1000 points */
  curvature: number[];
  /** Cumulative arc lengths (index 0 = 0, index 999 = totalLength) */
  arcLengths: number[];
  /** Total centerline arc length in pixels */
  totalLength: number;
  /** 20 checkpoint point indices (every 5% of arc length) */
  checkpoints: number[];
  /** Wall boundary points ±TRACK_HALF_WIDTH from centerline, per point */
  wallPoints: WallPoint[];
  /** Physics lower-bound lap time (seconds) */
  theoreticalMinLap: number;
  valid: boolean;
  validationError: string | null;
}

// ─── Policy ──────────────────────────────────────────────────────────────────

export interface Policy {
  id: string;
  name: string;
  color: string;
  /** Baseline speed in px/s at Normal mode */
  base_speed: number;
  /** 0–1: higher = barely slows for corners */
  corner_tolerance: number;
  /** 0–1: higher = slows more near walls */
  wall_sensitivity: number;
  /** 0–1: higher = speed is heavily regularized by lap history */
  consistency_weight: number;
  /** 0–1: noise amplitude relative to base_speed */
  aggression_level: number;
  /** Corner King only: apex bonus multiplier */
  corner_apex_bonus?: number;
  /** Aggressive Braker only: stay-fast multiplier before corner peak */
  late_brake_factor?: number;
  /** Energy Saver only: max throttle fraction */
  throttle_cap?: number;
  description: string;
  philosophy: string;
}

// ─── Race Config ──────────────────────────────────────────────────────────────

export type SpeedMode = 'Slow' | 'Normal' | 'Fast' | 'Instant';
export type TaskId = 'task1' | 'task2' | 'task3';

export interface RaceConfig {
  laps: number;
  speedMode: SpeedMode;
  enabledAgentIds: string[];
  task: TaskId;
}

// ─── Pre-computed Race Data ───────────────────────────────────────────────────

export interface AgentLap {
  /** Lap time in seconds. Infinity = DNF */
  lapTime: number;
  /** Point indices where a crash occurred */
  crashPoints: number[];
  isDNF: boolean;
  /** Cumulative time at each of the 1000 track points */
  timeAtPoint: number[];
  /** Speed in px/s at each of the 1000 track points */
  speedProfile: number[];
  /** Index of last valid point (for DNF rendering) */
  dnfPointIndex: number;
}

export interface AgentRaceData {
  policy: Policy;
  laps: AgentLap[];
  /** Flattened cumulative times across all laps (length = laps × 1000) */
  globalTimeAtPoint: number[];
  totalRaceTime: number;
}

// ─── Results ─────────────────────────────────────────────────────────────────

export interface AgentResult {
  policy: Policy;
  lapTimes: number[];
  fastestLap: number;
  avgLap: number;
  lapStdDev: number;
  totalCrashes: number;
  speedScore: number;
  consistencyScore: number;
  safetyScore: number;
  overallScore: number;
}

export interface RaceResults {
  agents: AgentResult[];
  config: RaceConfig;
  track: TrackData;
  agentRaceData: AgentRaceData[];
}

// ─── Live Race State ──────────────────────────────────────────────────────────

export interface AgentLiveState {
  policy: Policy;
  x: number;
  y: number;
  pointIndex: number;
  currentLap: number;
  arcProgress: number; // currentLap * 1000 + pointIndex for ranking
  isDNF: boolean;
  finished: boolean;
}

export type MetricTab = 'fastest_lap' | 'avg_lap' | 'consistency' | 'crash_rate' | 'overall';
