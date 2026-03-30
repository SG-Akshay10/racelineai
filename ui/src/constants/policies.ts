import type { Policy } from '../types';

export const POLICIES: Policy[] = [
  {
    id: 'speed_demon',
    name: 'Speed Demon',
    color: '#FF3B30',
    base_speed: 340,
    corner_tolerance: 0.95,    // barely slows for corners
    wall_sensitivity: 0.10,    // ignores walls
    consistency_weight: 0.05,  // erratic across laps
    aggression_level: 0.25,    // high noise
    description: 'Max throttle always. Blazing on straights, crashes hard on corners.',
    philosophy: 'Win by raw speed and ignore the consequences.',
  },
  {
    id: 'safety_first',
    name: 'Safety First',
    color: '#34C759',
    base_speed: 160,
    corner_tolerance: 0.30,    // slows dramatically for curves
    wall_sensitivity: 0.95,    // hugs the center, far from walls
    consistency_weight: 0.60,
    aggression_level: 0.02,    // near-zero noise
    description: 'Wall-distance bonus, heavy crash penalty. Slowest but nearly crash-free.',
    philosophy: 'A finish you can count on beats a crash you can\'t.',
  },
  {
    id: 'smooth_operator',
    name: 'Smooth Operator',
    color: '#5AC8FA',
    base_speed: 230,
    corner_tolerance: 0.60,
    wall_sensitivity: 0.55,
    consistency_weight: 0.80,  // very high — smooths over history
    aggression_level: 0.03,    // near-zero noise → silky laps
    description: 'Minimizes steering delta. Elegant, consistent, eerily smooth.',
    philosophy: 'Smooth inputs. Perfect line. No drama.',
  },
  {
    id: 'shortcutter',
    name: 'Shortcutter',
    color: '#FF9500',
    base_speed: 280,
    corner_tolerance: 0.85,    // cuts corners — maintains speed
    wall_sensitivity: 0.15,    // goes near walls to cut
    consistency_weight: 0.10,
    aggression_level: 0.18,
    description: 'Straight-line distance to checkpoint. Cuts aggressively, misses apexes.',
    philosophy: 'The shortest path is always the fastest path.',
  },
  {
    id: 'corner_king',
    name: 'Corner King',
    color: '#BF5AF2',
    base_speed: 195,
    corner_tolerance: 0.20,    // slows way down but precisely controls entry
    wall_sensitivity: 0.70,
    consistency_weight: 0.50,
    aggression_level: 0.05,
    corner_apex_bonus: 1.6,    // bell-curve bonus at ideal apex curvature
    description: 'Apex proximity bonus. Slow on straights, brilliant in corners.',
    philosophy: 'Master the corners and the lap time follows.',
  },
  {
    id: 'consistent_carl',
    name: 'Consistent Carl',
    color: '#FFD60A',
    base_speed: 210,
    corner_tolerance: 0.55,
    wall_sensitivity: 0.50,
    consistency_weight: 0.98,  // almost entirely driven by lap history
    aggression_level: 0.01,    // near-zero noise
    description: 'Minimizes lap-to-lap variance. Average pace, robotically reliable.',
    philosophy: 'Consistency beats perfection every single time.',
  },
  {
    id: 'aggressive_braker',
    name: 'Aggressive Braker',
    color: '#FF6B6B',
    base_speed: 300,
    corner_tolerance: 0.40,    // brakes late → high approach, sharp reduction
    wall_sensitivity: 0.25,
    consistency_weight: 0.15,
    aggression_level: 0.22,    // high noise → occasional spins
    late_brake_factor: 1.35,   // stay fast until very last moment before corner
    description: 'Late brake timing bonus. Heroic corner entries, occasional spins.',
    philosophy: 'Brake as late as physics allows. Maybe later.',
  },
  {
    id: 'energy_saver',
    name: 'Energy Saver',
    color: '#30D158',
    base_speed: 175,
    corner_tolerance: 0.65,
    wall_sensitivity: 0.60,
    consistency_weight: 0.70,
    aggression_level: 0.01,    // near-zero peaks
    throttle_cap: 0.72,        // never uses full throttle
    description: 'Penalizes large throttle/brake changes. Smooth, conservative, never peaks.',
    philosophy: 'Conserve now, deploy when it actually matters.',
  },
  {
    id: 'overtaker',
    name: 'Overtaker',
    color: '#0A84FF',
    base_speed: 255,
    corner_tolerance: 0.55,
    wall_sensitivity: 0.45,
    consistency_weight: 0.30,
    aggression_level: 0.12,
    description: 'Relative-position reward. Tactical — pushes hard when behind, conserves ahead.',
    philosophy: 'Position over pace. Know when to strike.',
  },
  {
    id: 'balanced',
    name: 'Balanced',
    color: '#8E8E93',
    base_speed: 220,
    corner_tolerance: 0.55,
    wall_sensitivity: 0.48,
    consistency_weight: 0.47,
    aggression_level: 0.09,
    description: 'Equal composite of all reward signals. Jack of all trades.',
    philosophy: 'No weakness, no standout strength. Just balance.',
  },
];

export const POLICY_MAP = new Map(POLICIES.map((p) => [p.id, p]));
