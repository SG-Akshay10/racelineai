// ─── Track Geometry ───────────────────────────────────────────────────────────

/** Half-width of the track road from centerline in pixels */
export const TRACK_HALF_WIDTH = 40;

/** Number of final interpolated track points */
export const NUM_INTERPOLATED = 1000;

/** Maximum control points after downsampling raw input */
export const MAX_CONTROL_POINTS = 200;

/** Distance threshold (px) to auto-close a track loop */
export const CLOSE_THRESHOLD = 30;

/** Minimum arc length (px) for a valid track */
export const MIN_ARC_LENGTH = 500;

/** Minimum corner radius warning threshold (px) */
export const MIN_CORNER_RADIUS = 20;

/** Number of checkpoints placed at equal arc-length intervals */
export const CHECKPOINT_COUNT = 20;

// ─── Physics ─────────────────────────────────────────────────────────────────

/** Friction constant for crash physics: max_safe_speed = sqrt(FRICTION / curvature) */
export const FRICTION_CONSTANT = 8000;

/** Time penalty added to a car's lap when it crashes (seconds) */
export const CRASH_TIME_PENALTY = 2.5;

/** Number of crashes in one lap before DNF is triggered */
export const DNF_CRASH_LIMIT = 3;

/** Reference curvature value representing a "significant" corner */
export const CORNER_REF_CURVATURE = 0.015;

/** Speed multipliers keyed by speed mode */
export const SPEED_MULTIPLIERS: Record<string, number> = {
  Slow: 0.5,
  Normal: 1.0,
  Fast: 1.8,
  Instant: 1.0,
};

// ─── Animation ───────────────────────────────────────────────────────────────

/** Milliseconds between React leaderboard state re-renders (draw canvas at 60fps) */
export const LEADERBOARD_UPDATE_MS = 200;

/** Duration of crash flash effect in milliseconds */
export const CRASH_FLASH_MS = 600;

/** Canvas dimensions */
export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 560;

// ─── Design Tokens ───────────────────────────────────────────────────────────

export const COLORS = {
  bg: '#0D0D0D',
  surface: '#1A1A1A',
  surfaceHover: '#222222',
  border: '#2A2A2A',
  road: '#2D2D2D',
  roadEdge: '#484848',
  centerDash: '#FFFFFF',
  startFinish: '#FF3B30',
  checkpoint: '#FF9500',
  accent: '#FF3B30',
  accentOrange: '#FF9500',
  accentYellow: '#FFD60A',
  text: '#F5F5F5',
  textMuted: '#888888',
  textDim: '#555555',
  gold: '#FFD700',
  silver: '#C0C0C0',
  bronze: '#CD7F32',
} as const;
