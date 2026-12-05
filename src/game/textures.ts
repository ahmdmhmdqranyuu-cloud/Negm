import * as THREE from 'three';
import { PITCH } from './constants.ts';

export function createPitchTurfTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 1344;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base deep emerald turf
  ctx.fillStyle = '#1f6a38';
  ctx.fillRect(0, 0, w, h);

  // Pitch margin inside texture (pad 80px around touchlines for apron)
  const padX = 110;
  const padY = 85;
  const fieldW = w - padX * 2;
  const fieldH = h - padY * 2;

  // Alternating mowed grass stripes (18 stripes along pitch length)
  const stripeCount = 18;
  const stripeW = fieldW / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#247840' : '#1e6837';
    ctx.fillRect(padX + i * stripeW, padY, stripeW + 1, fieldH);
  }

  // Subtle organic turf grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let i = 0; i < 6500; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    ctx.fillRect(gx, gy, 2, 2);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.035)';
  for (let i = 0; i < 6500; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Chalk white pitch markings
  const mx = (metersX: number) => padX + ((metersX + PITCH.HALF_LENGTH) / PITCH.LENGTH) * fieldW;
  const mz = (metersZ: number) => padY + ((metersZ + PITCH.HALF_WIDTH) / PITCH.WIDTH) * fieldH;
  const scaleX = fieldW / PITCH.LENGTH;

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 4.2;

  // Outer touchlines & goal lines
  ctx.strokeRect(padX, padY, fieldW, fieldH);

  // Halfway line & center circle
  const midX = mx(0);
  const midZ = mz(0);
  ctx.beginPath();
  ctx.moveTo(midX, padY);
  ctx.lineTo(midX, padY + fieldH);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(midX, midZ, PITCH.CENTER_CIRCLE_RADIUS * scaleX, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(midX, midZ, 5, 0, Math.PI * 2);
  ctx.fill();

  // Penalty areas & 6-yard boxes (Left & Right)
  const drawPenaltySide = (sign: -1 | 1) => {
    const goalLineX = mx(sign * PITCH.HALF_LENGTH);
    const boxEdgeX = mx(sign * (PITCH.HALF_LENGTH - PITCH.PENALTY_AREA_LENGTH));
    const sixEdgeX = mx(sign * (PITCH.HALF_LENGTH - PITCH.SIX_YARD_LENGTH));

    const boxTop = mz(-PITCH.PENALTY_AREA_WIDTH / 2);
    const boxBot = mz(PITCH.PENALTY_AREA_WIDTH / 2);
    ctx.strokeRect(Math.min(goalLineX, boxEdgeX), boxTop, Math.abs(boxEdgeX - goalLineX), boxBot - boxTop);

    const sixTop = mz(-PITCH.SIX_YARD_WIDTH / 2);
    const sixBot = mz(PITCH.SIX_YARD_WIDTH / 2);
    ctx.strokeRect(Math.min(goalLineX, sixEdgeX), sixTop, Math.abs(sixEdgeX - goalLineX), sixBot - sixTop);

    // Penalty spot
    const spotX = mx(sign * (PITCH.HALF_LENGTH - 11));
    ctx.beginPath();
    ctx.arc(spotX, midZ, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Penalty arc
    const arcRadius = PITCH.CENTER_CIRCLE_RADIUS * scaleX;
    ctx.beginPath();
    if (sign === -1) {
      ctx.arc(spotX, midZ, arcRadius, -0.65, 0.65);
    } else {
      ctx.arc(spotX, midZ, arcRadius, Math.PI - 0.65, Math.PI + 0.65);
    }
    ctx.stroke();

    // Corner arcs
    const cornerR = 1.6 * scaleX;
    ctx.beginPath();
    if (sign === -1) {
      ctx.arc(goalLineX, padY, cornerR, 0, Math.PI / 2);
    } else {
      ctx.arc(goalLineX, padY, cornerR, Math.PI / 2, Math.PI);
    }
    ctx.stroke();

    ctx.beginPath();
    if (sign === -1) {
      ctx.arc(goalLineX, padY + fieldH, cornerR, -Math.PI / 2, 0);
    } else {
      ctx.arc(goalLineX, padY + fieldH, cornerR, Math.PI, Math.PI * 1.5);
    }
    ctx.stroke();
  };

  drawPenaltySide(-1);
  drawPenaltySide(1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy, 16);
  texture.needsUpdate = true;
  return texture;
}

export function createSoccerBallTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, size, size);

  // Geometric match-ball panel pattern
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  for (let y = 0; y <= size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  const drawPentagon = (cx: number, cy: number, r: number, color: string) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  const centers = [
    [64, 96],
    [192, 96],
    [320, 96],
    [448, 96],
    [128, 256],
    [256, 256],
    [384, 256],
    [64, 416],
    [192, 416],
    [320, 416],
    [448, 416],
  ];
  for (let i = 0; i < centers.length; i++) {
    const [cx, cy] = centers[i];
    drawPentagon(cx, cy, 34, i % 2 === 0 ? '#111827' : '#0f766e');
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createGoalNetTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.lineWidth = 3;
  const step = 16;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 3);
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function createJerseyNumberTexture(
  jerseyColorHex: number,
  accentHex: number,
  number: number
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#' + jerseyColorHex.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical kit stripe accent
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(20, 0, 18, size);
  ctx.fillRect(90, 0, 18, size);

  // Collar trim
  ctx.fillStyle = '#' + accentHex.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, size, 12);

  // Jersey number
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), size / 2, size / 2 + 8);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createAdBoardTexture(text: string, bg: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 14, 96);
  ctx.fillRect(498, 0, 14, 96);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 48);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
