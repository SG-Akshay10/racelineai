import { useEffect, useRef, useState, useCallback } from 'react';
import type {
  TrackData,
  RaceConfig,
  AgentRaceData,
  AgentLiveState,
  RaceResults,
} from '../types';
import { POLICIES } from '../constants/policies';
import {
  COLORS,
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  LEADERBOARD_UPDATE_MS,
  CRASH_FLASH_MS,
  SPEED_MULTIPLIERS,
} from '../constants/config';
import { drawTrackOnCanvas } from '../utils/trackBuilder';
import { preComputeAllAgents, getPositionAtTime, buildResults } from '../utils/physicsEngine';

interface Props {
  track: TrackData;
  config: RaceConfig;
  onRaceComplete: (results: RaceResults) => void;
}

const CAR_RADIUS = 10;
const LABEL_OFFSET = 16;

export default function RaceScreen({ track, config, onRaceComplete }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);
  const agentDataRef = useRef<AgentRaceData[]>([]);
  const crashFlashesRef = useRef<Record<string, number>>({});
  const prevCrashIndicesRef = useRef<Record<string, number>>({});
  const lastLeaderboardRef = useRef<number>(0);
  const raceCompleteRef = useRef(false);

  const [leaderboard, setLeaderboard] = useState<AgentLiveState[]>([]);
  const [raceComplete, setRaceComplete] = useState(false);
  const [lapDisplay, setLapDisplay] = useState<Record<string, number>>({});

  // ── Compute speed multiplier (with display tweak for animations) ──────────
  const animSpeedMult = (() => {
    const m = SPEED_MULTIPLIERS[config.speedMode] ?? 1.0;
    // For animation time advancement: Fast plays faster on screen
    if (config.speedMode === 'Fast') return 2.0;   // animation time runs 2x
    if (config.speedMode === 'Slow') return 0.5;
    return 1.0; // Normal and Instant both compute at 1.0 real speed
  })();

  // ── Pre-compute + start race ──────────────────────────────────────────────
  useEffect(() => {
    if (!track.valid) return;

    const agentData = preComputeAllAgents(track, config, POLICIES);
    agentDataRef.current = agentData;

    // Initialize prevCrashIndices
    for (const ad of agentData) {
      prevCrashIndicesRef.current[ad.policy.id] = -1;
    }

    // Instant mode: skip animation, go straight to results
    if (config.speedMode === 'Instant') {
      const results = buildResults(agentData, config, track);
      const raceResults: RaceResults = {
        agents: results,
        config,
        track,
        agentRaceData: agentData,
      };
      // Small delay so the "Simulating..." text renders
      setTimeout(() => onRaceComplete(raceResults), 120);
      return;
    }

    startTimeRef.current = performance.now();
    raceCompleteRef.current = false;
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Animation tick ────────────────────────────────────────────────────────
  const tick = useCallback(
    (timestamp: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const elapsedMs = (timestamp - startTimeRef.current) * animSpeedMult;
      const elapsedSec = elapsedMs / 1000;

      const agentData = agentDataRef.current;
      const now = performance.now();

      // ── Compute current positions ────────────────────────────────────────
      const liveStates: AgentLiveState[] = [];
      let allFinished = true;

      for (const ad of agentData) {
        const pos = getPositionAtTime(ad, track, elapsedSec);
        if (!pos.finished) allFinished = false;

        const arcProgress = pos.currentLap * track.points.length + pos.pointIndex;

        liveStates.push({
          policy: ad.policy,
          x: pos.x,
          y: pos.y,
          pointIndex: pos.pointIndex,
          currentLap: pos.currentLap,
          arcProgress,
          isDNF: pos.isDNF,
          finished: pos.finished,
        });

        // ── Crash flash detection ─────────────────────────────────────────
        const prevIdx = prevCrashIndicesRef.current[ad.policy.id] ?? -1;
        const currentLapData = ad.laps[pos.currentLap];
        if (currentLapData) {
          for (const crashIdx of currentLapData.crashPoints) {
            if (pos.pointIndex >= crashIdx && crashIdx > prevIdx) {
              crashFlashesRef.current[ad.policy.id] = now + CRASH_FLASH_MS;
              prevCrashIndicesRef.current[ad.policy.id] = crashIdx;
            }
          }
        }
      }

      // ── Render canvas ────────────────────────────────────────────────────
      renderCanvas(ctx, liveStates, now);

      // ── Update React leaderboard (throttled) ─────────────────────────────
      if (now - lastLeaderboardRef.current > LEADERBOARD_UPDATE_MS) {
        const sorted = [...liveStates].sort((a, b) => b.arcProgress - a.arcProgress);
        setLeaderboard(sorted);
        setLapDisplay(
          Object.fromEntries(liveStates.map((s) => [s.policy.id, s.currentLap + 1])),
        );
        lastLeaderboardRef.current = now;
      }

      // ── Race completion ───────────────────────────────────────────────────
      if (allFinished && !raceCompleteRef.current) {
        raceCompleteRef.current = true;
        setRaceComplete(true);
        const results = buildResults(agentData, config, track);
        const raceResults: RaceResults = {
          agents: results,
          config,
          track,
          agentRaceData: agentData,
        };
        setTimeout(() => onRaceComplete(raceResults), 1500);
      }

      if (!allFinished) {
        rafRef.current = requestAnimationFrame(tick);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [track, config, animSpeedMult],
  );

  // ── Canvas rendering ──────────────────────────────────────────────────────
  function renderCanvas(
    ctx: CanvasRenderingContext2D,
    liveStates: AgentLiveState[],
    now: number,
  ) {
    try {
      ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Draw track
      drawTrackOnCanvas(ctx, track, { showWalls: true, showCheckpoints: false });

      // Sort by arcProgress so leading cars render on top
      const sorted = [...liveStates].sort((a, b) => a.arcProgress - b.arcProgress);

      for (const state of sorted) {
        const { x, y, policy, isDNF, finished } = state;
        const opacity = isDNF ? 0.4 : finished ? 0.7 : 1.0;
        const flashEnd = crashFlashesRef.current[policy.id] ?? 0;
        const isFlashing = now < flashEnd;
        const flashAlpha = isFlashing ? (flashEnd - now) / CRASH_FLASH_MS : 0;

        // Crash flash effect: expanding ring + sparks
        if (isFlashing && flashAlpha > 0) {
          const expandRadius = CAR_RADIUS + (1 - flashAlpha) * 18;
          ctx.beginPath();
          ctx.arc(x, y, expandRadius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 220, 0, ${flashAlpha * 0.9})`;
          ctx.lineWidth = 3;
          ctx.stroke();

          // Sparks
          for (let k = 0; k < 6; k++) {
            const angle = (k / 6) * Math.PI * 2;
            const sparkInner = CAR_RADIUS + 4;
            const sparkOuter = CAR_RADIUS + 4 + 12 * (1 - flashAlpha);
            ctx.beginPath();
            ctx.moveTo(
              x + Math.cos(angle) * sparkInner,
              y + Math.sin(angle) * sparkInner,
            );
            ctx.lineTo(
              x + Math.cos(angle) * sparkOuter,
              y + Math.sin(angle) * sparkOuter,
            );
            ctx.strokeStyle = `rgba(255, 180, 0, ${flashAlpha * 0.8})`;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }

        // Car circle
        ctx.globalAlpha = opacity;
        ctx.beginPath();
        ctx.arc(x, y, CAR_RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = policy.color;
        ctx.fill();

        // Car border
        ctx.beginPath();
        ctx.arc(x, y, CAR_RADIUS, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Policy name label
        ctx.font = '10px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        const shortName = policy.name.split(' ')[0]; // first word only for brevity
        ctx.fillText(shortName, x, y + CAR_RADIUS + LABEL_OFFSET);
        ctx.globalAlpha = 1;
      }
    } catch (_e) {
      // Silently skip render errors
    }
  }

  // ── Leaderboard render ────────────────────────────────────────────────────
  const rankColors = [COLORS.gold, COLORS.silver, COLORS.bronze];

  return (
    <div
      style={{
        background: COLORS.bg,
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '16px',
        gap: 16,
      }}
    >
      {/* Header */}
      <div style={{ width: '100%', maxWidth: CANVAS_WIDTH + 240 }}>
        <div className="flex items-center justify-between">
          <h2
            style={{
              fontSize: 20,
              fontWeight: 800,
              color: COLORS.text,
              letterSpacing: '-0.02em',
              textTransform: 'uppercase',
            }}
          >
            {config.speedMode === 'Instant' ? (
              <>Simulating <span style={{ color: COLORS.accent }}>Race...</span></>
            ) : raceComplete ? (
              <>Race <span style={{ color: COLORS.accent }}>Complete</span></>
            ) : (
              <>Live <span style={{ color: COLORS.accent }}>Race</span></>
            )}
          </h2>
          <span style={{ color: COLORS.textMuted, fontSize: 13 }}>
            {config.laps} lap{config.laps > 1 ? 's' : ''} · {config.enabledAgentIds.length} agents · {config.speedMode}
          </span>
        </div>
        <div className="h-px mt-2" style={{ background: COLORS.border }} />
      </div>

      {/* Race canvas + leaderboard side by side */}
      <div
        className="flex gap-4 flex-wrap justify-center"
        style={{ width: '100%', maxWidth: CANVAS_WIDTH + 240 }}
      >
        {/* Canvas */}
        <div
          style={{
            borderRadius: 8,
            overflow: 'hidden',
            border: `1px solid ${COLORS.border}`,
            boxShadow: raceComplete ? `0 0 40px rgba(255,59,48,0.2)` : 'none',
            transition: 'box-shadow 1s',
          }}
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            style={{ display: 'block', maxWidth: '100%' }}
          />
        </div>

        {/* Leaderboard */}
        <div
          style={{
            width: 220,
            minWidth: 200,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: COLORS.textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
            }}
          >
            Standings
          </div>

          {leaderboard.map((state, rank) => {
            const lapNum = lapDisplay[state.policy.id] ?? 1;
            const lapText =
              state.finished
                ? 'Finished'
                : state.isDNF
                ? `DNF (L${lapNum})`
                : `Lap ${lapNum}/${config.laps}`;

            return (
              <div
                key={state.policy.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: COLORS.surface,
                  border: `1px solid ${rank < 3 ? rankColors[rank] + '30' : COLORS.border}`,
                  opacity: state.isDNF ? 0.6 : 1,
                }}
              >
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 800,
                    color: rank < 3 ? rankColors[rank] : COLORS.textMuted,
                    minWidth: 20,
                  }}
                >
                  {rank + 1}
                </span>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: state.policy.color,
                    flexShrink: 0,
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: COLORS.text,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {state.policy.name}
                  </div>
                  <div style={{ fontSize: 10, color: COLORS.textMuted }}>{lapText}</div>
                </div>
              </div>
            );
          })}

          {raceComplete && (
            <div
              style={{
                marginTop: 8,
                padding: '10px',
                borderRadius: 6,
                background: 'rgba(255,59,48,0.1)',
                border: `1px solid rgba(255,59,48,0.3)`,
                fontSize: 12,
                color: COLORS.accent,
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              Race Complete — Loading results...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
