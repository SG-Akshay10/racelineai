import { useEffect, useRef, useState } from 'react';
import type { TrackData, RaceConfig, SpeedMode, TaskId } from '../types';
import { POLICIES } from '../constants/policies';
import { COLORS, CANVAS_WIDTH, CANVAS_HEIGHT } from '../constants/config';
import { drawTrackOnCanvas } from '../utils/trackBuilder';

interface Props {
  track: TrackData;
  onStart: (config: RaceConfig) => void;
  onBack: () => void;
}

const SPEED_OPTIONS: { value: SpeedMode; label: string; desc: string }[] = [
  { value: 'Slow', label: 'Slow', desc: '0.5×' },
  { value: 'Normal', label: 'Normal', desc: '1×' },
  { value: 'Fast', label: 'Fast', desc: '1.8×' },
  { value: 'Instant', label: 'Instant', desc: 'Skip animation' },
];

const TASK_OPTIONS: { value: TaskId; label: string; desc: string }[] = [
  { value: 'task1', label: 'Task 1 — Completion', desc: 'Finish 1 lap with ≤ 3 crashes' },
  { value: 'task2', label: 'Task 2 — Lap Time', desc: 'Complete 3 laps as fast as possible' },
  { value: 'task3', label: 'Task 3 — Optimal Line', desc: 'Minimize lap time vs physics bound' },
];

const PREVIEW_WIDTH = 360;
const PREVIEW_HEIGHT = 240;
const PREVIEW_SCALE = Math.min(PREVIEW_WIDTH / CANVAS_WIDTH, PREVIEW_HEIGHT / CANVAS_HEIGHT) * 0.9;
const PREVIEW_OFFSET_X = (PREVIEW_WIDTH - CANVAS_WIDTH * PREVIEW_SCALE) / 2;
const PREVIEW_OFFSET_Y = (PREVIEW_HEIGHT - CANVAS_HEIGHT * PREVIEW_SCALE) / 2;

export default function ConfigScreen({ track, onStart, onBack }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [laps, setLaps] = useState(3);
  const [speedMode, setSpeedMode] = useState<SpeedMode>('Normal');
  const [enabledIds, setEnabledIds] = useState<Set<string>>(new Set(POLICIES.map((p) => p.id)));
  const [task, setTask] = useState<TaskId>('task2');

  // ── Mini track preview ────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawTrackOnCanvas(ctx, track, {
      scale: PREVIEW_SCALE,
      offsetX: PREVIEW_OFFSET_X,
      offsetY: PREVIEW_OFFSET_Y,
      showWalls: true,
    });
  }, [track]);

  // ── Handlers ─────────────────────────────────────────────────────────────
  const toggleAgent = (id: string) => {
    setEnabledIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size > 2) next.delete(id); // enforce minimum 2
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAll = () => setEnabledIds(new Set(POLICIES.map((p) => p.id)));
  const handleSelectNone = () => {
    // Keep first 2 enabled to meet minimum
    setEnabledIds(new Set(POLICIES.slice(0, 2).map((p) => p.id)));
  };

  const handleStart = () => {
    onStart({
      laps,
      speedMode,
      enabledAgentIds: Array.from(enabledIds),
      task,
    });
  };

  const canStart = enabledIds.size >= 2;

  return (
    <div
      style={{
        background: COLORS.bg,
        minHeight: '100vh',
        padding: '24px 16px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 20,
      }}
    >
      {/* Header */}
      <div style={{ width: '100%', maxWidth: 820 }}>
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            style={{
              background: 'none',
              border: `1px solid ${COLORS.border}`,
              color: COLORS.textMuted,
              borderRadius: 6,
              padding: '5px 12px',
              cursor: 'pointer',
              fontSize: 13,
            }}
          >
            ← Back
          </button>
          <h2
            style={{
              fontSize: 22,
              fontWeight: 800,
              color: COLORS.text,
              letterSpacing: '-0.02em',
              textTransform: 'uppercase',
            }}
          >
            Race <span style={{ color: COLORS.accent }}>Configuration</span>
          </h2>
        </div>
        <div className="h-px mt-3" style={{ background: COLORS.border }} />
      </div>

      {/* Main layout: preview left, controls right */}
      <div
        className="flex gap-6 flex-wrap justify-center"
        style={{ width: '100%', maxWidth: 820 }}
      >
        {/* ── Left: track preview ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              borderRadius: 8,
              overflow: 'hidden',
              border: `1px solid ${COLORS.border}`,
            }}
          >
            <canvas
              ref={canvasRef}
              width={PREVIEW_WIDTH}
              height={PREVIEW_HEIGHT}
              style={{ display: 'block' }}
            />
          </div>
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 6,
              background: COLORS.surface,
              border: `1px solid ${COLORS.border}`,
              fontSize: 12,
              color: COLORS.textMuted,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div>Arc length: <span style={{ color: COLORS.text }}>{Math.round(track.totalLength)}px</span></div>
            <div>Control points: <span style={{ color: COLORS.text }}>{track.controlPoints.length}</span></div>
            <div>
              Theoretical min lap:{' '}
              <span style={{ color: COLORS.accentYellow }}>{track.theoreticalMinLap.toFixed(2)}s</span>
            </div>
          </div>
        </div>

        {/* ── Right: config controls ── */}
        <div style={{ flex: 1, minWidth: 320, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Laps */}
          <ConfigSection label="Number of Laps">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setLaps((n) => Math.max(1, n - 1))}
                style={stepBtnStyle}
              >
                −
              </button>
              <span
                style={{
                  fontSize: 28,
                  fontWeight: 800,
                  color: COLORS.text,
                  minWidth: 40,
                  textAlign: 'center',
                  letterSpacing: '-0.03em',
                }}
              >
                {laps}
              </span>
              <button
                onClick={() => setLaps((n) => Math.min(10, n + 1))}
                style={stepBtnStyle}
              >
                +
              </button>
              <span style={{ color: COLORS.textMuted, fontSize: 13 }}>laps (1–10)</span>
            </div>
          </ConfigSection>

          {/* Speed Mode */}
          <ConfigSection label="Race Speed">
            <div className="flex gap-2 flex-wrap">
              {SPEED_OPTIONS.map((opt) => {
                const active = speedMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => setSpeedMode(opt.value)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: 6,
                      border: `1px solid ${active ? COLORS.accent : COLORS.border}`,
                      background: active ? 'rgba(255,59,48,0.12)' : COLORS.surface,
                      color: active ? COLORS.accent : COLORS.text,
                      fontSize: 13,
                      fontWeight: active ? 700 : 400,
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                    <span style={{ color: COLORS.textMuted, fontSize: 11, marginLeft: 6 }}>
                      {opt.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </ConfigSection>

          {/* Task Selector */}
          <ConfigSection label="Task">
            <div className="flex flex-col gap-2">
              {TASK_OPTIONS.map((opt) => {
                const active = task === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => setTask(opt.value)}
                    style={{
                      padding: '9px 14px',
                      borderRadius: 6,
                      border: `1px solid ${active ? COLORS.accentOrange : COLORS.border}`,
                      background: active ? 'rgba(255,149,0,0.08)' : COLORS.surface,
                      color: active ? COLORS.accentOrange : COLORS.text,
                      fontSize: 13,
                      fontWeight: active ? 600 : 400,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    {opt.label}
                    <span
                      style={{
                        display: 'block',
                        fontSize: 11,
                        color: active ? 'rgba(255,149,0,0.7)' : COLORS.textMuted,
                        marginTop: 2,
                      }}
                    >
                      {opt.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </ConfigSection>

          {/* Agent toggles */}
          <ConfigSection label={`Agents (${enabledIds.size} / ${POLICIES.length})`}>
            <div className="flex gap-2 mb-2">
              <button onClick={handleSelectAll} style={smallBtnStyle}>All</button>
              <button onClick={handleSelectNone} style={smallBtnStyle}>Min (2)</button>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 6,
              }}
            >
              {POLICIES.map((policy) => {
                const enabled = enabledIds.has(policy.id);
                return (
                  <button
                    key={policy.id}
                    onClick={() => toggleAgent(policy.id)}
                    title={policy.description}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '7px 10px',
                      borderRadius: 6,
                      border: `1px solid ${enabled ? policy.color + '50' : COLORS.border}`,
                      background: enabled ? policy.color + '14' : COLORS.surface,
                      color: enabled ? COLORS.text : COLORS.textMuted,
                      fontSize: 12,
                      fontWeight: enabled ? 600 : 400,
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.1s',
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: enabled ? policy.color : COLORS.textDim,
                        flexShrink: 0,
                      }}
                    />
                    {policy.name}
                  </button>
                );
              })}
            </div>
          </ConfigSection>
        </div>
      </div>

      {/* Start button */}
      <div style={{ width: '100%', maxWidth: 820 }}>
        <button
          onClick={handleStart}
          disabled={!canStart}
          style={{
            width: '100%',
            padding: '14px',
            borderRadius: 8,
            border: 'none',
            background: canStart
              ? `linear-gradient(135deg, ${COLORS.accent} 0%, #FF6B30 100%)`
              : COLORS.surface,
            color: canStart ? '#fff' : COLORS.textDim,
            fontSize: 15,
            fontWeight: 800,
            cursor: canStart ? 'pointer' : 'not-allowed',
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            opacity: canStart ? 1 : 0.6,
          }}
        >
          {speedMode === 'Instant' ? 'Simulate Race →' : 'Start Race →'}
        </button>
        {!canStart && (
          <p style={{ color: COLORS.textMuted, fontSize: 12, marginTop: 6, textAlign: 'center' }}>
            Select at least 2 agents to race
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function ConfigSection({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: COLORS.textMuted,
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          marginBottom: 8,
        }}
      >
        {label}
      </div>
      {children}
    </div>
  );
}

// ─── Style Helpers ────────────────────────────────────────────────────────────

const stepBtnStyle: React.CSSProperties = {
  width: 36,
  height: 36,
  borderRadius: 6,
  border: `1px solid ${COLORS.border}`,
  background: COLORS.surface,
  color: COLORS.text,
  fontSize: 20,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontWeight: 600,
  lineHeight: 1,
};

const smallBtnStyle: React.CSSProperties = {
  padding: '4px 10px',
  borderRadius: 5,
  border: `1px solid ${COLORS.border}`,
  background: COLORS.surface,
  color: COLORS.textMuted,
  fontSize: 11,
  cursor: 'pointer',
};
