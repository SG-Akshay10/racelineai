import { useEffect, useRef, useState, useCallback } from 'react';
import type { TrackData, Point } from '../types';
import { buildTrack, drawTrackOnCanvas, distToStart, snapToStart } from '../utils/trackBuilder';
import { dist } from '../utils/splineUtils';
import { PRESET_TRACKS, PRESET_LABELS } from '../constants/presets';
import { COLORS, CANVAS_WIDTH, CANVAS_HEIGHT, CLOSE_THRESHOLD } from '../constants/config';

interface Props {
  onTrackComplete: (track: TrackData) => void;
}

export default function DrawScreen({ onTrackComplete }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  const [rawPoints, setRawPoints] = useState<Point[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [track, setTrack] = useState<TrackData | null>(null);
  const [distanceToStart, setDistanceToStart] = useState(Infinity);

  // ── Rebuild track whenever rawPoints change (debounced 80ms) ──────────────
  useEffect(() => {
    clearTimeout(debounceRef.current);
    if (rawPoints.length < 3) {
      setTrack(null);
      setDistanceToStart(Infinity);
      return;
    }
    debounceRef.current = setTimeout(() => {
      const built = buildTrack(rawPoints);
      setTrack(built);
      setDistanceToStart(distToStart(rawPoints));
    }, 80);
    return () => clearTimeout(debounceRef.current);
  }, [rawPoints]);

  // ── Canvas render loop ────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    function render() {
      if (!ctx || !canvas) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Background
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (track && track.points.length > 0) {
        drawTrackOnCanvas(ctx, track, { showWalls: true, showCheckpoints: false });
      } else if (rawPoints.length > 1) {
        // Draw raw points as a preview line
        ctx.beginPath();
        ctx.moveTo(rawPoints[0].x, rawPoints[0].y);
        for (let i = 1; i < rawPoints.length; i++) {
          ctx.lineTo(rawPoints[i].x, rawPoints[i].y);
        }
        ctx.strokeStyle = '#444';
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Draw control points (subtle dots)
      if (track && track.controlPoints.length > 0 && track.controlPoints.length < 60) {
        for (const pt of track.controlPoints) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.2)';
          ctx.fill();
        }
      }

      // Draw start point indicator
      if (rawPoints.length > 0) {
        const start = rawPoints[0];
        ctx.beginPath();
        ctx.arc(start.x, start.y, 8, 0, Math.PI * 2);
        ctx.strokeStyle = COLORS.accent;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(start.x, start.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.accent;
        ctx.fill();
      }

      // Snap indicator: draw a dashed line from last point to start when close
      if (rawPoints.length > 2 && isFinite(distanceToStart) && distanceToStart < CLOSE_THRESHOLD * 2) {
        const last = rawPoints[rawPoints.length - 1];
        const start = rawPoints[0];
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(start.x, start.y);
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = distanceToStart <= CLOSE_THRESHOLD
          ? COLORS.accent
          : 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      rafRef.current = requestAnimationFrame(render);
    }

    rafRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafRef.current);
  }, [track, rawPoints, distanceToStart]);

  // ── Mouse event helpers ───────────────────────────────────────────────────
  const getCanvasPoint = useCallback((e: React.MouseEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const pt = getCanvasPoint(e);
    setIsDrawing(true);
    setRawPoints([pt]);
  }, [getCanvasPoint]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.preventDefault();
    const pt = getCanvasPoint(e);
    setRawPoints((prev) => {
      if (prev.length === 0) return [pt];
      const last = prev[prev.length - 1];
      if (dist(last, pt) < 5) return prev; // throttle: skip if too close
      return [...prev, pt];
    });
  }, [isDrawing, getCanvasPoint]);

  const handleMouseUp = useCallback(() => {
    setIsDrawing(false);
  }, []);

  // Touch support
  const getTouchPoint = useCallback((e: React.TouchEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const touch = e.touches[0];
    return {
      x: (touch.clientX - rect.left) * scaleX,
      y: (touch.clientY - rect.top) * scaleY,
    };
  }, []);

  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const pt = getTouchPoint(e);
    setIsDrawing(true);
    setRawPoints([pt]);
  }, [getTouchPoint]);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.preventDefault();
    const pt = getTouchPoint(e);
    setRawPoints((prev) => {
      if (prev.length === 0) return [pt];
      const last = prev[prev.length - 1];
      if (dist(last, pt) < 5) return prev;
      return [...prev, pt];
    });
  }, [isDrawing, getTouchPoint]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const handleClear = () => {
    setRawPoints([]);
    setTrack(null);
    setDistanceToStart(Infinity);
  };

  const handlePreset = (name: string) => {
    const pts = PRESET_TRACKS[name];
    if (!pts) return;
    setRawPoints(pts);
  };

  const handleCloseTrack = () => {
    const snapped = snapToStart(rawPoints, CLOSE_THRESHOLD * 3); // more lenient on button click
    if (snapped) {
      setRawPoints(snapped);
    } else if (rawPoints.length > 2) {
      // Force close even if not within threshold
      setRawPoints([...rawPoints, { ...rawPoints[0] }]);
    }
  };

  const handleProceed = () => {
    if (track && track.valid) {
      onTrackComplete(track);
    }
  };

  const canClose = rawPoints.length > 5;
  const canProceed = track?.valid === true;
  const showWarning = track && !track.valid && track.validationError;
  const showInfoWarning = track?.valid && track.validationError;

  return (
    <div
      className="flex flex-col items-center gap-4"
      style={{ background: COLORS.bg, minHeight: '100vh', padding: '24px 16px' }}
    >
      {/* Header */}
      <div className="w-full" style={{ maxWidth: CANVAS_WIDTH }}>
        <div className="flex items-baseline gap-3">
          <h1
            style={{
              fontSize: 28,
              fontWeight: 800,
              letterSpacing: '-0.03em',
              color: COLORS.text,
              textTransform: 'uppercase',
            }}
          >
            Raceline<span style={{ color: COLORS.accent }}>AI</span>
          </h1>
          <span style={{ color: COLORS.textMuted, fontSize: 13 }}>
            Draw your track, race 10 AI policies
          </span>
        </div>
        <div className="h-px mt-2" style={{ background: COLORS.border }} />
      </div>

      {/* Canvas */}
      <div
        style={{
          position: 'relative',
          borderRadius: 8,
          overflow: 'hidden',
          border: `1px solid ${COLORS.border}`,
          boxShadow: '0 0 40px rgba(255,59,48,0.08)',
          cursor: isDrawing ? 'crosshair' : 'crosshair',
        }}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          style={{ display: 'block', maxWidth: '100%', userSelect: 'none' }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleMouseUp}
        />

        {/* Instruction overlay when empty */}
        {rawPoints.length === 0 && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
              gap: 8,
            }}
          >
            <div style={{ fontSize: 48, opacity: 0.15 }}>✏️</div>
            <p style={{ color: COLORS.textDim, fontSize: 15, textAlign: 'center' }}>
              Click and drag to draw a track
            </p>
            <p style={{ color: COLORS.textDim, fontSize: 13, textAlign: 'center' }}>
              or choose a preset below
            </p>
          </div>
        )}
      </div>

      {/* Validation messages */}
      {showWarning && (
        <div
          style={{
            width: CANVAS_WIDTH,
            maxWidth: '100%',
            padding: '10px 14px',
            borderRadius: 6,
            background: 'rgba(255,59,48,0.12)',
            border: `1px solid rgba(255,59,48,0.3)`,
            color: '#FF6B6B',
            fontSize: 13,
          }}
        >
          {track.validationError}
        </div>
      )}
      {showInfoWarning && (
        <div
          style={{
            width: CANVAS_WIDTH,
            maxWidth: '100%',
            padding: '10px 14px',
            borderRadius: 6,
            background: 'rgba(255,149,0,0.1)',
            border: `1px solid rgba(255,149,0,0.3)`,
            color: '#FF9500',
            fontSize: 13,
          }}
        >
          {track.validationError}
        </div>
      )}
      {track?.valid && !track.validationError && (
        <div
          style={{
            width: CANVAS_WIDTH,
            maxWidth: '100%',
            padding: '10px 14px',
            borderRadius: 6,
            background: 'rgba(52,199,89,0.1)',
            border: `1px solid rgba(52,199,89,0.3)`,
            color: '#34C759',
            fontSize: 13,
            display: 'flex',
            gap: 12,
          }}
        >
          <span>Track ready</span>
          <span style={{ color: COLORS.textMuted }}>·</span>
          <span style={{ color: COLORS.textMuted }}>
            {Math.round(track.totalLength)}px arc
          </span>
          <span style={{ color: COLORS.textMuted }}>·</span>
          <span style={{ color: COLORS.textMuted }}>
            {track.controlPoints.length} control pts
          </span>
        </div>
      )}

      {/* Controls row */}
      <div
        className="flex flex-wrap gap-2 items-center justify-between"
        style={{ width: CANVAS_WIDTH, maxWidth: '100%' }}
      >
        {/* Left: presets + clear */}
        <div className="flex gap-2 flex-wrap">
          {Object.entries(PRESET_LABELS).map(([key, label]) => (
            <button
              key={key}
              onClick={() => handlePreset(key)}
              style={{
                padding: '7px 14px',
                borderRadius: 6,
                border: `1px solid ${COLORS.border}`,
                background: COLORS.surface,
                color: COLORS.text,
                fontSize: 13,
                cursor: 'pointer',
                fontWeight: 500,
                transition: 'background 0.15s',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = COLORS.surfaceHover)}
              onMouseLeave={(e) => (e.currentTarget.style.background = COLORS.surface)}
            >
              {label}
            </button>
          ))}
          <button
            onClick={handleClear}
            style={{
              padding: '7px 14px',
              borderRadius: 6,
              border: `1px solid ${COLORS.border}`,
              background: 'transparent',
              color: COLORS.textMuted,
              fontSize: 13,
              cursor: 'pointer',
              fontWeight: 500,
            }}
          >
            Clear
          </button>
        </div>

        {/* Right: close track + proceed */}
        <div className="flex gap-2">
          <button
            onClick={handleCloseTrack}
            disabled={!canClose}
            style={{
              padding: '7px 14px',
              borderRadius: 6,
              border: `1px solid ${canClose ? COLORS.accentOrange : COLORS.border}`,
              background: canClose ? 'rgba(255,149,0,0.1)' : 'transparent',
              color: canClose ? COLORS.accentOrange : COLORS.textDim,
              fontSize: 13,
              cursor: canClose ? 'pointer' : 'not-allowed',
              fontWeight: 500,
              opacity: canClose ? 1 : 0.5,
            }}
          >
            Close Track
          </button>
          <button
            onClick={handleProceed}
            disabled={!canProceed}
            style={{
              padding: '7px 20px',
              borderRadius: 6,
              border: 'none',
              background: canProceed
                ? `linear-gradient(135deg, ${COLORS.accent}, #FF6B30)`
                : COLORS.surface,
              color: canProceed ? '#fff' : COLORS.textDim,
              fontSize: 13,
              fontWeight: 700,
              cursor: canProceed ? 'pointer' : 'not-allowed',
              opacity: canProceed ? 1 : 0.5,
              letterSpacing: '0.02em',
              textTransform: 'uppercase',
            }}
          >
            Configure Race →
          </button>
        </div>
      </div>

      {/* Tips */}
      <div
        className="flex gap-4 flex-wrap"
        style={{ width: CANVAS_WIDTH, maxWidth: '100%' }}
      >
        {[
          'Draw a closed loop for best results',
          'Tight corners cause crashes for aggressive agents',
          'Track must be ≥ 500px arc length',
        ].map((tip) => (
          <span key={tip} style={{ fontSize: 12, color: COLORS.textDim }}>
            · {tip}
          </span>
        ))}
      </div>
    </div>
  );
}
