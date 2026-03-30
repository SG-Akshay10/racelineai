import { useEffect, useRef, useState, useMemo } from 'react';
import type { RaceResults, AgentResult, MetricTab } from '../types';
import { COLORS, CANVAS_WIDTH, CANVAS_HEIGHT, TRACK_HALF_WIDTH } from '../constants/config';
import { drawTrackOnCanvas } from '../utils/trackBuilder';

interface Props {
  results: RaceResults;
  onRaceAgain: () => void;
  onNewTrack: () => void;
}

// ─── Tab Configuration ────────────────────────────────────────────────────────

interface TabConfig {
  label: string;
  sortFn: (a: AgentResult, b: AgentResult) => number;
  formatValue: (r: AgentResult) => string;
  subtitle: string;
}

const TAB_CONFIG: Record<MetricTab, TabConfig> = {
  fastest_lap: {
    label: 'Fastest Lap',
    sortFn: (a, b) => a.fastestLap - b.fastestLap,
    formatValue: (r) => (isFinite(r.fastestLap) ? `${r.fastestLap.toFixed(2)}s` : 'DNF'),
    subtitle: 'Best single-lap time',
  },
  avg_lap: {
    label: 'Avg Lap',
    sortFn: (a, b) => a.avgLap - b.avgLap,
    formatValue: (r) => (isFinite(r.avgLap) ? `${r.avgLap.toFixed(2)}s` : 'DNF'),
    subtitle: 'Mean of all completed laps',
  },
  consistency: {
    label: 'Consistency',
    sortFn: (a, b) => a.lapStdDev - b.lapStdDev,
    formatValue: (r) => `±${r.lapStdDev.toFixed(2)}s`,
    subtitle: 'Std deviation of lap times (lower = better)',
  },
  crash_rate: {
    label: 'Safety',
    sortFn: (a, b) => a.totalCrashes - b.totalCrashes,
    formatValue: (r) => `${r.totalCrashes} crash${r.totalCrashes !== 1 ? 'es' : ''}`,
    subtitle: 'Total crashes across all laps',
  },
  overall: {
    label: 'Overall',
    sortFn: (a, b) => b.overallScore - a.overallScore,
    formatValue: (r) => `${(r.overallScore * 100).toFixed(1)}%`,
    subtitle: '40% speed + 30% consistency + 30% safety',
  },
};

const TABS: MetricTab[] = ['overall', 'fastest_lap', 'avg_lap', 'consistency', 'crash_rate'];

// ─── Canvas dimensions for trajectory overlay ────────────────────────────────
const TRAJ_WIDTH = CANVAS_WIDTH;
const TRAJ_HEIGHT = CANVAS_HEIGHT;

export default function ResultsScreen({ results, onRaceAgain, onNewTrack }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [activeTab, setActiveTab] = useState<MetricTab>('overall');

  const { track, agents, agentRaceData } = results;

  // ── Compute overall winner ────────────────────────────────────────────────
  const winner = useMemo(
    () => [...agents].sort((a, b) => b.overallScore - a.overallScore)[0],
    [agents],
  );

  // ── Sorted data for active tab ────────────────────────────────────────────
  const sortedAgents = useMemo(
    () => [...agents].sort(TAB_CONFIG[activeTab].sortFn),
    [agents, activeTab],
  );

  // ── Draw trajectory overlay on canvas ────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !track.valid) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    try {
      ctx.clearRect(0, 0, TRAJ_WIDTH, TRAJ_HEIGHT);
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, TRAJ_WIDTH, TRAJ_HEIGHT);

      // Draw all agent trajectories first (with lateral bias per policy)
      for (const ad of agentRaceData) {
        const policy = ad.policy;
        // Lateral bias based on wall sensitivity: center-huggers vs edge-cutters
        const bias = (policy.wall_sensitivity - 0.5) * (TRACK_HALF_WIDTH * 0.6);

        ctx.beginPath();
        let firstPoint = true;
        for (let i = 0; i < track.points.length; i++) {
          const wall = track.wallPoints[i];
          if (!wall) continue;
          // Interpolate between left and right wall based on bias
          const t = 0.5 + bias / TRACK_HALF_WIDTH; // 0=right, 1=left
          const x = wall.right.x + t * (wall.left.x - wall.right.x);
          const y = wall.right.y + t * (wall.left.y - wall.right.y);
          if (firstPoint) {
            ctx.moveTo(x, y);
            firstPoint = false;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.closePath();
        ctx.strokeStyle = policy.color + 'A0'; // ~63% opacity
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Draw track road on top at partial opacity to let trajectories show through
      ctx.globalAlpha = 0.55;
      drawTrackOnCanvas(ctx, track, { showWalls: true, showCheckpoints: false });
      ctx.globalAlpha = 1.0;

      // Re-draw start/finish marker on top
      if (track.wallPoints.length > 0) {
        const wall = track.wallPoints[0];
        ctx.beginPath();
        ctx.moveTo(wall.left.x, wall.left.y);
        ctx.lineTo(wall.right.x, wall.right.y);
        ctx.strokeStyle = COLORS.accent;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Draw small colored dots for each car at their trajectory line start
      for (const ad of agentRaceData) {
        const policy = ad.policy;
        const pt = track.points[0];
        const bias = (policy.wall_sensitivity - 0.5) * (TRACK_HALF_WIDTH * 0.6);
        const wall = track.wallPoints[0];
        if (!wall) continue;
        const t = 0.5 + bias / TRACK_HALF_WIDTH;
        const x = wall.right.x + t * (wall.left.x - wall.right.x);
        const y = wall.right.y + t * (wall.left.y - wall.right.y);
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fillStyle = policy.color;
        ctx.fill();
        void pt;
      }
    } catch (_e) {
      // Silently skip
    }
  }, [track, agentRaceData]);

  const rankColors = [COLORS.gold, COLORS.silver, COLORS.bronze];

  return (
    <div
      style={{
        background: COLORS.bg,
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '24px 16px',
        gap: 20,
      }}
    >
      {/* Header */}
      <div style={{ width: '100%', maxWidth: TRAJ_WIDTH }}>
        <div className="flex items-center justify-between">
          <h2
            style={{
              fontSize: 24,
              fontWeight: 800,
              color: COLORS.text,
              letterSpacing: '-0.03em',
              textTransform: 'uppercase',
            }}
          >
            Race <span style={{ color: COLORS.accent }}>Results</span>
          </h2>
          <div className="flex gap-2">
            <button onClick={onRaceAgain} style={secondaryBtn}>
              Race Again
            </button>
            <button onClick={onNewTrack} style={primaryBtn}>
              New Track
            </button>
          </div>
        </div>
        <div className="h-px mt-3" style={{ background: COLORS.border }} />
      </div>

      {/* Trajectory canvas */}
      <div
        style={{
          borderRadius: 8,
          overflow: 'hidden',
          border: `1px solid ${COLORS.border}`,
          position: 'relative',
        }}
      >
        <canvas
          ref={canvasRef}
          width={TRAJ_WIDTH}
          height={TRAJ_HEIGHT}
          style={{ display: 'block', maxWidth: '100%' }}
        />
        <div
          style={{
            position: 'absolute',
            top: 10,
            left: 12,
            fontSize: 11,
            fontWeight: 700,
            color: 'rgba(255,255,255,0.5)',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
          }}
        >
          Racing Lines
        </div>
      </div>

      {/* Winner Card */}
      {winner && (
        <div
          style={{
            width: '100%',
            maxWidth: TRAJ_WIDTH,
            padding: '20px 24px',
            borderRadius: 10,
            background: `linear-gradient(135deg, ${winner.policy.color}18, ${COLORS.surface})`,
            border: `1px solid ${winner.policy.color}40`,
          }}
        >
          <div className="flex items-start gap-4 flex-wrap">
            {/* Trophy + winner info */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1 }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  background: winner.policy.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                  flexShrink: 0,
                }}
              >
                🏆
              </div>
              <div>
                <div style={{ fontSize: 11, color: COLORS.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Overall Winner
                </div>
                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 800,
                    color: winner.policy.color,
                    letterSpacing: '-0.02em',
                  }}
                >
                  {winner.policy.name}
                </div>
                <div style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 2 }}>
                  {winner.policy.description}
                </div>
              </div>
            </div>

            {/* Score breakdown */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 200 }}>
              <ScoreBar label="Speed" value={winner.speedScore} color={COLORS.accent} />
              <ScoreBar label="Consistency" value={winner.consistencyScore} color={COLORS.accentOrange} />
              <ScoreBar label="Safety" value={winner.safetyScore} color='#34C759' />
              <div
                style={{
                  marginTop: 4,
                  padding: '6px 10px',
                  borderRadius: 5,
                  background: 'rgba(255,255,255,0.06)',
                  fontSize: 12,
                  color: COLORS.text,
                }}
              >
                Overall: <strong>{(winner.overallScore * 100).toFixed(1)}%</strong>
                <span style={{ color: COLORS.textMuted, marginLeft: 8, fontSize: 11 }}>
                  (40% speed + 30% consistency + 30% safety)
                </span>
              </div>
            </div>
          </div>

          {/* Philosophy */}
          <div
            style={{
              marginTop: 14,
              padding: '10px 14px',
              borderRadius: 6,
              background: 'rgba(0,0,0,0.25)',
              fontSize: 13,
              color: COLORS.textMuted,
              fontStyle: 'italic',
              borderLeft: `3px solid ${winner.policy.color}60`,
            }}
          >
            "{winner.policy.philosophy}"
          </div>
        </div>
      )}

      {/* Metrics tabs + table */}
      <div style={{ width: '100%', maxWidth: TRAJ_WIDTH }}>
        {/* Tab bar */}
        <div className="flex gap-1 flex-wrap mb-3">
          {TABS.map((tab) => {
            const active = tab === activeTab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  padding: '7px 14px',
                  borderRadius: 6,
                  border: `1px solid ${active ? COLORS.accent : COLORS.border}`,
                  background: active ? 'rgba(255,59,48,0.12)' : COLORS.surface,
                  color: active ? COLORS.accent : COLORS.textMuted,
                  fontSize: 12,
                  fontWeight: active ? 700 : 400,
                  cursor: 'pointer',
                  letterSpacing: active ? '0.01em' : '0',
                }}
              >
                {TAB_CONFIG[tab].label}
              </button>
            );
          })}
        </div>

        <div
          style={{
            fontSize: 11,
            color: COLORS.textDim,
            marginBottom: 10,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
          }}
        >
          {TAB_CONFIG[activeTab].subtitle}
        </div>

        {/* Results table */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {sortedAgents.map((agent, rank) => {
            const isWinner = rank === 0;
            const medalColor = rank < 3 ? rankColors[rank] : null;

            return (
              <div
                key={agent.policy.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 7,
                  background: isWinner
                    ? `linear-gradient(90deg, ${agent.policy.color}18, ${COLORS.surface})`
                    : COLORS.surface,
                  border: `1px solid ${medalColor ? medalColor + '30' : COLORS.border}`,
                }}
              >
                {/* Rank */}
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 800,
                    color: medalColor ?? COLORS.textMuted,
                    minWidth: 24,
                    textAlign: 'center',
                  }}
                >
                  {rank + 1}
                </span>

                {/* Color swatch */}
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: agent.policy.color,
                    flexShrink: 0,
                  }}
                />

                {/* Name */}
                <span
                  style={{
                    flex: 1,
                    fontSize: 13,
                    fontWeight: 600,
                    color: COLORS.text,
                  }}
                >
                  {agent.policy.name}
                </span>

                {/* Primary metric value */}
                <span
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    color: isWinner ? agent.policy.color : COLORS.text,
                    minWidth: 80,
                    textAlign: 'right',
                  }}
                >
                  {TAB_CONFIG[activeTab].formatValue(agent)}
                </span>

                {/* Secondary stats */}
                <div
                  style={{
                    display: 'flex',
                    gap: 12,
                    color: COLORS.textMuted,
                    fontSize: 11,
                    minWidth: 180,
                    justifyContent: 'flex-end',
                  }}
                >
                  <span>{isFinite(agent.fastestLap) ? `${agent.fastestLap.toFixed(2)}s` : 'DNF'}</span>
                  <span>±{agent.lapStdDev.toFixed(2)}s</span>
                  <span>{agent.totalCrashes} crash{agent.totalCrashes !== 1 ? 'es' : ''}</span>
                  <span style={{ color: agent.policy.color, fontWeight: 600 }}>
                    {(agent.overallScore * 100).toFixed(0)}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Column header */}
        <div
          className="flex"
          style={{
            padding: '6px 14px 0',
            gap: 10,
            fontSize: 10,
            color: COLORS.textDim,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
          }}
        >
          <span style={{ minWidth: 24 }}>#</span>
          <span style={{ minWidth: 10 }} />
          <span style={{ flex: 1 }}>Agent</span>
          <span style={{ minWidth: 80, textAlign: 'right' }}>{TAB_CONFIG[activeTab].label}</span>
          <div style={{ display: 'flex', gap: 12, minWidth: 180, justifyContent: 'flex-end' }}>
            <span>Best</span>
            <span>Consistency</span>
            <span>Crashes</span>
            <span>Score</span>
          </div>
        </div>
      </div>

      {/* Bottom buttons */}
      <div className="flex gap-3" style={{ paddingBottom: 32 }}>
        <button onClick={onRaceAgain} style={primaryBtn}>
          Race Again (same track)
        </button>
        <button onClick={onNewTrack} style={secondaryBtn}>
          Draw New Track
        </button>
      </div>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function ScoreBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ fontSize: 11, color: COLORS.textMuted, minWidth: 72 }}>{label}</span>
      <div
        style={{
          flex: 1,
          height: 6,
          borderRadius: 3,
          background: 'rgba(255,255,255,0.08)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${Math.round(value * 100)}%`,
            height: '100%',
            background: color,
            borderRadius: 3,
          }}
        />
      </div>
      <span style={{ fontSize: 11, color: COLORS.text, minWidth: 34, textAlign: 'right' }}>
        {(value * 100).toFixed(0)}%
      </span>
    </div>
  );
}

// ─── Button styles ────────────────────────────────────────────────────────────

const primaryBtn: React.CSSProperties = {
  padding: '9px 20px',
  borderRadius: 7,
  border: 'none',
  background: `linear-gradient(135deg, ${COLORS.accent}, #FF6B30)`,
  color: '#fff',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  letterSpacing: '0.02em',
  textTransform: 'uppercase',
};

const secondaryBtn: React.CSSProperties = {
  padding: '9px 20px',
  borderRadius: 7,
  border: `1px solid ${COLORS.border}`,
  background: COLORS.surface,
  color: COLORS.text,
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  letterSpacing: '0.02em',
};
