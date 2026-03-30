import type { Point } from '../types';
import { CANVAS_WIDTH, CANVAS_HEIGHT } from './config';

const CX = CANVAS_WIDTH / 2;   // 400
const CY = CANVAS_HEIGHT / 2;  // 280

// ─── Oval ─────────────────────────────────────────────────────────────────────
// Ellipse: rx=300, ry=185, 20 evenly spaced points
function generateOval(): Point[] {
  const rx = 300;
  const ry = 185;
  const n = 20;
  const pts: Point[] = [];
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2 - Math.PI / 2; // start at top
    pts.push({
      x: Math.round(CX + rx * Math.cos(angle)),
      y: Math.round(CY + ry * Math.sin(angle)),
    });
  }
  return pts;
}

// ─── Figure-8 ─────────────────────────────────────────────────────────────────
// Two loops of radius 140 meeting at center, crossing at (CX, CY)
function generateFigure8(): Point[] {
  const r = 130;
  const cy1 = CY - r;
  const cy2 = CY + r;
  const n = 12; // points per loop
  const pts: Point[] = [];

  // Top loop (counter-clockwise so we cross gracefully)
  for (let i = 0; i <= n; i++) {
    const angle = (i / n) * Math.PI * 2;
    pts.push({
      x: Math.round(CX + r * Math.sin(angle)),
      y: Math.round(cy1 - r * Math.cos(angle)),
    });
  }
  // Bottom loop (clockwise)
  for (let i = 0; i <= n; i++) {
    const angle = (i / n) * Math.PI * 2;
    pts.push({
      x: Math.round(CX - r * Math.sin(angle)),
      y: Math.round(cy2 + r * Math.cos(angle)),
    });
  }
  return pts;
}

// ─── Monaco-style ─────────────────────────────────────────────────────────────
// A circuit with: main straight, tight hairpin, sweeping curves,
// chicane section, and tunnel straight.
// Hand-crafted waypoints for an 800×560 canvas.
function generateMonaco(): Point[] {
  return [
    // Start/finish straight (left-to-right at top)
    { x: 130, y: 80 },
    { x: 280, y: 75 },
    { x: 430, y: 72 },
    { x: 580, y: 75 },
    // Sweep right into first complex
    { x: 680, y: 100 },
    { x: 730, y: 155 },
    // Tight Casino right-hander
    { x: 725, y: 230 },
    { x: 690, y: 295 },
    // Chicane (left-right-left)
    { x: 640, y: 330 },
    { x: 600, y: 315 },
    { x: 560, y: 335 },
    { x: 520, y: 325 },
    // Long run down to Mirabeau
    { x: 460, y: 370 },
    { x: 390, y: 410 },
    // Very tight Mirabeau hairpin (left)
    { x: 320, y: 450 },
    { x: 255, y: 475 },
    { x: 185, y: 475 },
    { x: 120, y: 450 },
    { x: 80,  y: 400 },
    // Tunnel: long fast sweep (bottom arc)
    { x: 65,  y: 335 },
    { x: 70,  y: 265 },
    { x: 80,  y: 200 },
    // Swimming pool S-section
    { x: 95,  y: 160 },
    { x: 120, y: 140 },
    { x: 145, y: 150 },
    { x: 155, y: 125 },
    { x: 140, y: 100 },
    // Back to start
    { x: 130, y: 80 },
  ];
}

export const PRESET_TRACKS: Record<string, Point[]> = {
  oval: generateOval(),
  figure8: generateFigure8(),
  monaco: generateMonaco(),
};

export const PRESET_LABELS: Record<string, string> = {
  oval: 'Oval',
  figure8: 'Figure-8',
  monaco: 'Monaco',
};
